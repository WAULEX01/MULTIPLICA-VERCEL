import { useEffect, useState } from 'react';
import type { AppDatabase, UserSession, AttendanceRecord } from '../services/db';
import { canReviewCalls, latestService, today, officialType } from './DepartmentFollowup';

const types:AttendanceRecord['type'][]=['Domingo','EBD','Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Manual'];
const br=(date:string)=>date.split('-').reverse().join('/');
export function buildCareReport(db:AppDatabase,department:string,date:string,type:AttendanceRecord['type']){
 const calls=!department||!date||date>today()?[]:db.attendances.filter(a=>!a.deleted&&a.department===department&&a.date===date&&a.type===type);
 const sets=calls.map(a=>JSON.stringify([...new Set(a.presentIds||[])].sort()));
 const conflicting=calls.some(a=>!Array.isArray(a.presentIds))||new Set(sets).size>1;
 const present=new Set(calls[0]?.presentIds||[]);
 const people=db.people.filter(p=>!p.deleted&&p.status==='Ativo'&&p.startDate<=date&&(p.department===department||p.departments?.some(d=>d.department===department)));
 const absent=[...new Map(people.filter(p=>!present.has(p.id)).map(p=>[p.id,p])).values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 return {ready:calls.length>0&&!conflicting,conflicting,absent:calls.length&&!conflicting?absent:[]};
}
export function CareReport({db,session,departmentSecretary=false}:{db:AppDatabase;session:UserSession;departmentSecretary?:boolean}){
 const global=canReviewCalls(session);
 const allowed=global||session.role==='Líder'||departmentSecretary;
 const [department,setDepartment]=useState(session.department||db.departments.find(d=>!d.deleted)?.name||'');
 const [date,setDate]=useState(()=>latestService(db).date);
 const [type,setType]=useState<AttendanceRecord['type']>(()=>latestService(db).type);
 const [consent,setConsent]=useState(false);
 const [feedback,setFeedback]=useState('');
 const [edited,setEdited]=useState<string|null>(null);
 useEffect(()=>{setEdited(null);setConsent(false);setFeedback('');},[db.attendances,db.people,session.department]);
 if(!allowed||(!global&&!session.department))return null;
 const dept=global?department:session.department||'';
 const report=buildCareReport(db,dept,date,type);
 const role=departmentSecretary?'Secretário(a) do departamento':session.role;
 const reset=()=>{setConsent(false);setEdited(null);setFeedback('');};
 const header='*IEAD-JOTA | CONGREGAÇÃO JK*\n*MULTIPLICA PLUS — RELATÓRIO DE ACOMPANHAMENTO*\n\nA paz do Senhor, equipe!\n\nDepartamento: *'+dept+'*\nCulto: '+type+' — '+br(date)+'\n\nConforme nossa rotina de cuidado, solicitamos o apoio da equipe para entrar em contato, com carinho e respeito, com os irmãos abaixo que não constam como presentes na chamada. Confirmem a situação antes de iniciar o acompanhamento.\n\n';
 const rows=report.absent.map((p,i)=>(i+1)+'. *'+p.name+'*\n   Telefone: '+(p.phone||'Não cadastrado')).join('\n\n');
 const signature='\n\nDeus abençoe a todos!\n*'+session.name+'*\n'+role+'\nMultiplica Plus | IEAD-JOTA';
 const message=header+(rows||'Nenhum faltoso identificado na chamada selecionada.')+'\n\nPedimos que cada responsável informe o retorno do contato à liderança, evitando mensagens duplicadas. Compartilhem este relatório somente com a equipe autorizada de cuidado.';
 const text=edited??message;
 const copy=async()=>{if(!consent||!report.ready||!dept)return;try{await navigator.clipboard.writeText(text+signature);setFeedback('Relatório copiado. Abra o grupo autorizado e cole manualmente.');}catch{setFeedback('Copie o texto manualmente.');}};
 return <section className="glass-card" style={{padding:20,maxWidth:780}}><h1>Relatório para equipe de cuidado</h1><p>Mensagem oficial de acompanhamento dos faltosos</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:12}}>
 {global?<label>Departamento <select value={dept} onChange={e=>{setDepartment(e.target.value);reset();}}>{db.departments.filter(d=>!d.deleted).map(d=><option key={d.id}>{d.name}</option>)}</select></label>:<p><strong>{dept}</strong></p>}
 <label>Data <input type="date" max={today()} value={date} onChange={e=>{if(e.target.value){setDate(e.target.value);setType(officialType(e.target.value)||'Manual');reset();}}}/></label>
 <label>Culto <select value={type} onChange={e=>{setType(e.target.value as AttendanceRecord['type']);reset();}}>{types.map(t=><option key={t}>{t}</option>)}</select></label>
 </div>
 <p>Responsável pelo relatório: <strong>{session.name}</strong> · {role}</p>
 {!report.ready?<p role="status"><strong>{report.conflicting?'Chamadas divergentes. Confira antes de emitir.':'Sem chamada registrada. Não é possível identificar faltosos.'}</strong></p>:<>
 <p><strong>{report.absent.length} irmãos a conferir</strong> · Lista de membros ativos cadastrados até a data do culto, sujeita à revisão.</p>
 <div style={{border:'1px solid #94a3b8',borderRadius:12,padding:14,margin:'12px 0'}}><label>Mensagem editável para WhatsApp<textarea aria-label="Relatório de faltosos" rows={16} style={{width:'100%',boxSizing:'border-box',marginTop:10}} value={text} onChange={e=>{setEdited(e.target.value);setConsent(false);setFeedback('');}}/></label><div style={{whiteSpace:'pre-line',borderTop:'1px solid #94a3b8',paddingTop:10}}><small>Assinatura automática do perfil:</small>{signature.replaceAll('*','')}</div></div>
 <p><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Conferi os dados e vou compartilhar apenas com o grupo autorizado.</label></p>
 <button type="button" className="btn btn-primary" disabled={!consent||!text.trim()} onClick={copy}>Copiar relatório para WhatsApp</button>
 {feedback&&<p role="status">{feedback}</p>}</>}
 <p><small>Sem envio automático. A lista de faltosos é separada da auditoria dos departamentos.</small></p>
 </section>;
}
