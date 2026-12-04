import { useMemo, useState } from 'react';
import type { AppDatabase, ChurchEvent, UserSession } from '../services/db';
import { isSameDepartment } from '../services/db';
import {
  ArrowRight, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock3,
  CloudOff, List, Plus, Search, Trash2, X,
} from 'lucide-react';

const toISO=(date:Date)=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const br=(v:string)=>v.split('-').reverse().join('/');
const ym=(date:Date)=>new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(date);
const months=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const dayHeadings=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const isAllowed=(event:ChurchEvent,session:UserSession)=>{
  const scoped=['Líder','Multiplicador','Membro'].includes(session.role);
  return !scoped||!event.department||!!session.department&&isSameDepartment(session.department,event.department);
};
type Props={db:AppDatabase;session:UserSession;onUpdateDatabase:(next:AppDatabase)=>void};
export function PreviewAgendaPortal({db,session,onUpdateDatabase}:Props){
  const today=toISO(new Date());
  const [cursor,setCursor]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
  const [view,setView]=useState<'calendar'|'list'>('calendar');
  const [filter,setFilter]=useState<'all'|'general'|'department'>('all');
  const [query,setQuery]=useState('');
  const [selectedDay,setSelectedDay]=useState(today);
  const [editing,setEditing]=useState<string|null>(null);
  const [showForm,setShowForm]=useState(false);
  const [title,setTitle]=useState('');
  const [description,setDescription]=useState('');
  const [date,setDate]=useState(today);
  const [department,setDepartment]=useState('');
  const [error,setError]=useState('');
  const authorized=['Pastor','Pastor Admin','Secretaria Geral'].includes(session.role);
  const all=(db.events||[]).filter(ev=>!ev.deleted&&isAllowed(ev,session));
  const depts=(db.departments||[]).filter(d=>!d.deleted);
  const visible=useMemo(()=>all.filter(ev=>{
    if(filter==='general'&&!!ev.department)return false;
    if(filter==='department'&&!ev.department)return false;
    const needle=query.trim().toLocaleLowerCase('pt-BR');
    return !needle||[ev.title,ev.description,ev.department||''].join(' ').toLocaleLowerCase('pt-BR').includes(needle);
  }).sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'pt-BR')),[all,filter,query]);
  const monthKey=toISO(cursor).slice(0,7);
  const inMonth=visible.filter(ev=>ev.date.startsWith(monthKey));
  const upcoming=visible.filter(ev=>ev.date>=today).slice(0,7);
  const monthTotal=inMonth.length;
  const withDept=inMonth.filter(ev=>!!ev.department).length;
  const days=useMemo(()=>{
    const first=new Date(cursor.getFullYear(),cursor.getMonth(),1);
    const offset=first.getDay();
    const total=new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate();
    const cells:Array<{date:string;day:number;current:boolean}>=[];
    for(let step=0;step<Math.ceil((offset+total)/7)*7;step++){
      const value=new Date(cursor.getFullYear(),cursor.getMonth(),step-offset+1);
      cells.push({date:toISO(value),day:value.getDate(),current:value.getMonth()===cursor.getMonth()});
    }
    return cells;
  },[cursor]);
  const dayEvents=visible.filter(ev=>ev.date===selectedDay);
  const gotoMonth=(step:number)=>{
    const next=new Date(cursor.getFullYear(),cursor.getMonth()+step,1);
    setCursor(next);setSelectedDay(toISO(new Date(next.getFullYear(),next.getMonth(),1)));
  };
  const openForm=(event?:ChurchEvent)=>{
    if(!authorized)return;
    setEditing(event?.id||null);setTitle(event?.title||'');setDescription(event?.description||'');
    setDate(event?.date||selectedDay);setDepartment(event?.department||'');setError('');setShowForm(true);
  };
  const submit=(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();if(!authorized)return;
    if(!title.trim()){setError('Informe um título para o evento.');return;}
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){setError('Selecione uma data válida.');return;}
    const replacement:ChurchEvent={
      id:editing||'demo-event-'+crypto.randomUUID(),
      title:title.trim(),description:description.trim(),date,department:department||undefined,
      createdBy:session.personId||'demo-portal',
    };
    const existing=(db.events||[]);
    const events=editing?existing.map(e=>e.id===editing?{...e,...replacement}:e):[...existing,replacement];
    onUpdateDatabase({...db,events});
    setCursor(new Date(Number(date.slice(0,4)),Number(date.slice(5,7))-1,1));
    setSelectedDay(date);setShowForm(false);
  };
  const remove=(event:ChurchEvent)=>{
    if(!authorized||!window.confirm('Excluir este evento fictício da demonstração?'))return;
    onUpdateDatabase({...db,events:(db.events||[]).filter(e=>e.id!==event.id)});
  };
  const eventRow=(ev:ChurchEvent)=>(
    <article className="mp85-agenda-event" key={ev.id}>
      <span className="mp85-agenda-date-block"><strong>{ev.date.slice(8)}</strong><small>{months[Number(ev.date.slice(5,7))-1]?.slice(0,3)}</small></span>
      <div className="mp85-agenda-event-info"><strong>{ev.title}</strong><small>{ev.department||'Programação geral'} · {br(ev.date)}</small>{ev.description&&<p>{ev.description}</p>}</div>
      {authorized&&<div className="mp85-agenda-event-actions"><button type="button" onClick={()=>openForm(ev)} aria-label={`Editar ${ev.title}`}>Editar</button><button type="button" onClick={()=>remove(ev)} aria-label={`Excluir ${ev.title}`}><Trash2 size={17}/></button></div>}
    </article>
  );
  return <div className="mp85-complementary mp85-agenda">
    <header className="mp85-comp-hero">
      <div><span className="mp85-comp-eyebrow"><CalendarDays size={15}/> PROGRAMAÇÃO MINISTERIAL</span><h1>Agenda da congregação</h1><p>Um calendário organizado para acompanhar cultos, eventos e atividades de cada equipe.</p></div>
      {authorized&&<button className="mp85-comp-button primary" type="button" onClick={()=>openForm()}><Plus size={18}/> Novo evento</button>}
    </header>
    <section className="mp85-comp-kpi-grid mp85-agenda-metrics" aria-label="Resumo da programação">
      <div><small>Eventos neste mês</small><strong>{monthTotal}</strong><span>{ym(cursor)}</span></div>
      <div><small>Programação geral</small><strong>{monthTotal-withDept}</strong><span>Para toda congregação</span></div>
      <div><small>Departamentais</small><strong>{withDept}</strong><span>Equipe específica</span></div>
      <div><small>Próximos eventos</small><strong>{upcoming.length}</strong><span>Até sete registros exibidos</span></div>
    </section>
    <section className="mp85-comp-surface mp85-agenda-controls">
      <div className="mp85-comp-section-head"><div><span className="mp85-comp-eyebrow">NAVEGAÇÃO</span><h2>Explore a programação</h2></div><div className="mp85-agenda-view-tabs"><button aria-pressed={view==='calendar'} className={view==='calendar'?'active':''} type="button" onClick={()=>setView('calendar')}><CalendarDays size={16}/> Mês</button><button aria-pressed={view==='list'} className={view==='list'?'active':''} type="button" onClick={()=>setView('list')}><List size={16}/> Lista</button></div></div>
      <div className="mp85-agenda-filters">
        <label className="mp85-comp-search"><Search size={18}/><span className="mp85-comp-sr">Pesquisar eventos</span><input placeholder="Buscar atividade ou departamento..." value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <label className="mp85-comp-select">Tipo de evento <select value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="all">Todos</option><option value="general">Programação geral</option><option value="department">Departamentos</option></select></label>
      </div>
    </section>
    <div className="mp85-agenda-layout">
      <section className="mp85-comp-surface mp85-agenda-calendar" aria-label="Calendário">
        <div className="mp85-agenda-month"><button type="button" aria-label="Mês anterior" onClick={()=>gotoMonth(-1)}><ChevronLeft size={21}/></button><h2>{ym(cursor)}</h2><button type="button" aria-label="Próximo mês" onClick={()=>gotoMonth(1)}><ChevronRight size={21}/></button></div>
        {view==='calendar'?<div className="mp85-agenda-grid">{dayHeadings.map(d=><span key={d} className="mp85-agenda-weekday">{d}</span>)}{days.map(day=>{
          const items=visible.filter(ev=>ev.date===day.date);
          return <button key={day.date} type="button" className={`mp85-agenda-day ${day.current?'':'outside'} ${selectedDay===day.date?'selected':''} ${day.date===today?'today':''}`} aria-pressed={selectedDay===day.date} aria-label={`${br(day.date)}, ${items.length} eventos`} onClick={()=>setSelectedDay(day.date)}>
            <strong>{day.day}</strong>{items.length>0&&<span className="mp85-agenda-day-events">{items.length} <span className="mp85-comp-mobile-hide">evento{items.length>1?'s':''}</span></span>}
          </button>;
        })}</div>:<div className="mp85-agenda-list">{inMonth.length?inMonth.map(eventRow):<p className="mp85-comp-empty">Nenhum evento encontrado neste mês.</p>}</div>}
        <div className="mp85-agenda-day-footer"><button type="button" onClick={()=>{const current=new Date();setCursor(new Date(current.getFullYear(),current.getMonth(),1));setSelectedDay(today);}}>Ir para hoje <ArrowRight size={15}/></button></div>
      </section>
      <aside className="mp85-agenda-side">
        <section className="mp85-comp-surface"><div className="mp85-comp-section-head"><div><span className="mp85-comp-eyebrow">DIA SELECIONADO</span><h2>{br(selectedDay)}</h2></div><Clock3 size={20}/></div>
          {dayEvents.length?dayEvents.map(eventRow):<div className="mp85-comp-empty"><CalendarDays size={25}/><p>Sem eventos nesta data.</p>{authorized&&<button className="mp85-comp-button subtle" onClick={()=>openForm()} type="button">Adicionar exemplo</button>}</div>}
        </section>
        <section className="mp85-comp-surface"><span className="mp85-comp-eyebrow">PRÓXIMAS ATIVIDADES</span><h2>O que vem pela frente?</h2>{upcoming.length?<div className="mp85-agenda-upcoming">{upcoming.map(ev=><div key={ev.id}><span>{br(ev.date)}</span><strong>{ev.title}</strong><small>{ev.department||'Geral'}</small></div>)}</div>:<p className="mp85-comp-empty">Não há eventos futuros nos exemplos atuais.</p>}</section>
        <div className="mp85-comp-info"><CloudOff size={19}/><p>A integração com Google Calendar está desativada nesta prévia. Nenhum evento real será alterado ou importado.</p></div>
      </aside>
    </div>
    {showForm&&<div className="mp85-comp-dialog-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowForm(false);}}>
      <section className="mp85-comp-dialog" role="dialog" aria-modal="true" aria-labelledby="mp85-agenda-form-title">
        <div className="mp85-comp-dialog-header"><div><span className="mp85-comp-eyebrow">APENAS DADOS FICTÍCIOS</span><h2 id="mp85-agenda-form-title">{editing?'Editar evento':'Criar evento'}</h2></div><button type="button" onClick={()=>setShowForm(false)} aria-label="Fechar formulário"><X size={21}/></button></div>
        <form className="mp85-comp-form" onSubmit={submit}>
          <label>Nome do evento <input autoFocus required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)}/></label>
          <label>Data <input required type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
          <label>Departamento <select value={department} onChange={e=>setDepartment(e.target.value)}><option value="">Programação geral</option>{depts.map(d=><option value={d.name} key={d.id}>{d.name}</option>)}</select></label>
          <label>Descrição <textarea rows={3} value={description} maxLength={500} onChange={e=>setDescription(e.target.value)}/></label>
          {error&&<p className="mp85-comp-error" role="alert">{error}</p>}
          <div className="mp85-comp-actions"><button type="button" className="mp85-comp-button subtle" onClick={()=>setShowForm(false)}>Cancelar</button><button type="submit" className="mp85-comp-button primary"><CheckCircle2 size={17}/> Salvar exemplo</button></div>
        </form>
      </section>
    </div>}
  </div>;
}
