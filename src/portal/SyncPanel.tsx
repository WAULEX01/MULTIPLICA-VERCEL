import { createContext, useContext, useState } from 'react';
import { currentQueueOwner, getOwnSyncQueue, getPendingSyncQueue, getSyncQueue } from '../services/db';
import { buildSyncDiagnostics } from '../utils/syncDiagnostics';
import type { syncStatus } from '../utils/syncStatus';

export const SyncContext = createContext({
  isOnline: false, isSyncing: false, hasPendingSync: false, lastSyncedAt: '', serverRevision: 0,
  status: {label: 'Sem confirmação', color: '#f97316', detail: 'Aguardando resposta recente do banco'} as ReturnType<typeof syncStatus>,
  scopeKey: '', replicaReady: false,
  verifyWithServer: async () => {},
  settleConflict: (_operationId: string, _choice: 'local' | 'servidor') => {},
});

const TYPE_LABEL: Record<string, string> = {
  people: 'Cadastro', departments: 'Departamento', attendances: 'Chamada', goals: 'Meta', pastoralLogs: 'Contato pastoral',
  weeklyMissions: 'Missão semanal', specialMissions: 'Missão especial', messageHistory: 'Mensagem', events: 'Evento', activityLogs: 'Auditoria',
};
const FIELD_LABEL: Record<string, string> = {
  name: 'nome', phone: 'telefone', department: 'departamento principal', departments: 'departamentos', status: 'situação', role: 'função',
  startDate: 'data de início', birthDate: 'nascimento', address: 'endereço', observations: 'observações', date: 'data', type: 'tipo',
  title: 'título', description: 'descrição', notes: 'anotação', deleted: 'excluído', password: 'senha', username: 'usuário',
};
const show = (field: string, value: unknown) => {
  if (field === 'password') return 'valor oculto';
  if (value === null || value === undefined || value === '') return 'vazio';
  if (typeof value === 'boolean') return value ? 'sim' : 'não';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

export function SyncPanel() {
  const {isOnline, isSyncing, lastSyncedAt, serverRevision, status, verifyWithServer, settleConflict} = useContext(SyncContext);
  const [checking, setChecking] = useState(false);
  const [report, setReport] = useState('');
  const own = getPendingSyncQueue(currentQueueOwner());
  const foreign = getSyncQueue().length - getOwnSyncQueue(currentQueueOwner()).length;
  const refused = own.filter(item => item.refusedAt).length;
  const conflicts = own.filter(item => item.conflict);
  const verify = async () => {
    setChecking(true);
    try { await verifyWithServer(); } finally { setChecking(false); }
  };
  return <section className="glass-card mp95-panel" aria-live="polite">
    <span className="mp85-eyebrow">NESTE DISPOSITIVO</span>
    <h2>Sincronização</h2>
    <p>{isOnline ? 'Com conexão' : 'Sem conexão'} · {isSyncing ? 'Sincronizando' :
      own.length ? 'Há alterações pendentes' : 'Sem pendências locais'}</p>
    <p>{status.label}: {status.detail}.</p>
    <p>Última resposta do banco registrada: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('pt-BR') : 'Aguardando confirmação'}</p>
    <p>Revisão recebida: {serverRevision || '—'} · Operações na fila: {own.length}</p>
    {foreign > 0 && <p>{foreign} {foreign === 1 ? 'alteração feita' : 'alterações feitas'} por outra conta neste aparelho. Só será enviada quando essa pessoa entrar novamente.</p>}
    {refused > 0 && <p>O banco recusou {refused} {refused === 1 ? 'alteração' : 'alterações'} por falta de permissão. Continua guardada aqui; fale com a Secretaria Geral.</p>}
    {conflicts.map(item => {
      const fields = Object.entries(item.conflict!.fields);
      return <div key={item.id} role="group" aria-label="Alteração em conflito" style={{border:'1px solid #f97316',borderRadius:12,padding:12,margin:'10px 0'}}>
        <strong>{TYPE_LABEL[item.type] || item.type}: {item.data?.name || item.data?.title || item.data?.date || 'registro'}</strong>
        {fields.length === 0
          ? <p>O banco não disponibiliza este registro para a sua conta. A alteração continua guardada aqui; fale com a Secretaria Geral.</p>
          : <>
            <p>Outra pessoa mudou o mesmo dado. Nada foi enviado ainda.</p>
            <ul style={{paddingLeft:18,margin:'6px 0 10px'}}>{fields.map(([field, value]) => <li key={field}>{FIELD_LABEL[field] || field}: neste aparelho “{show(field, value.local)}”; no banco “{show(field, value.server)}”</li>)}</ul>
            <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
              <button type="button" className="btn btn-secondary" onClick={() => settleConflict(item.id, 'servidor')}>Ficar com o do banco</button>
              <button type="button" className="btn btn-secondary" onClick={() => settleConflict(item.id, 'local')}>Enviar o deste aparelho</button>
            </div>
          </>}
      </div>;
    })}
    <div style={{display:'flex',gap:8,flexWrap:'wrap',margin:'10px 0'}}>
      <button type="button" className="btn btn-secondary" disabled={!isOnline || checking} onClick={() => void verify()}>{checking ? 'Conferindo…' : 'Conferir com o banco'}</button>
      <button type="button" className="btn btn-secondary" onClick={async () => {
        const text = JSON.stringify(await buildSyncDiagnostics({isOnline, status: status.label, lastSyncedAt, serverRevision}), null, 2);
        setReport(text);
        try { await navigator.clipboard.writeText(text); } catch { /* o texto fica visível para copiar à mão */ }
      }}>Copiar diagnóstico</button>
    </div>
    {report && <textarea readOnly aria-label="Diagnóstico sem dados pessoais" value={report} rows={8} style={{width:'100%',fontFamily:'monospace',fontSize:12}}/>}
    <small>Este painel mostra apenas este aparelho. Conferir não apaga pendências. Se houver pendências, mantenha o aplicativo aberto e conectado.</small>
  </section>;
}
