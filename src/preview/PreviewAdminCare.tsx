import { useMemo, useState } from 'react';
import { executiveWeek, inspectDemoIntegrity } from './PreviewExecutiveMetrics';
import { PreviewSyncLab } from './PreviewSyncLab';
import { DemoResponsibilityEditor, type DemoResponsibilities } from './PreviewResponsibilities';
import type { AppDatabase, UserSession } from '../services/db';
import { getCachedRadarAttendanceIndex } from '../utils/radarAttendanceIndex';
import { canReviewCalls, monthlyDepartmentRanking, latestDemoService, departmentCallSummary } from './PreviewDepartmentFollowup';

const localDay=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Porto_Velho',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k)?.value).join('-');};
const grid={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:12};
const panel={padding:16,marginBottom:12};
const br=(date:string)=>date.split('-').reverse().join('/');
export const canMonitorSync=(s:UserSession)=>s.role==='Pastor'||s.role==='Pastor Admin';
const inDepartment=(p:AppDatabase['people'][number],dept:string)=>p.department===dept||!!p.departments?.some(d=>d.department===dept);
export function departmentGrowth(db:AppDatabase,month:string,asOf=localDay()){
 const previous=new Date(month+'-01T12:00:00Z');previous.setUTCMonth(previous.getUTCMonth()-1);
 const prev=previous.toISOString().slice(0,7);
 const active=db.people.filter(p=>!p.deleted&&p.status==='Ativo');
 const counts=(m:string)=>db.people.filter(p=>!p.deleted&&(p.createdAt||p.startDate||'').slice(0,7)===m&&(p.createdAt||p.startDate||'').slice(0,10)<=asOf);
 const current=counts(month),before=counts(prev);
 const rank=monthlyDepartmentRanking(db,month,asOf);
 const priorRank=monthlyDepartmentRanking(db,prev,asOf);
 return rank.map(r=>{const p=priorRank.find(x=>x.id===r.id);return {...r,active:active.filter(x=>x.department===r.name).length,newRecords:current.filter(x=>x.department===r.name).length,previousRecords:before.filter(x=>x.department===r.name).length,previousRate:p?.rate??null,previousExtras:p?.extras??0};});
}
export function DemoAdminCenter({db,session,onNavigate,responsibilities,onResponsibilities}:{db:AppDatabase;session:UserSession;onNavigate:(view:string)=>void;responsibilities:DemoResponsibilities;onResponsibilities:(next:DemoResponsibilities)=>void}){
 const [month,setMonth]=useState(()=>latestDemoService(db).date.slice(0,7));
 const [tab,setTab]=useState<'overview'|'growth'|'executive'|'integrity'|'responsibilities'|'sync'>('overview');
 const [reportMode,setReportMode]=useState<'month'|'week'>('week');
 const [weekDate,setWeekDate]=useState(()=>latestDemoService(db).date);
 const [openIssue,setOpenIssue]=useState('');
 const [feedback,setFeedback]=useState('');
 const authorized=canReviewCalls(session);
 const asOf=localDay();
 const rows=useMemo(()=>authorized?departmentGrowth(db,month,asOf):[],[db,month,asOf,authorized]);
 const week=useMemo(()=>executiveWeek(db,weekDate,asOf),[db,weekDate,asOf]);
 const integrity=useMemo(()=>authorized&&tab==='integrity'?inspectDemoIntegrity(db):[],[db,authorized,tab]);
 if(!authorized)return null;
 const official=rows.reduce((n,r)=>n+r.expected,0),done=rows.reduce((n,r)=>n+r.completed,0);
 const extras=rows.reduce((n,r)=>n+r.extras,0);
 const {date,type}=latestDemoService(db,asOf),last=departmentCallSummary(db,date,type,asOf);
 const monthlyText=['*IEAD-JOTA | CONGREGAÇÃO JK*','*MULTIPLICA PLUS — RELATÓRIO EXECUTIVO*','Referência: '+month.split('-').reverse().join('/'),'Chamadas oficiais registradas: '+done+'/'+official,'Pendências oficiais: '+(official-done),'Atividades extras: '+extras,'','*Departamentos*',...rows.map(r=>r.name+': '+r.completed+'/'+r.expected+' oficiais; '+r.extras+' extras; '+r.newRecords+' novos cadastros; '+r.active+' ativos atualmente.'),'','Último culto oficial encerrado: '+br(date)+' ('+type+')','Sem registro: '+(last.rows.filter(r=>!r.done).map(r=>r.name).join(', ')||'Nenhum'),'','Acompanhamentos feitos fora do aplicativo não são mensuráveis. Cadastros novos não representam crescimento líquido.','Responsável: '+session.name+' — '+session.role,'[DEMONSTRAÇÃO — DADOS FICTÍCIOS]'].join('\n');
 const weeklyText=['*IEAD-JOTA | CONGREGAÇÃO JK*','*MULTIPLICA PLUS — RELATÓRIO EXECUTIVO SEMANAL*','Semana: '+br(week.start)+' a '+br(week.end),'Chamadas oficiais: '+week.completed+'/'+week.expected,'Pendências oficiais: '+(week.expected-week.completed),'Atividades extras: '+week.extras,'Novos cadastros: '+week.newRecords,'','*Departamentos*',...week.rows.map(r=>r.name+': '+r.completed+'/'+r.expected+' oficiais; '+r.extras+' extras; '+r.newRecords+' novos cadastros.'+(r.missing.length?' Sem registro: '+r.missing.map(br).join(', '):'')),'','Somente cultos oficiais encerrados; atividades extras não geram cobrança.','Responsável: '+session.name+' — '+session.role,'[DEMONSTRAÇÃO — DADOS FICTÍCIOS]'].join('\n');
 const text=reportMode==='week'?weeklyText:monthlyText;
 const copy=async()=>{try{await navigator.clipboard.writeText(text);setFeedback('Relatório copiado. Nenhum envio realizado.');}catch{setFeedback('Selecione e copie o texto manualmente.');}};
 const tabs:{id:typeof tab;label:string}[]=[{id:'overview',label:'Visão geral'},{id:'growth',label:'Evolução'},{id:'executive',label:'Relatório executivo'},{id:'integrity',label:'Integridade'},{id:'responsibilities',label:'Responsáveis'}];
 if(canMonitorSync(session))tabs.push({id:'sync',label:'Sincronização'});
 return <section className="mp85-admin"><div className="glass-card mp85-admin-head" style={panel}><span className="mp85-eyebrow">GESTÃO MINISTERIAL</span><h1>Administração pastoral</h1><p>Gestão e acompanhamento · ambiente de teste</p><div className="mp85-admin-tabs">{tabs.map(t=><button type="button" className={'btn '+(tab===t.id?'btn-primary':'btn-secondary')} key={t.id} aria-pressed={tab===t.id} onClick={()=>{setTab(t.id);setFeedback('');}}>{t.label}</button>)}</div></div>
 {(tab==='overview'||tab==='growth'||(tab==='executive'&&reportMode==='month'))&&<div className="glass-card" style={panel}><label>Período <input type="month" value={month} onChange={e=>{if(e.target.value){setMonth(e.target.value);setFeedback('');}}}/></label><p><small>Mês em andamento: apenas cultos oficiais encerrados. Comparação com mês anterior completo.</small></p></div>}
 {tab==='overview'&&<><div style={grid}>{[['Chamadas oficiais',done+'/'+official],['Pendências oficiais',official-done],['Atividades extras',extras],['Novos cadastros',rows.reduce((n,r)=>n+r.newRecords,0)]].map(([label,value])=><div className="glass-card" style={panel} key={label}><small>{label}</small><h2>{value}</h2></div>)}</div><div className="glass-card" style={panel}><h2>Atalhos de gestão</h2><div style={grid}>{[['controle-chamadas','Central de pendências'],['ranking-departamentos','Ranking de atividades'],['central-cuidados','Central de cuidados'],['radar','Radar pastoral']].map(([id,label])=><button type="button" className="btn btn-secondary" key={id} onClick={()=>onNavigate(id)}>{label}</button>)}</div></div></>}
 {tab==='growth'&&<div className="glass-card" style={panel}><h2>Evolução por departamento</h2><div className="mp85-admin-chart"><span className="mp85-eyebrow">REGULARIDADE OFICIAL</span><p><small>Roxo: mês selecionado · cinza: mês anterior completo</small></p>{rows.map(r=><div className="mp85-admin-chart-row" key={r.id}><strong>{r.name}</strong><div className="mp85-admin-bar"><span style={{width:(r.rate??0)+'%'}}/><b>{r.rate===null?'—':r.rate+'%'}</b></div><div className="mp85-admin-bar previous"><span style={{width:(r.previousRate??0)+'%'}}/><b>{r.previousRate===null?'—':r.previousRate+'%'}</b></div></div>)}</div><p>Atuação registrada e movimentação cadastral. Não mede contatos feitos por WhatsApp fora do aplicativo.</p>{rows.map(r=><article key={r.id} style={{padding:'14px 0',borderTop:'1px solid #94a3b8'}}><strong>{r.name}</strong><div style={grid}><div><small>Ativos atualmente</small><h3>{r.active}</h3></div><div><small>Novos cadastros</small><h3>{r.newRecords}</h3><small>Anterior: {r.previousRecords}</small></div><div><small>Regularidade oficial</small><h3>{r.rate===null?'—':r.rate+'%'}</h3><small>Anterior: {r.previousRate===null?'—':r.previousRate+'%'}</small></div><div><small>Chamadas extras</small><h3>{r.extras}</h3><small>Anterior: {r.previousExtras}</small></div></div><progress max={100} value={r.rate??0} aria-label={'Regularidade '+r.name} style={{width:'100%'}}/></article>)}<small>Cadastros novos são entradas registradas, não crescimento líquido. Para medir crescimento líquido real, é necessário histórico de movimentações e mudanças de departamento.</small></div>}
 {tab==='executive'&&<div className="glass-card" style={panel}><h2>Relatório executivo</h2><div className="mp85-admin-tabs"><button type="button" className={'btn '+(reportMode==='week'?'btn-primary':'btn-secondary')} onClick={()=>{setReportMode('week');setFeedback('');}}>Semanal</button><button type="button" className={'btn '+(reportMode==='month'?'btn-primary':'btn-secondary')} onClick={()=>{setReportMode('month');setFeedback('');}}>Mensal</button></div>{reportMode==='week'&&<div className="mp85-admin-week"><label>Data de referência <input type="date" max={localDay()} value={weekDate} onChange={e=>{if(e.target.value&&e.target.value<=localDay()){setWeekDate(e.target.value);setFeedback('');}}}/></label><p>Segunda a domingo · {br(week.start)} a {br(week.end)}</p><small>Somente cultos oficiais já encerrados.</small></div>}<textarea aria-label="Relatório executivo" readOnly rows={18} value={text} style={{width:'100%',boxSizing:'border-box'}}/><button type="button" className="btn btn-primary" onClick={copy}>Copiar relatório</button>{feedback&&<p role="status">{feedback}</p>}</div>}
 {tab==='integrity'&&<div className="glass-card" style={panel}><h2>Integridade dos cadastros e chamadas</h2><p>Diagnóstico de leitura dos exemplos disponíveis. Nenhuma correção ou exclusão automática.</p><div className="mp85-integrity-list">{integrity.map(issue=><article key={issue.id}><button type="button" aria-expanded={openIssue===issue.id} onClick={()=>setOpenIssue(openIssue===issue.id?'':issue.id)}><span><strong>{issue.title}</strong><small>{issue.description}</small></span><b>{issue.items.length}</b></button>{openIssue===issue.id&&<div className="mp85-integrity-detail">{issue.items.length?issue.items.map((item,i)=><p key={i}>{item}</p>):<p>Nenhuma ocorrência nos exemplos.</p>}</div>}</article>)}</div><small>Não constitui auditoria do banco oficial.</small></div>}
 {tab==='responsibilities'&&<DemoResponsibilityEditor db={db} session={session} assignments={responsibilities} onChange={onResponsibilities}/>}
 {tab==='sync'&&canMonitorSync(session)&&<PreviewSyncLab session={session}/>}
 </section>;
}
export function DemoCareCenter({db,session,departmentSecretary=false,onReport,onRadar}:{db:AppDatabase;session:UserSession;departmentSecretary?:boolean;onReport:()=>void;onRadar:()=>void}){
 if(!canReviewCalls(session)&&session.role!=='Líder'&&!departmentSecretary)return null;
 const {date,type}=latestDemoService(db);
 const report=departmentCallSummary(db,date,type);
 const rows=report.rows.filter(r=>canReviewCalls(session)||r.name===session.department);
 return <section className="glass-card" style={panel}><h1>Central de cuidados</h1><p>Prepare o trabalho da equipe que atua pelo WhatsApp. Não exige que os multiplicadores entrem no aplicativo.</p><h2>Último culto oficial · {br(date)}</h2>{rows.map(r=><div key={r.id} style={{padding:'10px 0',borderBottom:'1px solid #94a3b8'}}><strong>{r.name}</strong><p>{r.done?'Chamada registrada — relatório disponível para conferência':'Sem chamada — conferir registro antes de identificar faltosos'}</p></div>)}<div style={{...grid,marginTop:16}}><button type="button" className="btn btn-primary" onClick={onReport}>Preparar relatório para WhatsApp</button><button type="button" className="btn btn-secondary" onClick={onRadar}>Ver alertas do Radar</button></div><p><small>Não há cobrança individual de retorno, monitoramento do WhatsApp ou indicador de cobertura pastoral. Apenas preparação de listas e mensagens.</small></p></section>;
}
export function DemoSimpleRadar({db,session,departmentSecretary=false,onReport,onAdvanced}:{db:AppDatabase;session:UserSession;departmentSecretary?:boolean;onReport:()=>void;onAdvanced:()=>void}){
 const global=canReviewCalls(session);
 const [department,setDepartment]=useState(session.department||'');
 const [severity,setSeverity]=useState('all');
 const [search,setSearch]=useState('');
 const [limit,setLimit]=useState(24);
 const [selected,setSelected]=useState('');
 const [feedback,setFeedback]=useState('');
 const asOf=localDay();
 const index=useMemo(()=>getCachedRadarAttendanceIndex(db.attendances.filter(a=>!a.deleted&&a.date<=asOf),asOf),[db.attendances,asOf]);
 const dept=global?department:session.department||'';
 const all=useMemo(()=>db.people.filter(p=>!p.deleted&&p.status==='Ativo'&&(!dept||inDepartment(p,dept))).map(p=>({p,n:index.calculateAbsences(p.id,dept||p.department,p.startDate||asOf),last:index.lastPresence(p.id,dept||p.department)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n||a.p.name.localeCompare(b.p.name,'pt-BR')),[db.people,index,dept,asOf]);
 const visible=useMemo(()=>all.filter(x=>x.p.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))&&(severity==='all'||(severity==='3+'?x.n>=3:x.n===Number(severity)))),[all,search,severity]);
 const person=visible.find(x=>x.p.id===selected);
 const message=person?'A paz do Senhor, '+person.p.name.split(' ')[0]+'! Sentimos sua falta e gostaríamos de saber como você está. Conte conosco em oração e no que precisar. Deus abençoe! — '+session.name:'';
 const copy=async()=>{try{await navigator.clipboard.writeText(message);setFeedback('Mensagem copiada para uso manual. O envio não foi registrado.');}catch{setFeedback('Copie a mensagem manualmente.');}};
 if(!global&&session.role!=='Líder'&&!departmentSecretary)return null;
 return <section className="glass-card" style={panel}><h1>Radar de cuidado</h1><p>Veja primeiro quem precisa de atenção. Semanas sem chamada registrada não comprovam ausência.</p><div style={grid}>{[['all','Todos',all.length,'#64748b'],['1','1 semana',all.filter(x=>x.n===1).length,'#ca8a04'],['2','2 semanas',all.filter(x=>x.n===2).length,'#ea580c'],['3+','3+ semanas',all.filter(x=>x.n>=3).length,'#dc2626']].map(([id,label,n,color])=><button type="button" key={id} aria-pressed={severity===id} onClick={()=>{setSeverity(String(id));setLimit(24);setSelected('');}} className="glass-card" style={{padding:10,border:'2px solid '+color,textAlign:'left',color:'inherit'}}><small>{label}</small><h2>{n}</h2></button>)}</div>
 <div style={{...grid,margin:'12px 0'}}><label>Buscar pelo nome<input value={search} onChange={e=>{setSearch(e.target.value);setLimit(24);setSelected('');}} placeholder="Nome do membro"/></label>{global&&<label>Departamento<select value={dept} onChange={e=>{setDepartment(e.target.value);setLimit(24);setSelected('');}}><option value="">Todos</option>{db.departments.filter(d=>!d.deleted).map(d=><option key={d.id}>{d.name}</option>)}</select></label>}</div>
 <p><strong>{visible.length} pessoas a conferir</strong></p>{visible.slice(0,limit).map(({p,n,last})=><article key={p.id} style={{padding:12,marginBottom:8,border:'1px solid #94a3b8',borderLeft:'4px solid '+(n>=3?'#dc2626':n===2?'#ea580c':'#ca8a04'),borderRadius:10}}><div style={{display:'flex',gap:8,justifyContent:'space-between',flexWrap:'wrap'}}><strong>{p.name}</strong><strong>{n} semana(s)</strong></div><p><small>{dept||p.department} · Última presença registrada: {last}</small></p><p>{n>=3?'Sugestão: avaliar visita':n===2?'Sugestão: ligação':'Sugestão: mensagem de acolhimento'}</p><button type="button" className="btn btn-secondary btn-small" onClick={()=>{setSelected(selected===p.id?'':p.id);setFeedback('');}}> {selected===p.id?'Fechar':'Ver mensagem e contato'}</button>{person?.p.id===p.id&&<div style={{marginTop:8}}><p>Telefone: {p.phone||'Não cadastrado (teste)'}</p><textarea readOnly rows={4} value={message} aria-label="Mensagem de acolhimento" style={{width:'100%'}}/><button type="button" className="btn btn-primary btn-small" onClick={copy}>Copiar mensagem</button>{feedback&&<p role="status">{feedback}</p>}</div>}</article>)}
 {!visible.length&&<p>Nenhum alerta encontrado nos registros disponíveis. Isso não comprova presença de todos.</p>}{visible.length>limit&&<button type="button" className="btn btn-secondary" onClick={()=>setLimit(n=>n+24)}>Ver mais</button>}
 <div style={{...grid,marginTop:16}}><button type="button" className="btn btn-primary" onClick={onReport}>Gerar relatório para equipe</button>{!departmentSecretary&&<button type="button" className="btn btn-secondary" onClick={onAdvanced}>Abrir radar detalhado</button>}</div><p><small>Critérios existentes do Radar preservados: semanas com registro e presença em qualquer departamento. Dados fictícios.</small></p></section>;
}
