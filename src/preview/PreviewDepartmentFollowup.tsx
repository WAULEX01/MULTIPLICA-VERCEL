import { useState } from 'react';
import type { AppDatabase, UserSession, AttendanceRecord } from '../services/db';

export const canReviewCalls=(s:UserSession)=>['Pastor','Pastor Admin','Secretaria Geral'].includes(s.role);
const br=(date:string)=>date.split('-').reverse().join('/');
const today=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Porto_Velho',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k)?.value).join('-');};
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

// Official worship dates are calendar-based, even if no department submitted a call.
export function officialType(date:string):AttendanceRecord['type']|null{
 const day=new Date(date+'T12:00:00Z').getUTCDay();
 return day===0?'Domingo':day===4?'Quinta':null;
}
function shiftDate(date:string,days:number){
 const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);
}
export function officialDates(from:string,through:string){
 const result:string[]=[];
 for(let day=from;day<=through;day=shiftDate(day,1))if(officialType(day))result.push(day);
 return result;
}
export function departmentCallSummary(db:AppDatabase,date:string,type:AttendanceRecord['type'],asOf=today()){
 const active=db.attendances.filter(a=>!a.deleted);
 const official=officialType(date)===type;
 const overdue=official&&date<asOf;
 const cutoff=date<asOf?date:shiftDate(asOf,-1);
 const history=officialDates(shiftDate(cutoff,-20),cutoff).slice(-4).reverse();
 const rows=db.departments.filter(d=>!d.deleted).map(d=>{
  const own=active.filter(a=>a.department===d.name);
  const calls=own.filter(a=>a.date===date&&a.type===type);
  const last=[...calls].sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''))[0];
  const missing=history.filter(day=>!own.some(a=>a.date===day&&a.type===officialType(day)));
  return {id:d.id,name:d.name,done:calls.length>0,who:last?.updatedBy?(db.people.find(p=>p.id===last.updatedBy)?.name||'Autor não identificado'):'Não registrado',time:last?.updatedAt?new Date(last.updatedAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Porto_Velho'}):'—',missing,prior:own.filter(a=>a.date<=date&&officialType(a.date)===a.type).map(a=>a.date).sort().reverse()[0],rate:history.length?Math.round(100*(history.length-missing.length)/history.length):null};
 });
 const done=rows.filter(r=>r.done).length,unregistered=rows.length-done,pending=overdue?unregistered:0,pct=rows.length?Math.round(100*done/rows.length):0;
 return {rows,done,pending,unregistered,pct,history,official,overdue};
}
export function latestDemoService(_db:AppDatabase,asOf=today()){
 const date=officialDates(shiftDate(asOf,-7),shiftDate(asOf,-1)).pop()||shiftDate(asOf,-1);
 return {date,type:officialType(date)||'Domingo'};
}
export function monthlyDepartmentRanking(db:AppDatabase,month:string,asOf=today()){
 const start=month+'-01',next=new Date(start+'T12:00:00Z');next.setUTCMonth(next.getUTCMonth()+1);
 const last=shiftDate(next.toISOString().slice(0,10),-1),cutoff=last<asOf?last:shiftDate(asOf,-1);
 const official=officialDates(start,cutoff);
 const end=last<asOf?last:asOf;
 const inPeriod=(d:string)=>d>=start&&d<=end;
 return db.departments.filter(d=>!d.deleted).map(d=>{
  const calls=db.attendances.filter(a=>!a.deleted&&a.department===d.name&&inPeriod(a.date));
  const completed=official.filter(day=>calls.some(a=>a.date===day&&a.type===officialType(day))).length;
  const extras=new Set(calls.filter(a=>a.type!==officialType(a.date)).map(a=>a.date+'|'+a.type)).size;
  const ids=new Set(db.people.filter(p=>!p.deleted&&p.department===d.name).map(p=>p.id));
  const care=db.pastoralLogs.filter(p=>!p.deleted&&ids.has(p.personId)&&inPeriod(p.date));
  const interactions=new Set(care.map(p=>p.personId+'|'+p.date+'|'+p.type)).size;
  const cared=new Set(care.map(p=>p.personId)).size;
  return {id:d.id,name:d.name,completed,expected:official.length,missing:official.length-completed,rate:official.length?Math.round(completed*100/official.length):null,extras,interactions,cared,score:extras+interactions};
 }).sort((a,b)=>b.score-a.score||b.completed-a.completed||a.name.localeCompare(b.name,'pt-BR'));
}
export type DemoFollowup={id:string;departmentId:string;date:string;type:AttendanceRecord['type'];status:'Em acompanhamento'|'Aguardando retorno'|'Resolvido';reason:string;note:string;recipient:string;author:string;at:string};
export function DemoDepartmentRanking({db,session}:{db:AppDatabase;session:UserSession}){
 const [month,setMonth]=useState(today().slice(0,7));
 if(!canReviewCalls(session))return null;
 const rows=monthlyDepartmentRanking(db,month);
 return <section className="glass-card" style={{padding:20}}><h1>Ranking de cuidado departamental</h1><p>Reconheça iniciativas extras e acompanhamento dos fiéis, sem confundir com a regularidade obrigatória.</p><label>Mês <input type="month" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value);}}/></label>
 <p><small>Critério experimental: 1 ponto por chamada extra distinta (dia/tipo) e 1 por acompanhamento pastoral distinto (pessoa/dia/tipo). Desempate por cultos oficiais registrados e nome. Sem pontuar duplicatas ou simples cliques.</small></p>
 <div style={{display:'grid',gap:10}}>{rows.map((r,i)=><article className="glass-card" key={r.id} style={{...card,borderLeft:'4px solid #2563eb'}}><strong>{i+1}º · {r.name}</strong><h2>{r.score} pontos</h2><p>{r.extras} chamadas extras · {r.interactions} acompanhamentos · {r.cared} pessoas distintas acompanhadas</p><p>Regularidade oficial: {r.completed}/{r.expected} · {r.rate===null?'Sem cultos encerrados':r.rate+'%'} · {r.missing} pendências</p></article>)}</div><small>Dados fictícios; o ranking não mede espiritualidade nem substitui o cuidado pastoral. Atribuição pelo departamento principal da pessoa.</small></section>;
}
export function DemoCallShortcut({db,session,onOpen}:{db:AppDatabase;session:UserSession;onOpen:()=>void}){
 if(!canReviewCalls(session))return null;
 const {date,type}=latestDemoService(db);
 const {rows,done,pending}=departmentCallSummary(db,date,type);
 return <section className="glass-card" style={{padding:16,marginBottom:16,borderTop:'4px solid '+(pending?'#dc2626':'#16a34a')}}>
  <h2>Chamadas dos departamentos</h2><p><small>Último culto oficial encerrado · {br(date)} · {type} · demonstração</small></p>
  <div style={grid}><div style={{...card,border:'2px solid #dc2626'}}><small>DEPARTAMENTOS SEM CHAMADA</small><div style={{fontSize:'2.6rem',fontWeight:800,lineHeight:1.15}}>{pending}</div></div><div style={{...card,border:'2px solid #16a34a'}}><small>DEPARTAMENTOS COM CHAMADA</small><div style={{fontSize:'2.6rem',fontWeight:800,lineHeight:1.15}}>{done} / {rows.length}</div></div></div>
  {pending>0?<div style={{margin:'12px 0'}}><strong>Precisam de acompanhamento:</strong><ul>{rows.filter(r=>!r.done).map(r=><li key={r.id}>{r.name}</li>)}</ul></div>:<p>Todos os departamentos têm registro nesse culto.</p>}
  <button type="button" className="btn btn-primary" onClick={onOpen}>Ver controle de chamadas por culto</button>
 </section>;
}
export function DemoCallOverview({db,session,followups,onFollowup}:{db:AppDatabase;session:UserSession;followups:DemoFollowup[];onFollowup:(entry:DemoFollowup)=>void}){
 const [date,setDate]=useState(()=>latestDemoService(db).date);
 const [type,setType]=useState<AttendanceRecord['type']>(()=>latestDemoService(db).type);
 const [filter,setFilter]=useState('all');
 const [pendingMonth,setPendingMonth]=useState(()=>latestDemoService(db).date.slice(0,7));
 const [selectedId,setSelectedId]=useState('');
 const [recipient,setRecipient]=useState('Líder principal');
 const [edited,setEdited]=useState<string|null>(null);
 const [feedback,setFeedback]=useState('');
 const [reason,setReason]=useState('A verificar');
 const [note,setNote]=useState('');
 const [followStatus,setFollowStatus]=useState<DemoFollowup['status']>('Em acompanhamento');
 if(!canReviewCalls(session))return null;
 const {rows,done,pending,unregistered,pct,history,official,overdue}=departmentCallSummary(db,date,type);
 const visible=rows.filter(r=>filter==='all'||(filter==='done'?r.done:!r.done)).sort((a,b)=>Number(a.done)-Number(b.done)||b.missing.length-a.missing.length||a.name.localeCompare(b.name,'pt-BR'));
 const monthStart=pendingMonth+'-01';
 const nextMonth=new Date(monthStart+'T12:00:00Z');nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1);
 const lastMonthDay=shiftDate(nextMonth.toISOString().slice(0,10),-1);
 const yesterday=shiftDate(today(),-1);
 const monthDays=officialDates(monthStart,lastMonthDay<yesterday?lastMonthDay:yesterday).reverse();
 const pendingServices=monthDays.map(day=>({day,type:officialType(day)!,report:departmentCallSummary(db,day,officialType(day)!)})).filter(item=>item.report.pending>0);
 const selected=rows.find(r=>r.id===selectedId);
 const currentFollowups=followups.filter(f=>f.departmentId===selectedId&&f.date===date&&f.type===type);
 const saveFollowup=()=>{if(!selected||!note.trim()||!overdue||selected.done)return;onFollowup({id:crypto.randomUUID(),departmentId:selected.id,date,type,status:followStatus,reason,note:note.trim(),recipient,author:session.name,at:new Date().toISOString()});setNote('');setFeedback('Acompanhamento registrado nesta sessão de teste.');};
 const select=(id:string)=>{setSelectedId(id);setRecipient('Líder principal');setEdited(null);setFeedback('');setReason('A verificar');setNote('');setFollowStatus('Em acompanhamento');};
 const message=selected?'*IEAD-JOTA | CONGREGAÇÃO JK*\n*ORIENTAÇÃO OFICIAL — CHAMADAS E RELATÓRIOS*\n\nA paz do Senhor! Gostaria de contar com seu apoio, como '+recipient.toLowerCase()+' do departamento '+selected.name+'. Na conferência do culto de '+br(date)+' ('+type+'), '+(selected.done?'a chamada está registrada.':'não localizamos a chamada no painel.')+(selected.missing.length?' Também precisamos conferir as datas '+selected.missing.map(br).join(', ')+'.':'')+' Por favor, verifique se as chamadas foram feitas, se ficaram pendentes no aparelho ou se houve dificuldade de sincronização. Solicitamos que as chamadas oficiais de quinta-feira e domingo sejam registradas e que o relatório de acompanhamento seja encaminhado à equipe autorizada de cuidado. Estamos à disposição para ajudar. Deus abençoe!':'';
 const text=edited??message;
 const signature='\n\n*'+session.name+'*\n'+session.role+'\nMultiplica Plus | IEAD-JOTA\n[DEMONSTRAÇÃO]';
 const copy=async()=>{try{await navigator.clipboard.writeText(text+signature);setFeedback('Mensagem copiada. Nenhum envio realizado.');}catch{setFeedback('Selecione e copie o texto manualmente.');}};
 return <section className="glass-card" style={{padding:20}}>
  <h1>Controle de chamadas por culto</h1><p>Quinta-feira e domingo são os únicos cultos obrigatórios. Outros cultos contam como atividades extras. • Demonstração</p>
  <section style={{...card,border:'1px solid #94a3b8',margin:'12px 0'}}>
    <h2>Central de pendências oficiais</h2><label>Mês de referência <input type="month" value={pendingMonth} onChange={e=>{if(e.target.value)setPendingMonth(e.target.value);}}/></label>
    <p><strong>{pendingServices.reduce((n,x)=>n+x.report.pending,0)}</strong> registros departamentais pendentes em {pendingServices.length} cultos oficiais encerrados.</p>
    {pendingServices.map(x=><article key={x.day} style={{padding:'10px 0',borderTop:'1px solid #94a3b8'}}><strong>{br(x.day)} · {x.type} · {x.report.pending} pendência(s)</strong><div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:8}}>{x.report.rows.filter(r=>!r.done).map(r=><button key={r.id} type="button" className="btn btn-secondary btn-small" onClick={()=>{setDate(x.day);setType(x.type);setFilter('pending');select(r.id);}}>{r.name}</button>)}</div></article>)}
    {!pendingServices.length&&<p>Sem pendências nos cultos oficiais encerrados deste mês.</p>}
    <small>Cultos do dia e futuros não geram atraso antecipado. O relatório registra a ausência da chamada, independentemente do motivo informado.</small>
  </section>
  <div style={{...grid,margin:'16px 0'}}>
   <label>Data do culto <input type="date" value={date} onChange={e=>{if(e.target.value){setDate(e.target.value);setType(officialType(e.target.value)||'Manual');select('');}}}/></label>
   <label>Tipo de culto <select value={type} onChange={e=>{setType(e.target.value as AttendanceRecord['type']);select('');}}>{types.map(t=><option key={t}>{t}</option>)}</select></label>
   <label>Exibir <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos</option><option value="done">Registradas</option><option value="pending">Sem registro</option></select></label>
  </div>
  <div style={grid}>{[[overdue?'PENDÊNCIAS OFICIAIS':official?'AGUARDANDO REGISTRO':'SEM REGISTRO (FACULTATIVO)',unregistered,overdue?'#dc2626':'#64748b','pending'],['COM CHAMADA',done,'#16a34a','done'],['TOTAL DE DEPARTAMENTOS',rows.length,'#2563eb','all']].map(([label,n,color,value])=><button key={label} type="button" aria-pressed={filter===value} onClick={()=>{setFilter(String(value));select('');}} className="glass-card" style={{...card,textAlign:'left',color:'inherit',border:'2px solid '+color,cursor:'pointer'}}><small style={{fontWeight:700}}>{label}</small><div style={{fontSize:'clamp(2rem,5vw,3.25rem)',fontWeight:800,lineHeight:1.1}}>{n}</div><small>departamentos · toque para filtrar</small></button>)}</div>
  <p><strong>{pct}%</strong> dos departamentos têm chamada registrada em {br(date)} ({type}). {overdue?'Culto oficial encerrado.':official?'Culto oficial do dia ou futuro: sem cobrança antecipada.':'Atividade facultativa: não gera pendências.'}</p>
  {overdue&&done===0&&<p role="status"><strong>Nenhuma chamada encontrada para o culto escolhido.</strong> Confirme se houve culto ou falha geral antes de entrar em contato.</p>}
  {pending>0&&<section style={{...card,border:'2px solid #dc2626',margin:'12px 0'}}><h2>{pending} {pending===1?'departamento sem chamada':'departamentos sem chamada'}</h2><div style={{display:'grid',gap:8}}>{rows.filter(r=>!r.done).map(r=><button key={r.id} type="button" className="btn btn-secondary" style={{textAlign:'left',justifyContent:'space-between',whiteSpace:'normal'}} onClick={()=>{setFilter('pending');select(r.id);}}>● {r.name} — acompanhar →</button>)}</div></section>}
  <progress max={100} value={pct} aria-label="Cobertura de chamadas" style={{width:'100%',margin:'16px 0'}}/>
  <h2>Avaliação dos departamentos</h2><p><small>Últimos {history.length} cultos oficiais encerrados (quinta e domingo), inclusive datas sem nenhuma chamada.</small></p>
  <div style={{display:'grid',gap:12}}>{visible.map(r=><article key={r.id} className="glass-card" style={{...card,borderLeft:'4px solid '+(r.done?'#16a34a':overdue?'#dc2626':'#64748b')}}>
   <div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><strong>{r.name}</strong><strong>{r.done?'✓ Registrada':overdue?'● Pendência oficial':'Sem registro · sem cobrança'}</strong></div>
   <p>{r.done?'Última atualização: '+r.who+' · '+r.time:'Nenhuma chamada encontrada para esse culto.'}</p>
   <p><strong>{r.rate===null?'Sem base para avaliação':r.missing.length===0?'Regular':r.missing.length>=2?'Atenção prioritária':'Acompanhar'}</strong> · {r.rate===null?'—':r.rate+'%'} · {r.missing.length} datas sem registro</p>
   <p><small>Última chamada: {r.prior?br(r.prior):'Não localizada'}{r.missing.length?' · Conferir: '+r.missing.map(br).join(', '):''}</small></p>
   {(overdue&&!r.done)&&<button className="btn btn-secondary btn-small" type="button" onClick={()=>select(r.id)}>Acompanhar departamento</button>}
   {overdue&&!r.done&&selected?.id===r.id&&<div style={{...card,border:'1px solid #b7c2d0',marginTop:12}}>
    <h3>Contatos e orientação pastoral</h3><p><small>Responsáveis oficiais ainda não vinculados na demonstração.</small></p>
    {['Líder principal','1º secretário','2º secretário'].map(role=><div key={role} style={{padding:'10px 0',borderBottom:'1px solid #d1d5db',display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><div><strong>{role}</strong><br/><small>Nome e telefone: a conferir</small></div><button type="button" className="btn btn-secondary btn-small" aria-pressed={recipient===role} onClick={()=>{setRecipient(role);setEdited(null);setFeedback('');}}>Preparar mensagem</button></div>)}
    <p>Mensagem para: <strong>{recipient}</strong></p><textarea aria-label="Mensagem de orientação" rows={6} style={{width:'100%',boxSizing:'border-box'}} value={text} onChange={e=>{setEdited(e.target.value);setFeedback('');}}/>
    <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:8}}><button type="button" className="btn btn-primary btn-small" disabled={!text.trim()} onClick={copy}>Copiar mensagem</button><button type="button" className="btn btn-secondary btn-small" onClick={()=>select('')}>Fechar detalhes</button></div>{feedback&&<p role="status">{feedback}</p>}
    <h3>Registrar acompanhamento</h3>
    <div style={grid}><label>Motivo <select value={reason} onChange={e=>setReason(e.target.value)}>{['A verificar','Falha de sincronização','Chamada não realizada','Culto não realizado','Outro'].map(x=><option key={x}>{x}</option>)}</select></label><label>Situação <select value={followStatus} onChange={e=>setFollowStatus(e.target.value as DemoFollowup['status'])}>{['Em acompanhamento','Aguardando retorno','Resolvido'].map(x=><option key={x}>{x}</option>)}</select></label></div>
    <label>Observação <textarea rows={3} value={note} onChange={e=>setNote(e.target.value)} style={{width:'100%',boxSizing:'border-box'}} placeholder="Informe o retorno ou a orientação dada"/></label>
    <button type="button" className="btn btn-primary btn-small" disabled={!note.trim()} onClick={saveFollowup}>Registrar acompanhamento</button>
    <h4>Histórico deste culto</h4>{currentFollowups.map(f=><div key={f.id} style={{padding:8,borderBottom:'1px solid #cbd5e1'}}><strong>{f.status}</strong> · {f.reason}<p>{f.note}</p><small>{f.author} · {f.recipient} · {new Date(f.at).toLocaleString('pt-BR')}</small></div>)}{!currentFollowups.length&&<p>Nenhum acompanhamento registrado.</p>}
    <small>Sem envio automático. Histórico em memória, apenas para teste. Registrar resolução não cria chamada.</small>
   </div>}
  </article>)}{!visible.length&&<p>Nenhum departamento nesta seleção.</p>}</div>
  <h2>Histórico geral de acompanhamento</h2><p><small>Registros feitos pelo pastor e secretário durante esta sessão demonstrativa. Não alteram a situação real da chamada.</small></p>
  {followups.length?followups.map(f=><article className="glass-card" style={card} key={f.id}><strong>{db.departments.find(d=>d.id===f.departmentId)?.name||'Departamento'} · {br(f.date)} · {f.type}</strong><p>{f.status} · {f.reason} · {f.note}</p><small>{f.author} · {f.recipient} · {new Date(f.at).toLocaleString('pt-BR')}</small></article>):<p>Nenhum acompanhamento registrado.</p>}
  <p><small>Sem registro pode indicar falha de sincronização ou culto não realizado, não necessariamente falta de atuação. O autor exibido é o último responsável registrado.</small></p>
 </section>;
}
