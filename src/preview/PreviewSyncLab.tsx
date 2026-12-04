import {useState} from 'react';
import type {UserSession} from '../services/db';
import {createDemoSyncState,stepDemoSync,demoSyncDiagnostics,type DemoSyncEvent} from './PreviewSyncModel';
export function PreviewSyncLab({session}:{session:UserSession}){
 const [state,setState]=useState(createDemoSyncState);
 if(session.role!=='Pastor'&&session.role!=='Pastor Admin')return null;
 const devices=demoSyncDiagnostics(state);
 const actions:{event:DemoSyncEvent;label:string}[]=[{event:'offline',label:'Simular perda de internet'},{event:'online',label:'Restabelecer conexão'},{event:'timeout',label:'Simular timeout'},{event:'ack-lost',label:'Simular confirmação perdida'},{event:'ack',label:'Confirmar próxima operação'},{event:'remote-delete',label:'Simular exclusão remota'}];
 return <section className="glass-card" style={{padding:16}}><span className="mp85-eyebrow">LABORATÓRIO PASTORAL</span><h2>Diagnóstico de sincronização</h2><p><strong>Simulação isolada</strong> · Nenhum aparelho ou servidor real foi consultado.</p>
 <div className="mp85-metrics"><div className="mp85-metric"><span>Operações pendentes</span><strong>{state.queue.length}</strong></div><div className="mp85-metric"><span>Confirmadas</span><strong>{state.acknowledged.length}</strong></div><div className="mp85-metric attention"><span>Conflitos</span><strong>{state.conflicts.length}</strong></div></div>
 <h3>Aparelhos de exemplo</h3>{devices.map(d=><article key={d.device} style={{padding:'12px 0',borderBottom:'1px solid #e6d8ee'}}><strong>{d.label}</strong><p>{d.conflicts?'Requer conferência':d.pending?'Aguardando confirmação':'Sem pendência simulada'} · {d.pending} na fila</p></article>)}
 <article style={{marginTop:16}}><h3>Teste de fila e conflitos</h3><p>Conexão simulada: <strong>{state.online?'Disponível':'Indisponível'}</strong> · Versão fictícia: {state.version}</p><p>Registro no servidor fictício: {state.deleted?'Excluído':state.present.length+' presenças distintas'}</p><div className="mp85-admin-tabs">{actions.map(a=><button type="button" key={a.event} className="btn btn-secondary" onClick={()=>setState(s=>stepDemoSync(s,a.event))}>{a.label}</button>)}</div><p role="status">{state.lastResult}</p><button type="button" className="btn btn-secondary" onClick={()=>setState(createDemoSyncState())}>Reiniciar somente simulação</button></article>
 <p><small>Modelo de teste em memória. Não implementa nem substitui o protocolo da 8.4; não envia comandos, não limpa armazenamento e não modifica chamadas da igreja.</small></p></section>;
}
