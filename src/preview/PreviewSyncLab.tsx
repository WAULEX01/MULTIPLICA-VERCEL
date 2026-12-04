import {useRef,useState} from 'react';
import {accessLab,replayLabEvents,allowsLabOrigin} from './PreviewLabPersistence';
import type {UserSession} from '../services/db';
import {createDemoSyncState,stepDemoSync,demoSyncDiagnostics,type DemoSyncEvent} from './PreviewSyncModel';
export function PreviewSyncLab({session}:{session:UserSession}){
 const [state,setState]=useState(createDemoSyncState);
 const [persist,setPersist]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const lock=useRef(false);
 const allowed=allowsLabOrigin(window.location.hostname,window.location.protocol);
 const run=async(command:'read'|'reset'|DemoSyncEvent)=>{
  if(lock.current||!allowed||!['Pastor','Pastor Admin'].includes(session.role))return;
  lock.current=true;setBusy(true);setNotice('');
  try{const events=await accessLab(command);setState(replayLabEvents(events));setPersist(true);setNotice('Histórico fictício confirmado no IndexedDB: '+events.length+' eventos.');}
  catch(e){setNotice(e instanceof Error?e.message:'Não foi possível acessar o laboratório. Nenhum sucesso foi presumido.');}
  finally{lock.current=false;setBusy(false);}
 };
 if(session.role!=='Pastor'&&session.role!=='Pastor Admin')return null;
 const devices=demoSyncDiagnostics(state);
 const actions:{event:DemoSyncEvent;label:string}[]=[{event:'offline',label:'Simular perda de internet'},{event:'online',label:'Restabelecer conexão'},{event:'timeout',label:'Simular timeout'},{event:'ack-lost',label:'Simular confirmação perdida'},{event:'ack',label:'Confirmar próxima operação'},{event:'remote-delete',label:'Simular exclusão remota'}];
 return <section className="glass-card" style={{padding:16}}><span className="mp85-eyebrow">LABORATÓRIO PASTORAL</span><h2>Diagnóstico de sincronização</h2><p><strong>Simulação isolada</strong> · Nenhum aparelho ou servidor real foi consultado.</p>
 <div className="mp85-metrics"><div className="mp85-metric"><span>Operações pendentes</span><strong>{state.queue.length}</strong></div><div className="mp85-metric"><span>Confirmadas</span><strong>{state.acknowledged.length}</strong></div><div className="mp85-metric attention"><span>Conflitos</span><strong>{state.conflicts.length}</strong></div></div>
 <h3>Aparelhos de exemplo</h3>{devices.map(d=><article key={d.device} style={{padding:'12px 0',borderBottom:'1px solid #e6d8ee'}}><strong>{d.label}</strong><p>{d.conflicts?'Requer conferência':d.pending?'Aguardando confirmação':'Sem pendência simulada'} · {d.pending} na fila</p></article>)}
 <article style={{marginTop:16}}><h3>Teste de fila e conflitos</h3><div style={{border:'1px solid #e6d8ee',borderRadius:12,padding:12,marginBottom:12}}><strong>Persistência de homologação</strong><p>{persist?'Ativada: somente eventos fictícios são registrados neste navegador.':'Modo em memória. Ative para abrir ou recuperar o histórico de teste; isso substitui a simulação em memória.'}</p><button type="button" className="btn btn-primary" disabled={busy||!allowed} onClick={()=>void run('read')}>{persist?'Recarregar histórico de teste':'Ativar / recuperar histórico'}</button>{!allowed&&<p>Bloqueado neste domínio. Disponível somente em endereço experimental autorizado.</p>}{notice&&<p role="status">{notice}</p>}<small>Teste: simule uma falha, recarregue a página, volte ao painel e recupere o histórico. Outra aba no mesmo endereço pode recuperar o mesmo cenário.</small></div><p>Conexão simulada: <strong>{state.online?'Disponível':'Indisponível'}</strong> · Versão fictícia: {state.version}</p><p>Registro no servidor fictício: {state.deleted?'Excluído':state.present.length+' presenças distintas'}</p><div className="mp85-admin-tabs">{actions.map(a=><button type="button" key={a.event} className="btn btn-secondary" disabled={busy} onClick={()=>{if(persist)void run(a.event);else setState(s=>stepDemoSync(s,a.event));}}>{a.label}</button>)}</div><p role="status">{state.lastResult}</p><button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>{if(!window.confirm('Reiniciar somente o cenário fictício?'))return;if(persist)void run('reset');else setState(createDemoSyncState());}}>Reiniciar somente simulação</button></article>
 <p><small>Modelo fictício com opção de armazenamento local separado. Não implementa o protocolo da 8.4, não envia comandos nem modifica chamadas da igreja. Reiniciar afeta somente o histórico do laboratório.</small></p></section>;
}
