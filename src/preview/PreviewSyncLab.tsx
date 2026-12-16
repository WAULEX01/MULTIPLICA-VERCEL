import {useEffect,useRef,useState} from 'react';
import {accessLab,replayLabEvents,allowsLabOrigin} from './PreviewLabPersistence';
import type {UserSession} from '../services/db';
import {createDemoSyncState,stepDemoSync,demoSyncDiagnostics,type DemoSyncEvent} from './PreviewSyncModel';
import {recoverDemoQueue,type DemoRecoveryResult} from './PreviewRecovery';
const labels:Record<DemoRecoveryResult['status'],string>={complete:'Fila fictícia confirmada',conflict:'Conflito preservado para conferência',pending:'Limite atingido; pendências preservadas',cancelled:'Recuperação interrompida',error:'Falha no laboratório; releia o histórico antes de repetir'};
export function PreviewSyncLab({session}:{session:UserSession}){
 const [state,setState]=useState(createDemoSyncState);
 const [persist,setPersist]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const [busy,setBusy]=useState(false);
 const [recovering,setRecovering]=useState(false);
 const [notice,setNotice]=useState('');
 const [report,setReport]=useState<DemoRecoveryResult|null>(null);
 const lock=useRef(false),stop=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop.current=true;};},[]);
 const allowed=allowsLabOrigin(window.location.hostname,window.location.protocol);
 const authorized=session.role==='Pastor'||session.role==='Pastor Admin';
 const run=async(command:'read'|'reset'|DemoSyncEvent)=>{
  if(lock.current||!allowed||!authorized)return;
  lock.current=true;setBusy(true);setNotice('');setReport(null);
  try{const events=await accessLab(command);if(mounted.current){setState(replayLabEvents(events));setPersist(true);setUncertain(false);setNotice('Histórico fictício confirmado no IndexedDB: '+events.length+' eventos.');}}
  catch(e){if(mounted.current){setUncertain(true);setNotice(e instanceof Error?e.message:'Não foi possível acessar o laboratório. Nenhum sucesso foi presumido.');}}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 const recover=async(loseFirstAck:boolean)=>{
  if(lock.current||!authorized||uncertain||(persist&&!allowed))return;
  lock.current=true;stop.current=false;setBusy(true);setRecovering(true);setReport(null);
  let current=state;
  try{
   if(persist){current=replayLabEvents(await accessLab('read'));if(mounted.current)setState(current);}
   const result=await recoverDemoQueue({initial:current,loseFirstAck,
    cancelled:()=>stop.current||!mounted.current,
    wait:ms=>new Promise<void>(resolve=>setTimeout(resolve,ms)),
    progress:message=>{if(mounted.current)setNotice(message);},
    attempt:async event=>{
     current=persist?replayLabEvents(await accessLab(event)):stepDemoSync(current,event);
     if(mounted.current)setState(current);
     return current;
    }});
   if(mounted.current){setReport(result);setNotice(labels[result.status]);if(result.status==='error'&&persist)setUncertain(true);}
  }catch{if(mounted.current){setUncertain(persist);setNotice('Não foi possível recuperar o histórico fictício.');}}
  finally{lock.current=false;if(mounted.current){setBusy(false);setRecovering(false);}}
 };
 const apply=(event:DemoSyncEvent)=>{if(lock.current||uncertain)return;setReport(null);if(persist)void run(event);else setState(s=>stepDemoSync(s,event));};
 if(!authorized)return null;
 const devices=demoSyncDiagnostics(state);
 const actions:{event:DemoSyncEvent;label:string}[]=[{event:'offline',label:'Simular perda de internet'},{event:'online',label:'Restabelecer conexão'},{event:'timeout',label:'Simular timeout'},{event:'ack-lost',label:'Simular confirmação perdida'},{event:'ack',label:'Confirmar próxima operação'},{event:'remote-delete',label:'Simular exclusão remota'}];
 return <section className="glass-card" style={{padding:16}}><span className="mp85-eyebrow">LABORATÓRIO PASTORAL</span><h2>Diagnóstico de sincronização</h2><p><strong>Simulação isolada</strong> · Nenhum aparelho ou servidor real foi consultado.</p>
 <div className="mp85-metrics"><div className="mp85-metric"><span>Operações pendentes</span><strong>{uncertain?'—':state.queue.length}</strong></div><div className="mp85-metric"><span>Confirmadas</span><strong>{uncertain?'—':state.acknowledged.length}</strong></div><div className="mp85-metric attention"><span>Conflitos</span><strong>{uncertain?'—':state.conflicts.length}</strong></div></div>
 <h3>Aparelhos de exemplo</h3>{!uncertain&&devices.map(d=><article key={d.device} style={{padding:'12px 0',borderBottom:'1px solid #e6d8ee'}}><strong>{d.label}</strong><p>{d.conflicts?'Requer conferência':d.pending?'Aguardando confirmação':'Sem pendência simulada'} · {d.pending} na fila</p></article>)}
 <article style={{marginTop:16}}><h3>Persistência de homologação</h3><p>{uncertain?'Histórico não confirmado. Releia antes de continuar.':persist?'Ativada: somente eventos fictícios neste navegador.':'Modo em memória. Ativar substitui a simulação pelo histórico local.'}</p><button type="button" className="btn btn-primary" disabled={busy||!allowed} onClick={()=>void run('read')}>{persist||uncertain?'Recuperar histórico de teste':'Ativar / recuperar histórico'}</button>{!allowed&&<p>Persistência bloqueada neste domínio. Use endereço experimental autorizado.</p>}<p><small>Recarregue a página e recupere o histórico para testar a preservação da fila.</small></p></article>
 <article style={{marginTop:16,border:'1px solid #e6d8ee',borderRadius:12,padding:12}}><h3>Recuperação automática</h3><p>Até quatro tentativas simuladas, com espera progressiva de 1, 2 e 4 segundos quando não há confirmação. Conflitos interrompem a recuperação.</p><div className="mp85-admin-tabs"><button type="button" className="btn btn-primary" disabled={busy||uncertain||!state.queue.length} onClick={()=>void recover(false)}>Recuperar fila fictícia</button><button type="button" className="btn btn-secondary" disabled={busy||uncertain||!state.queue.length} onClick={()=>void recover(true)}>Testar confirmação perdida</button>{recovering&&<button type="button" className="btn btn-secondary" onClick={()=>{stop.current=true;setNotice('Interrupção solicitada. Aguarde a tentativa em curso.');}}>Interromper</button>}</div>
 {notice&&<p role="status">{notice}</p>}{report&&<div><strong>{labels[report.status]}</strong><p>{report.attempts} tentativa(s) · {report.confirmed} confirmação(ões) observada(s) · {report.status==='error'?'Fila não confirmada':report.remaining+' pendente(s)'}</p><small>Esperas: {report.waits.length?report.waits.map(ms=>ms/1000+' s').join(', '):'Nenhuma'}</small></div>}</article>
 <article style={{marginTop:16}}><h3>Teste manual de fila e conflitos</h3><p>Conexão simulada: <strong>{state.online?'Disponível':'Indisponível'}</strong> · Versão fictícia: {state.version}</p><p>Registro no servidor fictício: {state.deleted?'Excluído':state.present.length+' presenças distintas'}</p><div className="mp85-admin-tabs">{actions.map(a=><button type="button" key={a.event} className="btn btn-secondary" disabled={busy||uncertain} onClick={()=>apply(a.event)}>{a.label}</button>)}</div><p role="status">{state.lastResult}</p><button type="button" className="btn btn-secondary" disabled={busy||uncertain} onClick={()=>{if(!window.confirm('Reiniciar somente o cenário fictício?'))return;setReport(null);setNotice('');if(persist)void run('reset');else setState(createDemoSyncState());}}>Reiniciar somente simulação</button></article>
 <p><small>Recuperação somente demonstrativa, iniciada pelo pastor. Não envia dados, não consulta a internet nem modifica chamadas da igreja. O reset afeta apenas o cenário fictício.</small></p></section>;
}
