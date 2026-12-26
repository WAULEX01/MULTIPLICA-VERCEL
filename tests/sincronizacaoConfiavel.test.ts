import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: vi.fn() }) }));

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
};

import { acknowledgeSyncQueue, addToSyncQueue, getOwnSyncQueue, getPendingSyncQueue, getSendableQueue, getSyncQueue, markSyncQueueInFlight, markSyncQueueRejected, resolveSyncConflicts, settleSyncConflict, type AppDatabase } from '../src/services/db';
import { BATCH_BLOCKED, collectDatabasePatchOperations, enqueueDatabaseChanges, rebaseEdit } from '../src/services/syncEngine';
import { applyPendingSyncOverlay } from '../src/services/serverDelta';
import { compareReplicas, fullSnapshotReason, replicaScopeKey } from '../src/services/replicaMeta';
import { getOfficialIndicators, officialWeeksFor, parseIndicatorPayload, resolveIndicator, restoreOfficialIndicators, setAttendancePending, storeOfficialIndicators } from '../src/services/attendanceIndicators';
import { DATA_GENERATION } from '../src/services/release';
import { summarizeQueue } from '../src/utils/syncDiagnostics';

const db = (parts: Partial<AppDatabase> = {}): AppDatabase => ({ people: [], departments: [], attendances: [], goals: [], pastoralLogs: [], activityLogs: [], weeklyMissions: [], specialMissions: [], messageHistory: [], events: [], ...parts });
const person = (over: any = {}) => ({ id: 'p1', name: 'Pessoa Fictícia', phone: '1', department: 'Atalaias', role: 'Membro', startDate: '2026-01-01', status: 'Ativo', createdAt: '2026-01-01', version: 3, ...over }) as any;
const login = (personId: string) => store.set('multiplica_plus_session', JSON.stringify({ personId, role: 'Líder', sessionToken: 't' }));
const conflict = (version: number) => [{ operation_id: getSyncQueue()[0].id, current_version: version }];

beforeEach(() => { store.clear(); store.set('pm_data_generation', DATA_GENERATION); login('eu'); setAttendancePending(false); storeOfficialIndicators(null); });

describe('edição sobre dados que mudaram enquanto a tela estava aberta', () => {
  const call = (ids: string[], version = 1) => ({ id: 'c1', date: '2026-12-20', type: 'Domingo', department: 'Atalaias', presentIds: ids, version }) as any;
  it('não transforma a marcação de outro aparelho em remoção', () => {
    const screen = db({ attendances: [call(['a'])] });
    const edited = { ...screen, attendances: [call(['a', 'minha'], 2)] };
    const latest = db({ attendances: [call(['a', 'do-outro'], 2)] });
    // Comportamento anterior: comparar a tela antiga com o estado novo.
    expect(collectDatabasePatchOperations(latest, edited)[0].patch.presentIdsRemove).toEqual(['do-outro']);
    const [op] = collectDatabasePatchOperations(latest, rebaseEdit(screen, edited, latest));
    expect(op.patch).toEqual({ presentIdsAdd: ['minha'], presentIdsRemove: [] });
  });
  it('mantém remoção feita aqui junto com adição feita lá', () => {
    const screen = db({ attendances: [call(['a', 'b'])] });
    const latest = db({ attendances: [call(['a', 'b', 'c'], 2)] });
    expect(rebaseEdit(screen, { ...screen, attendances: [call(['a'], 2)] }, latest).attendances[0].presentIds).toEqual(['a', 'c']);
  });
  it('não reverte outros cadastros nem ressuscita excluídos', () => {
    const screen = db({ people: [person(), person({ id: 'p2', phone: 'velho' })] });
    const latest = db({ people: [person(), person({ id: 'p2', phone: 'novo', version: 4 }), person({ id: 'p3' })] });
    const edited = { ...screen, people: [person({ name: 'Editada', version: 4 }), screen.people[1]] };
    const ops = collectDatabasePatchOperations(latest, rebaseEdit(screen, edited, latest));
    expect(ops.map(o => [o.itemId, o.patch])).toEqual([['p1', { name: 'Editada' }]]);
  });
  it('edição montada sobre o estado atual não é alterada por uma base antiga', () => {
    const latest = db({ people: [person({ phone: 'novo' })] });
    const edited = { ...latest, people: [person({ phone: 'novo', loginCount: 1 })] };
    const ops = collectDatabasePatchOperations(latest, rebaseEdit(db({ people: [person()] }), edited, latest));
    expect(ops[0].patch).toEqual({ loginCount: 1 });
  });
});

describe('fila offline', () => {
  it('uma operação já enviada não recebe edição nova', () => {
    addToSyncQueue('people', 'p1', person(), { patch: { phone: '2' }, baseVersion: 3 });
    const sent = getSendableQueue(); markSyncQueueInFlight(sent, true); markSyncQueueInFlight(sent, false); // resposta perdida
    addToSyncQueue('people', 'p1', person(), { patch: { name: 'X' }, baseVersion: 4 });
    expect(getSyncQueue().map(q => q.patch)).toEqual([{ phone: '2' }, { name: 'X' }]);
    expect(getSendableQueue().map(q => q.id)).toEqual([sent[0].id]);
    acknowledgeSyncQueue(sent);
    expect(getSendableQueue().map(q => q.patch)).toEqual([{ name: 'X' }]);
  });
  it('recusa explícita permite voltar a acumular e fica registrada', () => {
    addToSyncQueue('people', 'p1', person(), { patch: { phone: '2' }, baseVersion: 3 });
    markSyncQueueInFlight(getSendableQueue(), true);
    markSyncQueueRejected([{ operation_id: getSyncQueue()[0].id, code: 'OPERATION_ERROR' }]);
    addToSyncQueue('people', 'p1', person(), { patch: { name: 'X' }, baseVersion: 3 });
    expect(getSyncQueue()).toHaveLength(1);
    expect(getSyncQueue()[0]).toMatchObject({ patch: { phone: '2', name: 'X' }, lastError: 'OPERATION_ERROR', retryCount: 1 });
  });
  it('recusa por permissão: automático sai do aviso, edição real continua visível, nada é descartado', () => {
    const refuse = () => markSyncQueueRejected(getSyncQueue().map(q => ({ operation_id: q.id, code: 'FORBIDDEN' })));
    addToSyncQueue('people', 'eu', person({ id: 'eu' }), { patch: { timeOnlineSeconds: 30 }, baseVersion: 3 });
    refuse();
    expect([getSyncQueue().length, getPendingSyncQueue().length, getSendableQueue().length]).toEqual([1, 0, 0]);
    addToSyncQueue('people', 'eu', person({ id: 'eu' }), { patch: { timeOnlineSeconds: 60 }, baseVersion: 3 });
    expect([getSyncQueue().length, getSendableQueue().length]).toEqual([1, 0]);
    addToSyncQueue('people', 'eu', person({ id: 'eu' }), { patch: { phone: '9' }, baseVersion: 3 });
    expect([getPendingSyncQueue().length, getSendableQueue().length]).toEqual([1, 1]);
    refuse();
    expect([getSyncQueue().length, getPendingSyncQueue().length, getSendableQueue().length]).toEqual([1, 1, 0]);
  });
  it('não envia nem exibe a alteração de outra conta, e não a descarta', () => {
    addToSyncQueue('people', 'p1', person({ phone: 'alheio' }), { patch: { phone: 'alheio' }, baseVersion: 3 });
    login('outra-pessoa');
    expect(getSendableQueue()).toEqual([]);
    expect(applyPendingSyncOverlay(db({ people: [person()] })).people[0].phone).toBe('1');
    expect(getSyncQueue()).toHaveLength(1);
    login('eu'); expect(getOwnSyncQueue()).toHaveLength(1);
  });
  it('trava de lote informa o bloqueio em vez de fingir que não havia nada', () => {
    const before = db({ people: Array.from({ length: 11 }, (_, i) => person({ id: 'p' + i })) });
    expect(enqueueDatabaseChanges(before, { ...before, people: before.people.map(p => ({ ...p, status: 'Inativo' as const })) })).toBe(BATCH_BLOCKED);
    expect(getSyncQueue()).toEqual([]);
  });
  it('cadastro pendente que o servidor ainda não tem aparece completo', () => {
    addToSyncQueue('people', 'novo', person({ id: 'novo', phone: '9' }), { patch: { phone: '9' }, baseVersion: 1 });
    expect(applyPendingSyncOverlay(db()).people[0]).toMatchObject({ id: 'novo', name: 'Pessoa Fictícia', phone: '9' });
  });
});

describe('conflito de versão', () => {
  const queue = (patch: any, baseValues: any, data: any = person(patch), type = 'people') => addToSyncQueue(type, data.id, data, { patch, baseValues, baseVersion: 3 });
  it('campos diferentes: os dois lados são preservados', () => {
    queue({ phone: '2' }, { phone: '1' });
    expect(resolveSyncConflicts(conflict(7), db({ people: [person({ address: 'Nova', version: 7 })] }))).toEqual({ rebased: 1, held: 0 });
    expect(getSendableQueue()[0]).toMatchObject({ baseVersion: 7, patch: { phone: '2' } });
  });
  it('mesmo campo: retém, mostra os dois valores e só segue por escolha', () => {
    queue({ phone: '2', name: 'Novo Nome' }, { phone: '1', name: 'Pessoa Fictícia' });
    const id = getSyncQueue()[0].id;
    resolveSyncConflicts(conflict(7), db({ people: [person({ phone: '5', version: 7 })] }));
    expect(getSendableQueue()).toEqual([]);
    expect(getSyncQueue()[0].conflict).toEqual({ serverVersion: 7, fields: { phone: { local: '2', server: '5' } } });
    settleSyncConflict(id, 'servidor');
    expect(getSendableQueue()[0]).toMatchObject({ id, patch: { name: 'Novo Nome' }, baseVersion: 7 });
  });
  it('escolher o valor do aparelho mantém a alteração e volta a conferir se o banco mudar de novo', () => {
    queue({ phone: '2' }, { phone: '1' }); const id = getSyncQueue()[0].id;
    resolveSyncConflicts(conflict(7), db({ people: [person({ phone: '5', version: 7 })] }));
    settleSyncConflict(id, 'local');
    expect(getSendableQueue()[0]).toMatchObject({ patch: { phone: '2' }, baseVersion: 7, baseValues: { phone: '5' } });
    resolveSyncConflicts(conflict(8), db({ people: [person({ phone: '6', version: 8 })] }));
    expect(getSyncQueue()[0].conflict?.fields.phone.server).toBe('6');
  });
  it('conflito em uma pessoa não bloqueia as outras', () => {
    queue({ phone: '2' }, { phone: '1' });
    resolveSyncConflicts(conflict(7), db({ people: [person({ phone: '5', version: 7 })] }));
    addToSyncQueue('people', 'p9', person({ id: 'p9' }), { patch: { phone: '3' }, baseVersion: 1 });
    expect(getSendableQueue().map(q => q.itemId)).toEqual(['p9']);
  });
  it('contadores somam em vez de conflitar', () => {
    queue({ timeOnlineSeconds: 130 }, { timeOnlineSeconds: 100 });
    resolveSyncConflicts(conflict(7), db({ people: [person({ timeOnlineSeconds: 160, version: 7 })] }));
    expect(getSendableQueue()[0].patch).toEqual({ timeOnlineSeconds: 190 });
  });
  it('mensagens enviadas em dois aparelhos são unidas', () => {
    queue({ sentIds: ['a', 'b'] }, { sentIds: ['a'] }, { id: 'm1', sentIds: ['a', 'b'] }, 'weeklyMissions');
    resolveSyncConflicts(conflict(7), db({ weeklyMissions: [{ id: 'm1', sentIds: ['a', 'c'], version: 7 } as any] }));
    expect(getSendableQueue()[0].patch.sentIds.sort()).toEqual(['a', 'b', 'c']);
  });
  it('presenças seguem sem depender da linha do servidor', () => {
    queue({ presentIdsAdd: ['x'] }, {}, { id: 'c1' }, 'attendances');
    expect(resolveSyncConflicts(conflict(9), db())).toEqual({ rebased: 1, held: 0 });
    expect(getSendableQueue()[0].baseVersion).toBe(9);
  });
  it('missão criada só no aparelho sobe inteira, não um pedaço', () => {
    queue({ sentIds: ['a'] }, { sentIds: [] }, { id: 'm1', title: 'Missão', recipientIds: ['a'], sentIds: ['a'], version: 1 }, 'weeklyMissions');
    resolveSyncConflicts(conflict(0), db());
    expect(getSendableQueue()[0]).toMatchObject({ operation: 'CREATE', baseVersion: 0, patch: { title: 'Missão', recipientIds: ['a'], sentIds: ['a'] } });
  });
  it('registro que a conta não alcança fica retido, sem criar cadastro incompleto', () => {
    queue({ phone: '2' }, { phone: '1' });
    expect(resolveSyncConflicts(conflict(0), db())).toEqual({ rebased: 0, held: 1 });
    expect(getSyncQueue()).toHaveLength(1);
  });
  it('ordem de chaves e nulo não contam como conflito', () => {
    queue({ departments: [{ department: 'X', role: 'Membro' }] }, { departments: [{ department: 'A', role: 'Membro' }], phone: null });
    resolveSyncConflicts(conflict(7), db({ people: [person({ departments: [{ role: 'Membro', department: 'A' }], version: 7 })] }));
    expect(getSyncQueue()[0].conflict).toBeUndefined();
  });
});

describe('quando a cópia local pode usar delta', () => {
  const now = Date.parse('2026-12-26T12:00:00Z');
  const meta = { revision: 10, scopeKey: 'l|Líder|Atalaias', fullSnapshotAt: '2026-12-26T00:00:00Z' };
  const base = { meta, scopeKey: meta.scopeKey, peopleCount: 5, now };
  it('exige conferência completa nos casos inseguros', () => {
    expect(fullSnapshotReason(base)).toBeNull();
    expect(fullSnapshotReason({ ...base, meta: null })).toBe('sem-registro-de-revisao');
    expect(fullSnapshotReason({ ...base, scopeKey: 'l|Líder|Integração' })).toBe('acesso-mudou');
    expect(fullSnapshotReason({ ...base, peopleCount: 0 })).toBe('copia-vazia');
    expect(fullSnapshotReason({ ...base, now: now + 864e5 })).toBe('conferencia-periodica');
    expect(fullSnapshotReason({ ...base, now: now - 864e5 })).toBe('conferencia-periodica');
  });
  it('filtrar departamento não muda a cópia de quem tem visão geral', () => {
    expect(replicaScopeKey({ personId: 's', role: 'Secretaria Geral', department: 'Jovens' })).toBe(replicaScopeKey({ personId: 's', role: 'Secretaria Geral' }));
    expect(replicaScopeKey({ personId: 'l', role: 'Líder', department: 'A' })).not.toBe(replicaScopeKey({ personId: 'l', role: 'Líder', department: 'B' }));
  });
  it('relata diferenças só com contagens e separa o que não está na fila', () => {
    const local = db({ people: [person({ id: 'a', version: 1 }), person({ id: 'fantasma' }), person({ id: 'na-fila' })] });
    const { report, orphans } = compareReplicas(local, db({ people: [person({ id: 'a', version: 2 }), person({ id: 'b' })] }),
      { reason: 'x', sameScope: true, previousRevision: 1, serverRevision: 2, pending: [{ type: 'people', itemId: 'na-fila' }] });
    expect(report.entities.people).toEqual({ faltavam: 1, antigos: 1, somenteNoAparelho: 1 });
    expect(orphans.map(o => o.row.id)).toEqual(['fantasma']);
    expect(JSON.stringify(report)).not.toContain('Fictícia');
  });
});

describe('indicador oficial', () => {
  const now = Date.parse('2026-12-26T12:00:00Z');
  const payload = { as_of: '2026-12-26', server_revision: 5, items: [{ id: 'p1', department: 'Atalaias de Cristo (Irmãs)', weeks: 2, eligible_weeks: 5 }, { id: 'p2', department: 'X', weeks: 0, eligible_weeks: 0 }] };
  const ask = (over: any = {}) => resolveIndicator({ personId: 'p1', department: 'Atalaias de Cristo (Irmãs)', scopeKey: 'k', today: '2026-12-26', online: true, now, replicaReady: true, local: () => 9, ...over });
  const load = () => storeOfficialIndicators(parseIndicatorPayload(payload, 'k', '2026-12-26T11:58:00Z'));
  it('identifica oficial, desatualizado, pendente, local e aguardando', () => {
    load();
    expect(ask()).toEqual({ weeks: 2, source: 'oficial' });
    expect(ask({ online: false })).toEqual({ weeks: 2, source: 'desatualizado' });
    expect(ask({ now: now + 3600e3 }).source).toBe('desatualizado');
    expect(ask({ today: '2026-12-27' }).source).toBe('desatualizado');
    expect(ask({ personId: 'p2', department: 'X' })).toEqual({ weeks: null, source: 'oficial' });
    setAttendancePending(true); expect(ask()).toEqual({ weeks: 9, source: 'pendente' }); setAttendancePending(false);
    storeOfficialIndicators(null);
    expect(ask()).toEqual({ weeks: 9, source: 'local' });
    expect(ask({ replicaReady: false })).toEqual({ weeks: null, source: 'aguardando' });
  });
  it('nunca usa o resultado de outra conta, departamento ou cadastro alterado', () => {
    load();
    expect(ask({ scopeKey: 'outra' }).source).toBe('local');
    expect(ask({ department: 'Novo Alvorecer (Jovens)' }).source).toBe('local');
    expect(officialWeeksFor('p1', 'Novo Alvorecer (Jovens)', '2026-12-26')).toBeUndefined();
    expect(officialWeeksFor('p1', 'Atalaias de Cristo (Irmãs)', '2026-12-26')).toBe(2);
    restoreOfficialIndicators('outra');
    expect(getOfficialIndicators()).toBeNull();
    expect(store.has('pm_attendance_indicators_v1')).toBe(false);
  });
  it('recusa do servidor não vira indicador', () => {
    expect(parseIndicatorPayload({ error: 'NOT_ENABLED_FOR_ROLE' }, 'k')).toBeNull();
    expect(parseIndicatorPayload(null, 'k')).toBeNull();
  });
});

it('resumo da fila não leva nomes nem identificadores', () => {
  addToSyncQueue('people', 'id-secreto', person({ id: 'id-secreto' }), { patch: { phone: '69912345678' }, baseVersion: 1 });
  const text = JSON.stringify(summarizeQueue(getSyncQueue(), getOwnSyncQueue()));
  for (const secret of ['id-secreto', 'Fictícia', '69912345678']) expect(text).not.toContain(secret);
  expect(text).toContain('people/UPDATE');
});
