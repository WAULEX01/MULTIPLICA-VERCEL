/**
 * Identidade da cópia local: até qual revisão ela realmente vai, para qual
 * acesso foi baixada e quando foi conferida por inteiro.
 *
 * A revisão é gravada JUNTO com os dados (mesmo envelope). Antes, o cursor ia
 * na hora para o localStorage e os dados iam ~180 ms depois para o IndexedDB:
 * se o celular encerrasse o app nesse intervalo, o cursor avançava sem os dados
 * e o aparelho nunca mais pedia aquelas alterações.
 */
export interface ReplicaMeta {
  revision: number;
  scopeKey: string;
  fullSnapshotAt: string;
}

export const FULL_SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const GLOBAL_ROLES = new Set(['Pastor Admin', 'Pastor', 'Secretaria Geral']);

type SessionLike = { personId?: string; code?: string; role?: string; department?: string } | null | undefined;

/** Perfis globais apenas filtram a tela; perfis restritos recebem outro conjunto do servidor. */
export function replicaScopeKey(session: SessionLike): string {
  if (!session?.role) return '';
  const scope = GLOBAL_ROLES.has(session.role) ? '*' : (session.department || '');
  return [session.personId || session.code || '', session.role, scope].join('|');
}

export type FullReason = 'sem-registro-de-revisao' | 'acesso-mudou' | 'copia-vazia' | 'conferencia-periodica' | 'pedido-do-usuario';

/** null = delta é seguro; caso contrário, o motivo para baixar a cópia completa. */
export function fullSnapshotReason(input: {
  meta: ReplicaMeta | null; scopeKey: string; peopleCount: number; now: number; requested?: boolean;
}): FullReason | null {
  const { meta } = input;
  if (input.requested) return 'pedido-do-usuario';
  if (!meta || !(meta.revision > 0)) return 'sem-registro-de-revisao';
  if (meta.scopeKey !== input.scopeKey) return 'acesso-mudou';
  if (input.peopleCount === 0) return 'copia-vazia';
  const age = input.now - Date.parse(meta.fullSnapshotAt);
  // Data futura (relógio do aparelho mudou) também exige nova conferência.
  if (!Number.isFinite(age) || age < 0 || age >= FULL_SNAPSHOT_MAX_AGE_MS) return 'conferencia-periodica';
  return null;
}

let currentMeta: ReplicaMeta | null = null;
export const getReplicaMeta = () => currentMeta;
export const setReplicaMeta = (meta: ReplicaMeta | null) => { currentMeta = meta; };
export const parseReplicaMeta = (value: any): ReplicaMeta | null =>
  value && Number(value.revision) > 0 && typeof value.scopeKey === 'string'
    ? { revision: Number(value.revision), scopeKey: value.scopeKey, fullSnapshotAt: String(value.fullSnapshotAt || '') }
    : null;

const ENTITIES = ['people', 'departments', 'attendances', 'goals', 'pastoralLogs', 'specialMissions', 'messageHistory', 'events'] as const;

export interface ReconcileReport {
  at: string;
  reason: string;
  sameScope: boolean;
  previousRevision: number;
  serverRevision: number;
  pendingOperations: number;
  entities: Record<string, { faltavam: number; antigos: number; somenteNoAparelho: number }>;
}

/**
 * Compara a cópia antiga com a oficial ANTES de substituí-la. Contém somente
 * contagens; `orphans` são registros que existiam apenas no aparelho, sem
 * operação na fila, e devem ser guardados à parte em vez de sumirem.
 */
export function compareReplicas(local: any, server: any, input: {
  reason: string; sameScope: boolean; previousRevision: number; serverRevision: number;
  pending: Array<{ type: string; itemId: string }>; now?: Date;
}): { report: ReconcileReport; orphans: Array<{ type: string; row: any }> } {
  const queued = new Set(input.pending.map(q => `${q.type}:${q.itemId}`));
  const entities: ReconcileReport['entities'] = {};
  const orphans: Array<{ type: string; row: any }> = [];
  for (const type of ENTITIES) {
    const pk = type === 'goals' ? 'month' : 'id';
    const localById = new Map<string, any>((local?.[type] || []).map((r: any) => [String(r[pk]), r]));
    const serverById = new Map<string, any>((server?.[type] || []).map((r: any) => [String(r[pk]), r]));
    let missing = 0, stale = 0, onlyLocal = 0;
    for (const [id, row] of serverById) {
      const mine = localById.get(id);
      if (!mine) missing++;
      else if (!queued.has(`${type}:${id}`) && Number(mine.version || 0) !== Number(row.version || 0)) stale++;
    }
    for (const [id, row] of localById) {
      if (serverById.has(id) || queued.has(`${type}:${id}`)) continue;
      onlyLocal++;
      if (input.sameScope) orphans.push({ type, row });
    }
    entities[type] = { faltavam: missing, antigos: stale, somenteNoAparelho: onlyLocal };
  }
  return {
    report: {
      at: (input.now || new Date()).toISOString(), reason: input.reason, sameScope: input.sameScope,
      previousRevision: input.previousRevision, serverRevision: input.serverRevision,
      pendingOperations: input.pending.length, entities,
    },
    orphans,
  };
}
