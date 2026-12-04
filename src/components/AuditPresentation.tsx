import {useMemo,useState} from 'react';
import {Activity,CalendarDays,ChevronDown,ChevronUp,Search,ShieldCheck,Users,ClipboardList} from 'lucide-react';
import type {ActivityLog} from '../services/db';
import {AUDIT_CATEGORIES,auditCategory,auditHour,filterAuditLogs,groupAuditLogs,makeAuditExamples,type AuditCategory,type AuditPeriod} from '../utils/auditPresentation';

interface AuditPresentationProps{
 logs:readonly ActivityLog[];
 reportedTotal?:number;
 demoMode:boolean;
 loading:boolean;
 loadError:string;
 onLoadMore:()=>void;
}
const PERIODS:{value:AuditPeriod;label:string}[]=[{value:'3',label:'3 dias'},{value:'7',label:'7 dias'},{value:'30',label:'30 dias'},{value:'all',label:'Todos'}];

export function AuditPresentation({logs,reportedTotal,demoMode,loading,loadError,onLoadMore}:AuditPresentationProps){
 const [expanded,setExpanded]=useState(false);
 const [period,setPeriod]=useState<AuditPeriod>('3');
 const [category,setCategory]=useState<AuditCategory|'all'>('all');
 const [query,setQuery]=useState('');
 const [limit,setLimit]=useState(10);
 const [examples,setExamples]=useState(false);
 const samples=useMemo(()=>makeAuditExamples(),[]);
 const source=examples&&demoMode?samples:logs;
 const all=useMemo(()=>filterAuditLogs(source,{period:'all'}),[source]);
 const scoped=useMemo(()=>filterAuditLogs(all,{period}),[all,period]);
 const filtered=useMemo(()=>filterAuditLogs(scoped,{period:'all',category,query}),[scoped,category,query]);
 const groups=useMemo(()=>groupAuditLogs(filtered.slice(0,limit)),[filtered,limit]);
 const authors=new Set(scoped.map(log=>log.recordedBy).filter(Boolean)).size;
 const deletions=scoped.filter(log=>auditCategory(log.action)==='exclusao').length;
 const remoteMore=!demoMode&&!examples&&typeof reportedTotal==='number'&&reportedTotal>all.length;
 const changePeriod=(value:AuditPeriod)=>{setPeriod(value);setLimit(10);};
 return <section className="glass-card mp85-audit" aria-labelledby="mp85-audit-title">
  <header className="mp85-audit-header"><span className="mp85-audit-icon"><Activity size={23} aria-hidden="true"/></span><div><span className="mp85-audit-kicker">GESTÃO E TRANSPARÊNCIA</span><h3 id="mp85-audit-title">Auditoria de atividades</h3><p>Histórico de ações da liderança e administração</p></div><span className="mp85-audit-access"><ShieldCheck size={15} aria-hidden="true"/> Acesso restrito</span></header>
  {demoMode&&<div className="mp85-audit-demo"><span>{examples?'Exemplos fictícios separados dos registros.':'Ambiente de demonstração · sem consulta ao servidor oficial.'}</span><button type="button" onClick={()=>{setExamples(v=>!v);setLimit(10);setPeriod('3');setQuery('');setCategory('all');if(!examples)setExpanded(true);}}>{examples?'Voltar aos registros':'Ver exemplos fictícios'}</button></div>}
  <div className="mp85-audit-metrics">
   <div><ClipboardList size={17} aria-hidden="true"/><strong>{all.length}</strong><span>Registros carregados</span></div>
   <div><CalendarDays size={17} aria-hidden="true"/><strong>{scoped.length}</strong><span>No período</span></div>
   <div><Users size={17} aria-hidden="true"/><strong>{authors}</strong><span>Responsáveis</span></div>
   <div><Activity size={17} aria-hidden="true"/><strong>{deletions}</strong><span>Exclusões no período</span></div>
  </div>
  {!examples&&typeof reportedTotal==='number'&&!demoMode&&<p className="mp85-audit-note">Total informado pelo servidor: {reportedTotal}. Indicadores calculados apenas sobre registros carregados.</p>}
  <button className="mp85-audit-toggle" type="button" aria-expanded={expanded} aria-controls="mp85-audit-details" onClick={()=>setExpanded(v=>!v)}><span>{expanded?'Recolher histórico':'Abrir histórico e filtros'}</span>{expanded?<ChevronUp size={18}/>:<ChevronDown size={18}/>}</button>
  {!expanded&&scoped.length===0&&<p className="mp85-audit-note">Nenhum registro carregado nos últimos {period==='all'?'períodos':period+' dias'}.</p>}
  <div id="mp85-audit-details" hidden={!expanded}>
   {expanded&&<>
    <div className="mp85-audit-filters">
     <div><span>Período</span><div className="mp85-audit-period">{PERIODS.map(p=><button type="button" key={p.value} aria-pressed={period===p.value} onClick={()=>changePeriod(p.value)}>{p.label}</button>)}</div></div>
     <label>Buscar por nome ou ação<div className="mp85-audit-search"><Search size={17} aria-hidden="true"/><input value={query} onChange={e=>{setQuery(e.target.value);setLimit(10);}} placeholder="Ex.: chamada, cadastro, João"/></div></label>
     <label>Tipo de ação<select value={category} onChange={e=>{setCategory(e.target.value as AuditCategory|'all');setLimit(10);}}><option value="all">Todas as ações</option>{Object.entries(AUDIT_CATEGORIES).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
    </div>
    <div className="mp85-audit-result"><strong>{filtered.length} {filtered.length===1?'registro encontrado':'registros encontrados'}</strong><span>Horário de Rondônia</span></div>
    {filtered.length===0?<div className="mp85-audit-empty"><Activity size={25} aria-hidden="true"/><div><strong>Nenhum registro encontrado</strong><p>{all.length?'Altere o período ou os filtros para consultar outras ações.':'Ainda não há registros carregados para consultar.'}</p></div></div>:<div className="mp85-audit-timeline">{groups.map(group=><section key={group.day} className="mp85-audit-day"><header><CalendarDays size={15} aria-hidden="true"/><strong>{group.day}</strong></header>{group.items.map(log=><article key={log.id} className="mp85-audit-event" data-category={auditCategory(log.action)}><div className="mp85-audit-event-top"><span className="mp85-audit-category">{AUDIT_CATEGORIES[auditCategory(log.action)]}</span><time dateTime={log.timestamp}>{auditHour(log.timestamp)}</time></div><strong className="mp85-audit-action">{log.action||'Ação não informada'}</strong><p className="mp85-audit-author">{log.recordedByName||'Usuário não identificado'}{log.recordedByRole?' · '+log.recordedByRole:''}</p>{log.details&&log.details!==log.action&&<details><summary>Ver detalhes</summary><p>{log.details}</p></details>}</article>)}</section>)}</div>}
    {limit<filtered.length&&<button type="button" className="mp85-audit-toggle" onClick={()=>setLimit(n=>n+10)}>Mostrar mais <span>{Math.min(limit,filtered.length)} de {filtered.length}</span></button>}
    {remoteMore&&<button type="button" className="mp85-audit-toggle" disabled={loading} onClick={onLoadMore}>{loading?'Carregando…':'Carregar mais registros do servidor'}</button>}
    {loadError&&<p role="alert" className="mp85-audit-note">{loadError}</p>}
    <p className="mp85-audit-note">Consulta somente leitura. Os registros originais não são alterados.</p>
   </>}
  </div>
 </section>;
}
