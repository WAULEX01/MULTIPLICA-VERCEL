import { getOwnSyncQueue, getSyncQueue, type SyncQueueItem } from '../services/db';
import { getOfficialIndicators } from '../services/attendanceIndicators';
import { APP_VERSION, DATA_GENERATION } from '../services/release';
import { getReplicaMeta } from '../services/replicaMeta';
import { getLocalDateISO } from './localDate';

/** Só tipos, contagens e horários: sem nomes, telefones, IDs de pessoas ou token. */
export function summarizeQueue(queue: SyncQueueItem[], own: SyncQueueItem[], now = Date.now()) {
  const byType: Record<string, number> = {};
  const errors: Record<string, number> = {};
  for (const item of queue) {
    const key = `${item.type}/${item.operation || 'UPDATE'}`;
    byType[key] = (byType[key] || 0) + 1;
    if (item.lastError) errors[item.lastError] = (errors[item.lastError] || 0) + 1;
  }
  const oldest = Math.min(...queue.map(item => Date.parse(item.timestamp)).filter(Number.isFinite));
  return {
    total: queue.length, porTipo: byType, recusas: errors,
    emConflito: queue.filter(item => item.conflict).length,
    enviadasSemResposta: queue.filter(item => item.attempted).length,
    deOutraConta: queue.length - own.length,
    maiorNumeroDeTentativas: Math.max(0, ...queue.map(item => Number(item.retryCount || 0))),
    maisAntigaHaMinutos: Number.isFinite(oldest) ? Math.round((now - oldest) / 60000) : null,
  };
}

export async function buildSyncDiagnostics(view: {isOnline: boolean; status: string; lastSyncedAt: string; serverRevision: number}) {
  const meta = getReplicaMeta();
  const [, role, scope] = (meta?.scopeKey || '||').split('|');
  let session: any = null;
  let reconcile: any = null;
  try { session = JSON.parse(localStorage.getItem('multiplica_plus_session') || 'null'); } catch { /* sessão ilegível */ }
  try { reconcile = JSON.parse(localStorage.getItem('pm_reconcile_report') || 'null'); } catch { /* relatório ilegível */ }
  let serviceWorker = 'não disponível';
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) serviceWorker = `ativo: ${registration.active ? new URL(registration.active.scriptURL).search || 'sim' : 'não'}; aguardando: ${registration.waiting ? 'sim' : 'não'}`;
  } catch { /* navegador sem suporte */ }
  const indicators = getOfficialIndicators();
  return {
    geradoEm: new Date().toISOString(), versao: APP_VERSION, geracaoDeDados: DATA_GENERATION,
    fuso: Intl.DateTimeFormat().resolvedOptions().timeZone, dataNoAparelho: getLocalDateISO(),
    online: view.isOnline, estadoExibido: view.status, ultimaRespostaDoBanco: view.lastSyncedAt || null,
    revisaoRecebida: view.serverRevision,
    copiaLocal: meta ? { revisao: meta.revision, perfil: role, departamento: scope, conferidaEm: meta.fullSnapshotAt } : 'sem registro',
    sessao: session ? { perfil: session.role, departamentoAtivo: session.department || 'todos' } : null,
    fila: summarizeQueue(getSyncQueue(), getOwnSyncQueue()),
    indicadorOficial: indicators ? { dataBase: indicators.asOf, recebidoEm: indicators.receivedAt, pessoas: Object.keys(indicators.items).length } : 'indisponível',
    ultimaConferencia: reconcile, serviceWorker,
  };
}
