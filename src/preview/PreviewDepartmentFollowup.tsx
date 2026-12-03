import { useState } from 'react';
import type { AppDatabase, UserSession, AttendanceRecord } from '../services/db';

export const canReviewCalls=(s:UserSession)=>['Pastor','Pastor Admin','Secretaria Geral'].includes(s.role);
const br=(date:string)=>date.split('-').reverse().join('/');
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Porto_Velho'});
const grid={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:12};
const card={padding:14,borderRadius:12};
const types:AttendanceRecord['type'][]=['Domingo','EBD','Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Manual'];

export function DemoDeviceAudit({db,session}:{db:AppDatabase;session:UserSession}){
 const [consent,setConsent]=useState(false);
 const [saved,setSaved]=useState(false);
 if(session.role!=='Líder'||!session.department)return null;
 const dept=session.department;
 const people=db.people.filter(p=>p.department===dept).map(p=>({id:p.id,name:p.name,department:p.department,status:p.status,role:p.role,updatedAt:p.updatedAt,updatedBy:p.updatedBy,deleted:p.deleted}));
 const ids=new Set(people.map(p=>p.id));
 const attendances=db.attendances.filter(a=>a.department===dept).map(a=>({id:a.id,date:a.date,type:a.type,department:a.department,presentIds:a.presentIds.filter(id=>ids.has(id)),updatedAt:a.updatedAt,updatedBy:a.updatedBy,deleted:a.deleted}));
 const activityLogs=(db.activityLogs||[]).filter(a=>a.recordedBy===session.personId||a.recordedBy===session.code).map(a=>({id:a.id,recordedBy:a.recordedBy,action:a.action,timestamp:a.timestamp}));
 const pastoralLogs=db.pastoralLogs.filter(a=>ids.has(a.personId)&&a.recordedBy===session.personId).map(a=>({id:a.id,personId:a.personId,date:a.date,type:a.type,recordedBy:a.recordedBy}));
 const download=()=>{
  if(!consent)return;
  const report={format:'multiplica-device-audit-demo-v1',simulation:true,version:'8.5.0',exportedAt:new Date().toISOString(),department:dept,user:{id:session.personId,role:session.role},sources:{memory:{people,attendances,activityLogs,pastoralLogs}},queue:[],notice:'Dados fictícios. Armazenamento real e Supabase não consultados.'};
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='auditoria-dispositivo-DEMO.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setSaved(true);
 };
 return <section className="glass-card" style={{padding:20,maxWidth:760}}>
  <h1>Configurações do líder</h1><p>{dept}</p><h2>Auditoria do dispositivo</h2>
  <p>Confira cadastros, chamadas e alterações antes de encaminhar o diagnóstico ao pastor.</p>
  <p><strong>Demonstração isolada:</strong> somente dados fictícios em memória. Nenhum armazenamento real foi consultado.</p>
  <div style={grid}>{[['Cadastros',people.length],['Chamadas',attendances.length],['Atividades próprias',activityLogs.length],['Pendências simuladas',0]].map(([label,n])=><div className="glass-card" style={card} key={label}><small>{label}</small><h2>{n}</h2></div>)}</div>
  <p><label><input type="checkbox" checked={consent} onChange={e=>{setConsent(e.target.checked);setSaved(false);}}/> Autorizo a exportação de demonstração.</label></p>
  <button type="button" className="btn btn-primary" disabled={!consent} onClick={download}>Exportar auditoria (JSON)</button>
  {saved&&<p role="status">Arquivo demonstrativo gerado. Nenhum dado transmitido.</p>}
  <p><small>Sem senhas, tokens, restauração ou sincronização forçada.</small></p>
 </section>;
}

// The unit of this report is one active department per date and worship type.
export function departmentCallSummary(db:AppDatabase,date:string,type:AttendanceRecord['type']){
 const active=db.attendances.filter(a=>!a.deleted);
 const history=[...new Set(active.filter(a=>a.type===type&&a.date<=date).map(a=>a.date))].sort().reverse().slice(0,4);
 const rows=db.departments.filter(d=>!d.deleted).map(d=>{
  const own=active.filter(a=>a.department===d.name&&a.type===type);
  const calls=own.filter(a=>a.date===date);
  const last=[...calls].sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''))[0];
  const missing=history.filter(day=>!own.some(a=>a.date===day));
  return {id:d.id,name:d.name,done:calls.length>0,who:last?.updatedBy?(db.people.find(p=>p.id===last.updatedBy)?.name||'Autor não identificado'):'Não registrado',time:last?.updatedAt?new Date(last.updatedAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Porto_Velho'}):'—',missing,prior:own.filter(a=>a.date<=date).map(a=>a.date).sort().reverse()[0],rate:history.length?Math.round(100*(history.length-missing.length)/history.length):null};
 });
 const done=rows.filter(r=>r.done).length,pending=rows.length-done,pct=rows.length?Math.round(100*done/rows.length):0;
 return {rows,done,pending,pct,history};
}
export function latestDemoService(db:AppDatabase){
 const last=db.attendances.filter(a=>!a.deleted).sort((a,b)=>b.date.localeCompare(a.date))[0];
 return {date:last?.date||today(),type:last?.type||'Domingo' as AttendanceRecord['type']};
}
export function DemoCallShortcut({db,session,onOpen}:{db:AppDatabase;session:UserSession;onOpen:()=>void}){
 if(!canReviewCalls(session))return null;
 const {date,type}=latestDemoService(db);
 const {rows,done,pending}=departmentCallSummary(db,date,type);
 return <section className="glass-card" style={{padding:16,marginBottom:16,borderTop:'4px solid '+(pending?'#dc2626':'#16a34a')}}>
  <h2>Chamadas dos departamentos</h2><p><small>Último culto com registro · {br(date)} · {type} · demonstração</small></p>
  <div style={grid}><div style={{...card,border:'2px solid #dc2626'}}><small>DEPARTAMENTOS SEM CHAMADA</small><div style={{fontSize:'2.6rem',fontWeight:800,lineHeight:1.15}}>{pending}</div></div><div style={{...card,border:'2px solid #16a34a'}}><small>DEPARTAMENTOS COM CHAMADA</small><div style={{fontSize:'2.6rem',fontWeight:800,lineHeight:1.15}}>{done} / {rows.length}</div></div></div>
  {pending>0?<div style={{margin:'12px 0'}}><strong>Precisam de acompanhamento:</strong><ul>{rows.filter(r=>!r.done).map(r=><li key={r.id}>{r.name}</li>)}</ul></div>:<p>Todos os departamentos têm registro nesse culto.</p>}
  <button type="button" className="btn btn-primary" onClick={onOpen}>Ver controle de chamadas por culto</button>
 </section>;
}
export function DemoCallOverview({db,session}:{db:AppDatabase;session:UserSession}){
 const [date,setDate]=useState(()=>latestDemoService(db).date);
 const [type,setType]=useState<AttendanceRecord['type']>(()=>latestDemoService(db).type);
 const [filter,setFilter]=useState('all');
 const [selectedId,setSelectedId]=useState('');
 const [recipient,setRecipient]=useState('Líder principal');
 const [edited,setEdited]=useState<string|null>(null);
 const [feedback,setFeedback]=useState('');
 if(!canReviewCalls(session))return null;
 const {rows,done,pending,pct,history}=departmentCallSummary(db,date,type);
 const visible=rows.filter(r=>filter==='all'||(filter==='done'?r.done:!r.done)).sort((a,b)=>Number(a.done)-Number(b.done)||b.missing.length-a.missing.length||a.name.localeCompare(b.name,'pt-BR'));
 const selected=rows.find(r=>r.id===selectedId);
 const select=(id:string)=>{setSelectedId(id);setRecipient('Líder principal');setEdited(null);setFeedback('');};
 const message=selected?'A paz do Senhor! Gostaria de contar com seu apoio, como '+recipient.toLowerCase()+' do departamento '+selected.name+'. Na conferência do culto de '+br(date)+' ('+type+'), '+(selected.done?'a chamada está registrada.':'não localizamos a chamada no painel.')+(selected.missing.length?' Também precisamos conferir as datas '+selected.missing.map(br).join(', ')+'.':'')+' Por favor, verifique se as chamadas foram feitas, se ficaram pendentes no aparelho ou se houve dificuldade de sincronização. Estamos à disposição para ajudar. Deus abençoe!':'';
 const text=edited??message;
 const copy=async()=>{try{await navigator.clipboard.writeText(text);setFeedback('Mensagem copiada. Nenhum envio realizado.');}catch{setFeedback('Selecione e copie o texto manualmente.');}};
 return <section className="glass-card" style={{padding:20}}>
  <h1>Controle de chamadas por culto</h1><p>O indicador mede departamentos com ou sem registro de chamada, não pessoas presentes ou ausentes. • Demonstração</p>
  <div style={{...grid,margin:'16px 0'}}>
   <label>Data do culto <input type="date" value={date} onChange={e=>{if(e.target.value){setDate(e.target.value);select('');}}}/></label>
   <label>Tipo de culto <select value={type} onChange={e=>{setType(e.target.value as AttendanceRecord['type']);select('');}}>{types.map(t=><option key={t}>{t}</option>)}</select></label>
   <label>Exibir <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos</option><option value="done">Registradas</option><option value="pending">Sem registro</option></select></label>
  </div>
  <div style={grid}>{[['SEM CHAMADA',pending,'#dc2626','pending'],['COM CHAMADA',done,'#16a34a','done'],['TOTAL DE DEPARTAMENTOS',rows.length,'#2563eb','all']].map(([label,n,color,value])=><button key={label} type="button" aria-pressed={filter===value} onClick={()=>{setFilter(String(value));select('');}} className="glass-card" style={{...card,textAlign:'left',color:'inherit',border:'2px solid '+color,cursor:'pointer'}}><small style={{fontWeight:700}}>{label}</small><div style={{fontSize:'clamp(2rem,5vw,3.25rem)',fontWeight:800,lineHeight:1.1}}>{n}</div><small>departamentos · toque para filtrar</small></button>)}</div>
  <p><strong>{pct}%</strong> dos departamentos têm chamada registrada em {br(date)} ({type}).</p>
  {done===0&&<p role="status"><strong>Nenhuma chamada encontrada para o culto escolhido.</strong> Confirme a programação antes de cobrar os departamentos.</p>}
  {pending>0&&<section style={{...card,border:'2px solid #dc2626',margin:'12px 0'}}><h2>{pending} {pending===1?'departamento sem chamada':'departamentos sem chamada'}</h2><div style={{display:'grid',gap:8}}>{rows.filter(r=>!r.done).map(r=><button key={r.id} type="button" className="btn btn-secondary" style={{textAlign:'left',justifyContent:'space-between',whiteSpace:'normal'}} onClick={()=>{setFilter('pending');select(r.id);}}>● {r.name} — acompanhar →</button>)}</div></section>}
  <progress max={100} value={pct} aria-label="Cobertura de chamadas" style={{width:'100%',margin:'16px 0'}}/>
  <h2>Avaliação dos departamentos</h2><p><small>Últimos {history.length} cultos do tipo escolhido com algum registro; não é uma escala oficial.</small></p>
  <div style={{display:'grid',gap:12}}>{visible.map(r=><article key={r.id} className="glass-card" style={{...card,borderLeft:'4px solid '+(r.done?'#16a34a':'#dc2626')}}>
   <div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><strong>{r.name}</strong><strong>{r.done?'✓ Registrada':'● Sem registro'}</strong></div>
   <p>{r.done?'Última atualização: '+r.who+' · '+r.time:'Nenhuma chamada encontrada para esse culto.'}</p>
   <p><strong>{r.rate===null?'Sem base para avaliação':r.missing.length===0?'Regular':r.missing.length>=2?'Atenção prioritária':'Acompanhar'}</strong> · {r.rate===null?'—':r.rate+'%'} · {r.missing.length} datas sem registro</p>
   <p><small>Última chamada: {r.prior?br(r.prior):'Não localizada'}{r.missing.length?' · Conferir: '+r.missing.map(br).join(', '):''}</small></p>
   {(!r.done||r.missing.length>0)&&<button className="btn btn-secondary btn-small" type="button" onClick={()=>select(r.id)}>Acompanhar departamento</button>}
   {selected?.id===r.id&&<div style={{...card,border:'1px solid #b7c2d0',marginTop:12}}>
    <h3>Contatos e orientação pastoral</h3><p><small>Responsáveis oficiais ainda não vinculados na demonstração.</small></p>
    {['Líder principal','1º secretário','2º secretário'].map(role=><div key={role} style={{padding:'10px 0',borderBottom:'1px solid #d1d5db',display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><div><strong>{role}</strong><br/><small>Nome e telefone: a conferir</small></div><button type="button" className="btn btn-secondary btn-small" aria-pressed={recipient===role} onClick={()=>{setRecipient(role);setEdited(null);setFeedback('');}}>Preparar mensagem</button></div>)}
    <p>Mensagem para: <strong>{recipient}</strong></p><textarea aria-label="Mensagem de orientação" rows={6} style={{width:'100%',boxSizing:'border-box'}} value={text} onChange={e=>{setEdited(e.target.value);setFeedback('');}}/>
    <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:8}}><button type="button" className="btn btn-primary btn-small" disabled={!text.trim()} onClick={copy}>Copiar mensagem</button><button type="button" className="btn btn-secondary btn-small" onClick={()=>select('')}>Fechar detalhes</button></div>{feedback&&<p role="status">{feedback}</p>}
    <small>Sem envio automático. Confirme os contatos antes de enviar.</small>
   </div>}
  </article>)}{!visible.length&&<p>Nenhum departamento nesta seleção.</p>}</div>
  <p><small>Sem registro pode indicar falha de sincronização ou ausência de escala, não necessariamente falta de atuação. O autor exibido é o último responsável registrado.</small></p>
 </section>;
}
