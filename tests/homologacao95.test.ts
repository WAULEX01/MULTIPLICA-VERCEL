import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGetData, apiLogin, apiLogout, apiPullChanges, apiPushPatches } from '../src/services/api';
import { acknowledgeSyncQueue, addToSyncQueue, getSyncQueue } from '../src/services/db';
import { activateCurrentDataGeneration } from '../src/services/release';
import { applyPendingSyncOverlay, applyServerDelta } from '../src/services/serverDelta';
import type { AppDatabase, Person } from '../src/services/db';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ rpc }),
}));

const storage = new Map<string, string>();
const person: Person = {
  id: 'teste-p1', name: 'Pessoa fictícia', phone: '00000000000', department: 'Teste',
  role: 'Líder', status: 'Ativo', createdAt: '2026-01-01', startDate: '2026-01-01', version: 1,
};
const database = (): AppDatabase => ({
  people: [{ ...person }], departments: [], attendances: [], goals: [], pastoralLogs: [],
  activityLogs: [], weeklyMissions: [], specialMissions: [], messageHistory: [], events: [],
});
const session = () => localStorage.setItem('multiplica_plus_session', JSON.stringify({ sessionToken: 'token-ficticio' }));
const success = (data: unknown) => ({ data, error: null });

beforeEach(() => {
  storage.clear();
  rpc.mockReset();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, String(value)),
    removeItem: (key: string) => storage.delete(key),
  });
  activateCurrentDataGeneration(1);
});
afterEach(() => vi.unstubAllGlobals());

describe('homologação 9.5 com RPCs simuladas', () => {
  it('encaminha login e retorna sessão somente quando aceito', async () => {
    rpc.mockResolvedValueOnce(success({ ok: false }));
    expect(await apiLogin('teste', 'incorreta')).toBeNull();
    rpc.mockResolvedValueOnce(success({ ok: true, code: 'T', role: 'Líder', name: 'Teste', personId: 'teste-p1', sessionToken: 'token-ficticio' }));
    expect(await apiLogin('teste', 'correta')).toMatchObject({ personId: 'teste-p1', sessionToken: 'token-ficticio' });
    expect(rpc).toHaveBeenLastCalledWith('mp_login', { p_username: 'teste', p_password: 'correta' });
  });

  it('recusa leitura e escrita sem token antes de chamar RPC', async () => {
    await expect(apiGetData()).rejects.toThrow('SESSION_INVALID');
    await expect(apiPullChanges(1)).rejects.toThrow('SESSION_INVALID');
    await expect(apiPushPatches([{ id: 'op', type: 'people', itemId: person.id, timestamp: '2026-01-01' }])).rejects.toThrow('SESSION_INVALID');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('propaga recusa de sessão do servidor e solicita saída com token', async () => {
    session();
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'SESSION_INVALID' } });
    await expect(apiGetData()).rejects.toThrow('SESSION_INVALID');
    rpc.mockResolvedValueOnce(success({ ok: true }));
    await apiLogout();
    expect(rpc).toHaveBeenLastCalledWith('mp_logout', { p_session_token: 'token-ficticio' });
  });

  it('aplica delta recebido sem perder outros registros', async () => {
    session();
    const local = database();
    local.people.push({ ...person, id: 'teste-p2' });
    rpc.mockResolvedValueOnce(success({ server_revision: 2, changes: { people: [{ ...person, name: 'Atualizado', version: 2 }] } }));
    const delta = await apiPullChanges(1);
    const updated = applyServerDelta(local, delta.changes);
    expect(rpc).toHaveBeenCalledWith('mp_pull_changes', { p_session_token: 'token-ficticio', p_since_revision: 1 });
    expect(updated.people.map(p => p.name)).toEqual(['Atualizado', 'Pessoa fictícia']);
  });

  it('mantém edição pendente após falha e confirma somente a operação enviada', async () => {
    session();
    addToSyncQueue('people', person.id, { ...person, name: 'Edição', version: 2 }, {
      patch: { name: 'Edição' }, baseVersion: 1, operation: 'UPDATE',
    });
    const sending = getSyncQueue();
    const operations = sending.map(q => ({
      id: q.id, type: q.type, itemId: q.itemId, patch: q.patch, data: q.data,
      baseVersion: q.baseVersion, operation: q.operation, timestamp: q.timestamp,
    }));
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'indisponível' } });
    await expect(apiPushPatches(operations)).rejects.toThrow('indisponível');
    expect(getSyncQueue()).toHaveLength(1);
    expect(applyPendingSyncOverlay(database()).people[0].name).toBe('Edição');
    rpc.mockResolvedValueOnce(success({ acknowledged_operation_ids: [sending[0].id], errors: [], server_revision: 2 }));
    const reply = await apiPushPatches(operations);
    expect(rpc).toHaveBeenLastCalledWith('mp_sync_push', expect.objectContaining({
      p_operations: [expect.objectContaining({ operation_id: sending[0].id, base_version: 1, patch: { name: 'Edição' } })],
    }));
    acknowledgeSyncQueue(sending.filter(q => reply.acknowledged_operation_ids.includes(q.id)));
    expect(getSyncQueue()).toEqual([]);
  });
});
