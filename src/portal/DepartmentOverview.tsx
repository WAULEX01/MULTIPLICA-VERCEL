import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppDatabase, Department, Person, UserSession } from '../services/db';
import { personInDepartment, isSameDepartment } from '../services/db';
import {
  ArrowRight, Building2, CalendarDays, CheckCircle2, ChevronRight, ClipboardCheck,
  Clock3, Filter, HeartHandshake, Pencil, Plus, Search, ShieldCheck, Users, X,
} from 'lucide-react';

export type PortalDepartment = {
  id:string; name:string; description:string; missionsEnabled:boolean;
  members:Person[]; peopleCount:number; leaders:Person[]; multipliers:Person[];
  lastDate:string|null; lastType:string|null; lastPresent:number;
  lastRate:number|null; hasRecent:boolean;
  history:Array<{id:string;date:string;type:string;count:number}>;
};

const norm=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
const dateOnly=(v:Date)=>[v.getFullYear(),String(v.getMonth()+1).padStart(2,'0'),String(v.getDate()).padStart(2,'0')].join('-');
const formatDate=(value:string|null)=>value?value.split('-').reverse().join('/'):'Nenhuma chamada';
const initials=(name:string)=>name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]?.toUpperCase()).join('');
const departmentRole=(p:Person,department:string)=>{
  const assignment=p.departments?.find(a=>isSameDepartment(a.department,department));
  return assignment?.role || p.role;
};

/** Read-only projection; never mutates the database or performs remote requests. */
export function getPortalDepartments(db:AppDatabase,session:UserSession,now:Date=new Date()):PortalDepartment[]{
  const restricted=session.role==='Líder'||session.role==='Multiplicador'||session.role==='Membro';
  const cutoff=new Date(now);
  cutoff.setHours(12,0,0,0);
  cutoff.setDate(cutoff.getDate()-7);
  const cutoffIso=dateOnly(cutoff);
  return (db.departments||[])
    .filter(d=>!d.deleted && (!restricted || (!!session.department && isSameDepartment(d.name,session.department))))
    .map(dept=>{
      const members=(db.people||[]).filter(p=>!p.deleted&&p.status==='Ativo'&&personInDepartment(p,dept.name));
      const ids=new Set(members.map(p=>p.id));
      const leaders=members.filter(p=>departmentRole(p,dept.name)==='Líder');
      const multipliers=members.filter(p=>departmentRole(p,dept.name)==='Multiplicador');
      const history=(db.attendances||[])
        .filter(a=>!a.deleted&&a.date<=dateOnly(now)&&isSameDepartment(a.department,dept.name))
        .sort((a,b)=>b.date.localeCompare(a.date)||String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))
        .map(a=>({id:a.id,date:a.date,type:a.type,count:new Set((a.presentIds||[]).filter(id=>ids.has(id))).size}));
      const recent=history[0];
      const lastRate=recent&&members.length?Math.round(recent.count/members.length*100):null;
      return {
        id:dept.id,name:dept.name,description:dept.description||'',missionsEnabled:!!dept.missionsEnabled,
        members,peopleCount:members.length,leaders,multipliers,
        lastDate:recent?.date||null,lastType:recent?.type||null,lastPresent:recent?.count||0,
        lastRate,hasRecent:!!recent && recent.date>=cutoffIso,
        history:history.slice(0,5),
      };
    })
    .sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{sensitivity:'base'}));
}

type FilterType='all'|'recent'|'missing'|'unled';
type Props={
  db:AppDatabase;
  session:UserSession;
  onManage:()=>void;onEdit:(id?:string)=>void;onToggle:(id:string)=>void;
  onNavigate:(view:string,department?:string)=>void;
};
export function DepartmentOverview({db,session,onManage,onEdit,onToggle,onNavigate}:Props){
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<FilterType>('all');
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const closeRef=useRef<HTMLButtonElement>(null);
  const authorized=['Pastor','Pastor Admin','Secretaria Geral'].includes(session.role);
  const rows=useMemo(()=>getPortalDepartments(db,session),[db,session.role,session.department]);
  const searched=useMemo(()=>rows.filter(row=>{
    const find=norm(query);
    const matchesQuery=!find||norm([row.name,row.description,...row.leaders.map(x=>x.name),...row.multipliers.map(x=>x.name)].join(' ')).includes(find);
    const matchesFilter=filter==='all'||(filter==='recent'&&row.hasRecent)||(filter==='missing'&&!row.hasRecent)||(filter==='unled'&&row.leaders.length===0);
    return matchesQuery&&matchesFilter;
  }),[rows,query,filter]);
  const chosen=rows.find(row=>row.id===selectedId)||null;
  const totalPeople=new Set(rows.flatMap(row=>row.members.map(p=>p.id))).size;
  const withoutRecent=rows.filter(row=>!row.hasRecent).length;
  const withoutLeaders=rows.filter(row=>row.leaders.length===0).length;
  const filterOptions:Array<{id:FilterType;label:string;count:number}>=[
    {id:'all',label:'Todos',count:rows.length},
    {id:'recent',label:'Com chamada recente',count:rows.length-withoutRecent},
    {id:'missing',label:'Sem registro recente',count:withoutRecent},
    {id:'unled',label:'Sem líder',count:withoutLeaders},
  ];

  useEffect(()=>{
    if(!chosen)return;
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'){setSelectedId(null);}};
    window.addEventListener('keydown',onKey);
    closeRef.current?.focus();
    return ()=>window.removeEventListener('keydown',onKey);
  },[selectedId]);

  return <div className="mp85-dept-page">
    <header className="mp85-dept-head">
      <div>
        <span className="mp85-dept-eyebrow"><Building2 size={15}/> MINISTÉRIOS E EQUIPES</span>
        <h1>Departamentos</h1>
        <p>Visão geral de cada equipe, líderes e chamadas.</p>
      </div>
      {authorized&&<button type="button" className="mp85-dept-btn subtle" onClick={onManage}>Gerenciar equipes</button>}
      {authorized&&<button className="mp85-dept-btn primary" type="button" onClick={()=>onEdit()}><Plus size={18}/> Novo departamento</button>}
    </header>
    <section className="mp85-dept-kpis" aria-label="Indicadores dos departamentos">
      <article><span className="mp85-dept-kpi-icon violet"><Building2 size={21}/></span><div><small>Departamentos</small><strong>{rows.length}</strong><span>Na visão deste perfil</span></div></article>
      <article><span className="mp85-dept-kpi-icon teal"><Users size={21}/></span><div><small>Pessoas ativas</small><strong>{totalPeople}</strong><span>Sem duplicar por departamento</span></div></article>
      <article><span className="mp85-dept-kpi-icon gold"><Clock3 size={21}/></span><div><small>Sem chamada recente</small><strong>{withoutRecent}</strong><span>Sem registro nos últimos 7 dias</span></div></article>
      <article><span className="mp85-dept-kpi-icon pink"><ShieldCheck size={21}/></span><div><small>Sem líder cadastrado</small><strong>{withoutLeaders}</strong><span>Nos registros atuais</span></div></article>
    </section>

    <section className="mp85-dept-toolbar" aria-label="Localizar departamentos">
      <div className="mp85-dept-toolbar-head"><div><span className="mp85-dept-eyebrow">LOCALIZE SUA EQUIPE</span><h2>Explorar departamentos</h2></div><span className="mp85-dept-counter" aria-live="polite">{searched.length} exibidos</span></div>
      <label className="mp85-dept-search"><Search size={20} aria-hidden="true"/><span className="mp85-dept-sr">Buscar departamento, líder ou multiplicador</span>
        <input type="search" placeholder="Buscar departamento, líder ou multiplicador..." value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <div className="mp85-dept-filters" aria-label="Filtrar departamentos">
        <Filter size={16} aria-hidden="true"/>
        {filterOptions.map(item=><button type="button" key={item.id} className={filter===item.id?'active':''} aria-pressed={filter===item.id} onClick={()=>setFilter(item.id)}>{item.label}<strong>{item.count}</strong></button>)}
      </div>
    </section>

    {searched.length===0?<div className="mp85-dept-empty"><Search size={27}/><h3>Nenhum departamento encontrado</h3><p>Tente outra palavra ou limpe os filtros para visualizar as equipes.</p><button className="mp85-dept-btn subtle" type="button" onClick={()=>{setQuery('');setFilter('all');}}>Limpar pesquisa</button></div>:
    <div className="mp85-dept-grid" aria-label="Cartões dos departamentos">
      {searched.map(row=><article className="mp85-dept-card" key={row.id}>
        <div className="mp85-dept-card-top">
          <span className="mp85-dept-building"><Building2 size={22}/></span>
          <span className={`mp85-dept-status ${row.hasRecent?'recent':'pending'}`}>{row.hasRecent?<CheckCircle2 size={14}/>:<Clock3 size={14}/>} {row.hasRecent?'Chamada recente':'Sem registro recente'}</span>
        </div>
        <h3>{row.name}</h3><p className="mp85-dept-description">{row.description||'Nenhuma descrição cadastrada para este departamento.'}</p>
        <div className="mp85-dept-numbers">
          <div><strong>{row.peopleCount}</strong><span>pessoas ativas</span></div>
          <div><strong>{row.leaders.length}</strong><span>líderes</span></div>
          <div><strong>{row.multipliers.length}</strong><span>multiplicadores</span></div>
        </div>
        <div className="mp85-dept-recent">
          <CalendarDays size={17} aria-hidden="true"/>
          <div><strong>{row.lastDate?row.lastType+' · '+formatDate(row.lastDate):'Sem chamadas'}</strong>
            <small>{row.lastDate?`${row.lastPresent} presentes na última chamada`:'Nenhum registro disponível'}</small></div>
          {row.lastRate!==null&&<span className="mp85-dept-rate">{row.lastRate}%</span>}
        </div>
        <div className="mp85-dept-card-footer">
          <button className="mp85-dept-btn subtle" type="button" onClick={()=>setSelectedId(row.id)}>Detalhes <ChevronRight size={16}/></button>
          <button className="mp85-dept-btn primary" type="button" onClick={()=>onNavigate('presenca',row.name)}>Chamadas <ArrowRight size={16}/></button>
        </div>
      </article>)}
    </div>}
    <p className="mp85-dept-footnote"><HeartHandshake size={16}/> Os indicadores mostram apenas o que está cadastrado; ausência de chamada não comprova ausência de culto.</p>

    {chosen&&<div className="mp85-dept-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setSelectedId(null);}}>
      <section className="mp85-dept-dialog" role="dialog" aria-modal="true" aria-labelledby="mp85-dept-detail-title">
        <div className="mp85-dept-dialog-heading"><div><span className="mp85-dept-eyebrow">VISÃO DO DEPARTAMENTO</span><h2 id="mp85-dept-detail-title">{chosen.name}</h2></div>
          <button type="button" className="mp85-dept-close" aria-label="Fechar detalhes" ref={closeRef} onClick={()=>setSelectedId(null)}><X size={22}/></button>
        </div>
        <p className="mp85-dept-dialog-desc">{chosen.description||'Sem descrição.'}</p>
        <div className="mp85-dept-detail-stats"><div><strong>{chosen.peopleCount}</strong><small>Ativos</small></div><div><strong>{chosen.leaders.length}</strong><small>Líderes</small></div><div><strong>{chosen.multipliers.length}</strong><small>Multiplicadores</small></div></div>
        <section className="mp85-dept-detail-section"><h3>Liderança</h3>{chosen.leaders.length?<div className="mp85-dept-roster">{chosen.leaders.map(p=><div key={p.id}><span className="mp85-dept-avatar">{initials(p.name)}</span><span>{p.name}</span></div>)}</div>:<p>Não há líder cadastrado.</p>}</section>
        <section className="mp85-dept-detail-section"><h3>Multiplicadores</h3>{chosen.multipliers.length?<div className="mp85-dept-roster">{chosen.multipliers.map(p=><div key={p.id}><span className="mp85-dept-avatar">{initials(p.name)}</span><span>{p.name}</span></div>)}</div>:<p>Nenhum multiplicador cadastrado.</p>}</section>
        <section className="mp85-dept-detail-section"><h3>Últimas chamadas</h3>{chosen.history.length?<div className="mp85-dept-history">{chosen.history.map(h=><div key={h.id}><span><ClipboardCheck size={17}/><strong>{h.type}</strong><small>{formatDate(h.date)}</small></span><b>{h.count} presentes</b></div>)}</div>:<p>Ainda não há chamadas neste departamento.</p>}</section>
        {authorized&&<label className="mp85-dept-mission-toggle"><input type="checkbox" checked={chosen.missionsEnabled} onChange={()=>onToggle(chosen.id)}/><div><strong>Missões semanais</strong><small>Habilitar para este departamento</small></div></label>}
        <div className="mp85-dept-dialog-actions">
          <button className="mp85-dept-btn subtle" type="button" onClick={()=>{setSelectedId(null);onNavigate('membros',chosen.name);}}><Users size={17}/> Ver membros</button>
          <button className="mp85-dept-btn primary" type="button" onClick={()=>{setSelectedId(null);onNavigate('presenca',chosen.name);}}><ClipboardCheck size={17}/> Abrir chamadas</button>
          {authorized&&<button className="mp85-dept-btn subtle" type="button" onClick={()=>{setSelectedId(null);onEdit(chosen.id);}}><Pencil size={17}/> Editar departamento</button>}
        </div>
      </section>
    </div>}
  </div>;
}
