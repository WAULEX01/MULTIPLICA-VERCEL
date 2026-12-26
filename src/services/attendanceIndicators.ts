import { isSameDepartment } from './db';

/**
 * Indicador oficial de frequência calculado no banco. O servidor devolve só o
 * número de semanas e se havia chamada elegível; nunca quais chamadas ou qual
 * departamento interrompeu a sequência.
 */
export interface OfficialIndicators {
  scopeKey: string;
  asOf: string;
  revision: number;
  receivedAt: string;
  items: Record<string, { d: string; w: number; e: number }>;
}

export type IndicatorSource = 'oficial' | 'desatualizado' | 'pendente' | 'local' | 'aguardando';
export const INDICATOR_FRESH_MS = 10 * 60 * 1000;
export const INDICATOR_REFRESH_MS = 5 * 60 * 1000;
const KEY = 'pm_attendance_indicators_v1';

let current: OfficialIndicators | null = null;
let attendancePending = false;

export const getOfficialIndicators = () => current;
export const setAttendancePending = (value: boolean) => { attendancePending = value; };

export function parseIndicatorPayload(payload: any, scopeKey: string, receivedAt = new Date().toISOString()): OfficialIndicators | null {
  if (!payload || payload.error || !Array.isArray(payload.items) || !payload.as_of) return null;
  const items: OfficialIndicators['items'] = {};
  for (const row of payload.items) {
    if (row?.id) items[String(row.id)] = { d: String(row.department || ''), w: Number(row.weeks || 0), e: Number(row.eligible_weeks || 0) };
  }
  return { scopeKey, asOf: String(payload.as_of), revision: Number(payload.server_revision || 0), receivedAt, items };
}

export function storeOfficialIndicators(value: OfficialIndicators | null) {
  current = value;
  try {
    if (value) localStorage.setItem(KEY, JSON.stringify(value));
    else localStorage.removeItem(KEY);
  } catch { /* sem espaço: continua somente em memória */ }
}

/** Só restaura quando pertence exatamente ao mesmo usuário, perfil e departamento. */
export function restoreOfficialIndicators(scopeKey: string) {
  current = null;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved?.scopeKey === scopeKey && saved.items) current = saved;
    else if (saved) localStorage.removeItem(KEY);
  } catch { current = null; }
}

export function resolveIndicator(input: {
  personId: string; department: string; scopeKey: string; today: string; online: boolean; now: number;
  replicaReady: boolean; local: () => number | null;
}): { weeks: number | null; source: IndicatorSource } {
  if (attendancePending) return { weeks: input.local(), source: 'pendente' };
  const item = current && current.scopeKey === input.scopeKey ? current.items[input.personId] : undefined;
  if (current && item && isSameDepartment(item.d, input.department)) {
    const age = input.now - Date.parse(current.receivedAt);
    const fresh = input.online && current.asOf === input.today && age >= 0 && age <= INDICATOR_FRESH_MS;
    return { weeks: item.e > 0 ? item.w : null, source: fresh ? 'oficial' : 'desatualizado' };
  }
  if (!input.replicaReady) return { weeks: null, source: 'aguardando' };
  return { weeks: input.local(), source: 'local' };
}

/** Usado por Radar, Painel e Relatórios: só substitui o cálculo do dia e do departamento principal. */
export function officialWeeksFor(personId: string, department: string, today: string): number | undefined {
  if (!current || attendancePending || current.asOf !== today) return undefined;
  const item = current.items[personId];
  return item && isSameDepartment(item.d, department) ? item.w : undefined;
}
