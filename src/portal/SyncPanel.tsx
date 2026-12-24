import { createContext, useContext } from 'react';
import { getSyncQueue } from '../services/db';
import type { syncStatus } from '../utils/syncStatus';

export const SyncContext = createContext({
  isOnline: false, isSyncing: false, hasPendingSync: false, lastSyncedAt: '', serverRevision: 0,
  status: {label: 'Sem confirmação', color: '#f97316', detail: 'Aguardando resposta recente do banco'} as ReturnType<typeof syncStatus>,
});

export function SyncPanel() {
  const {isOnline, isSyncing, hasPendingSync, lastSyncedAt, serverRevision, status} = useContext(SyncContext);
  const count = getSyncQueue().length;
  return <section className="glass-card mp95-panel" aria-live="polite">
    <span className="mp85-eyebrow">NESTE DISPOSITIVO</span>
    <h2>Sincronização</h2>
    <p>{isOnline ? 'Com conexão' : 'Sem conexão'} · {isSyncing ? 'Sincronizando' :
      hasPendingSync || count ? 'Há alterações pendentes' : 'Sem pendências locais'}</p>
    <p>{status.label}: {status.detail}.</p>
    <p>Última resposta do banco registrada: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('pt-BR') : 'Aguardando confirmação'}</p>
    <p>Revisão recebida: {serverRevision || '—'} · Operações na fila: {count}</p>
    <small>Este painel mostra apenas este aparelho. Se houver pendências, mantenha o aplicativo aberto e conectado. Preserve os dados locais.</small>
  </section>;
}

