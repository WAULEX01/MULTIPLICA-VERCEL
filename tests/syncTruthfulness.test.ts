import { describe, expect, it, vi } from 'vitest';
import { hasUsableAttendance, calculateConsecutiveAbsences, type AttendanceRecord } from '../src/services/db';
import { syncStatus } from '../src/utils/syncStatus';

const now = Date.parse('2026-12-23T15:00:00Z');
const state = { online: true, syncing: false, pending: false, error: false, lastResponse: '2026-12-23T14:59:30Z', now };

describe('informação honesta de sincronização', () => {
  it('não chama de sincronizado um aparelho que apenas tem conexão', () => {
    expect(syncStatus({ ...state, lastResponse: '' }).label).toBe('Sem confirmação');
    expect(syncStatus({ ...state, lastResponse: '2026-12-23T14:55:00Z' }).label).toBe('Sem confirmação');
    expect(syncStatus({ ...state, error: true }).label).toBe('Sem confirmação');
    expect(syncStatus(state).label).toBe('Banco respondeu');
  });
  it('mantém pendências explícitas e não apresenta verde quando offline', () => {
    expect(syncStatus({ ...state, pending: true }).label).toBe('Pendente');
    expect(syncStatus({ ...state, pending: true }).color).not.toBe('#22c55e');
    expect(syncStatus({ ...state, online: false, pending: true }).label).toBe('Offline');
    expect(syncStatus({ ...state, lastResponse: '2030-01-01T00:00:00Z' }).label).toBe('Sem confirmação');
  });
});

describe('informação honesta de frequência', () => {
  const today = '2026-12-23';
  const call = (overrides: Partial<AttendanceRecord> = {}): AttendanceRecord => ({ id: 'a', date: '2026-12-20', department: 'Atalaias de Cristo (Irmãs)', presentIds: ['outra-pessoa'], type: 'Domingo', ...overrides } as AttendanceRecord);
  it('não considera frequente quando não há chamadas elegíveis', () => {
    expect(hasUsableAttendance('Atalaias de Cristo (Irmãs)', '2026-08-09', [], today)).toBe(false);
    expect(hasUsableAttendance('Atalaias de Cristo (Irmãs)', '2026-08-09', [call({ presentIds: [] })], today)).toBe(false);
    expect(hasUsableAttendance('Atalaias de Cristo (Irmãs)', '2026-08-09', [call({ deleted: true })], today)).toBe(false);
    expect(hasUsableAttendance('Atalaias de Cristo (Irmãs)', '2026-08-09', [call({ date: '2027-01-01' })], today)).toBe(false);
    expect(hasUsableAttendance('Atalaias de Cristo (Irmãs)', '2026-12-21', [call()], today)).toBe(false);
  });
  it('usa o mesmo critério de departamento do cálculo existente', () => {
    const calls = [call()];
    expect(hasUsableAttendance('Atalaias de Cristo (Irmãs)', '2026-08-09', calls, today)).toBe(true);
    expect(hasUsableAttendance('Integração', '2026-08-09', calls, today)).toBe(false);
  });
  it('expõe a divergência atual entre perfis que recebem conjuntos diferentes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T15:00:00Z'));
    try {
    const atalaias = call({ id: 'a', date: '2026-12-20' });
    const integracao = call({ id: 'b', date: '2026-12-20', department: 'Integração', presentIds: ['pessoa'] });
    expect(calculateConsecutiveAbsences('pessoa', atalaias.department, '2026-08-09', [atalaias])).toBe(1);
    expect(calculateConsecutiveAbsences('pessoa', atalaias.department, '2026-08-09', [atalaias, integracao])).toBe(0);
    } finally { vi.useRealTimers(); }
  });
});
