import { welcomeContact } from '../utils/welcomeContact';
import { useMemo, useState } from 'react';
import type { AppDatabase, Person, UserSession } from '../services/db';
import { personInDepartment } from '../services/db';
import { CalendarDays, Cake, CheckCircle2, ChevronLeft, ChevronRight, Gift, Heart, Search, X } from 'lucide-react';

const months=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
type BirthdayEntry={person:Person;month:number;day:number;isToday:boolean;inNextWeek:boolean};
const currentDay=()=>{const d=new Date();return {year:d.getFullYear(),month:d.getMonth()+1,day:d.getDate()};};
export function getBirthdays(db:AppDatabase,session:UserSession,now:Date=new Date()):BirthdayEntry[]{
  const month=now.getMonth()+1,day=now.getDate();
  const restricted=['Líder','Multiplicador','Membro'].includes(session.role);
  const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  return (db.people||[]).filter(p=>!p.deleted&&p.status==='Ativo'&&!!p.birthDate&&(!restricted||!!session.department&&personInDepartment(p,session.department)))
    .map(person=>{
      const birth=person.birthDate||'';
      const bm=Number(birth.slice(5,7)),bd=Number(birth.slice(8,10));
      if(!(bm>=1&&bm<=12&&bd>=1&&bd<=31))return null;
      let upcoming=new Date(now.getFullYear(),bm-1,bd);
      if(upcoming<today)upcoming=new Date(now.getFullYear()+1,bm-1,bd);
      const days=Math.round((upcoming.getTime()-today.getTime())/86400000);
      return {person,month:bm,day:bd,isToday:bm===month&&bd===day,inNextWeek:days>0&&days<=7};
    })
    .filter((row):row is BirthdayEntry=>row!==null)
    .sort((a,b)=>a.month-b.month||a.day-b.day||a.person.name.localeCompare(b.person.name,'pt-BR'));
}

type Props={db:AppDatabase;session:UserSession};
export function BirthdaysView({db,session}:Props){
  const today=currentDay();
  const [month,setMonth]=useState(today.month);
  const [search,setSearch]=useState('');
  const [mode,setMode]=useState<'month'|'today'|'week'>('month');
  const [selected,setSelected]=useState<BirthdayEntry|null>(null);
  const [copied,setCopied]=useState(false);
  const rows=useMemo(()=>getBirthdays(db,session),[db,session]);
  const monthRows=rows.filter(row=>row.month===month);
  const todayRows=rows.filter(row=>row.isToday);
  const nextWeekRows=rows.filter(row=>row.inNextWeek);
  const active=rows.filter(row=>{
    if(mode==='today'&&!row.isToday)return false;
    if(mode==='week'&&!row.inNextWeek)return false;
    if(mode==='month'&&row.month!==month)return false;
    const needle=search.trim().toLowerCase();
    return !needle||[row.person.name,row.person.department].join(' ').toLowerCase().includes(needle);
  });
  const moveMonth=(delta:number)=>{setMonth(m=>(m-1+delta+12)%12+1);setMode('month');};
  const message=selected?`A paz do Senhor, ${selected.person.name.split(' ')[0]}! Que Deus abençoe sua vida e renove suas forças neste aniversário. Com carinho, IEAD-JOTA.`:'';
  const contact=welcomeContact(selected?.person.phone);
  const copy=async()=>{if(!message)return;try{await navigator.clipboard.writeText(message);setCopied(true);}catch{setCopied(false);}};
  return <div className="mp85-complementary mp85-birthdays">
    <header className="mp85-comp-hero">
      <div><span className="mp85-comp-eyebrow"><Gift size={15}/> CUIDADO E CELEBRAÇÃO</span><h1>Aniversariantes</h1><p>Uma forma especial de lembrar, acolher e valorizar cada vida da comunidade.</p></div>
      <span className="mp85-comp-status safe"><Heart size={16}/> Celebre cada vida</span>
    </header>
    <section className="mp85-comp-kpi-grid" aria-label="Resumo de aniversários">
      <div><small>Aniversariantes hoje</small><strong>{todayRows.length}</strong><span>Na data atual</span></div>
      <div><small>Próximos sete dias</small><strong>{nextWeekRows.length}</strong><span>Inclui hoje</span></div>
      <div><small>Neste mês</small><strong>{rows.filter(row=>row.month===today.month).length}</strong><span>{months[today.month-1]}</span></div>
      <div><small>Com data cadastrada</small><strong>{rows.length}</strong><span>Pessoas ativas</span></div>
    </section>
    <section className="mp85-comp-surface mp85-birthdays-controls">
      <div className="mp85-comp-section-head"><div><span className="mp85-comp-eyebrow">ORGANIZE SEUS CONTATOS</span><h2>Quem vamos celebrar?</h2></div></div>
      <div className="mp85-birthday-filters">
        <button type="button" className={mode==='today'?'active':''} aria-pressed={mode==='today'} onClick={()=>setMode('today')}>Hoje <strong>{todayRows.length}</strong></button>
        <button type="button" className={mode==='week'?'active':''} aria-pressed={mode==='week'} onClick={()=>setMode('week')}>Próximos 7 dias <strong>{nextWeekRows.length}</strong></button>
        <button type="button" className={mode==='month'?'active':''} aria-pressed={mode==='month'} onClick={()=>setMode('month')}>Por mês <strong>{monthRows.length}</strong></button>
      </div>
      <div className="mp85-birthdays-searchrow">
        <div className="mp85-birthdays-month"><button type="button" onClick={()=>moveMonth(-1)} aria-label="Mês anterior"><ChevronLeft size={19}/></button><span><CalendarDays size={17}/>{months[month-1]}</span><button type="button" onClick={()=>moveMonth(1)} aria-label="Mês seguinte"><ChevronRight size={19}/></button></div>
        <label className="mp85-comp-search"><Search size={18}/><span className="mp85-comp-sr">Buscar aniversariantes</span><input placeholder="Buscar pessoa ou departamento..." value={search} onChange={e=>setSearch(e.target.value)}/></label>
      </div>
    </section>
    {active.length?<div className="mp85-birthday-grid">{active.map(row=><article key={row.person.id} className="mp85-birthday-card">
      <div className="mp85-birthday-top"><span className="mp85-birthday-illustration"><Cake size={27}/></span><span className={`mp85-birthday-date ${row.isToday?'today':''}`}><strong>{String(row.day).padStart(2,'0')}</strong><small>{months[row.month-1].slice(0,3)}</small></span></div>
      <h3>{row.person.name}</h3><p>{row.person.department}</p>
      <span className="mp85-birthday-tag">{row.isToday?'Aniversariante de hoje':row.inNextWeek?'Aniversário próximo':'Celebração do mês'}</span>
      <button type="button" className="mp85-comp-button subtle" onClick={()=>{setSelected(row);setCopied(false);}}><Heart size={17}/> Preparar homenagem</button>
    </article>)}</div>:<section className="mp85-comp-surface mp85-comp-empty"><Gift size={28}/><h3>Nenhum aniversariante encontrado</h3><p>Altere o período ou a pesquisa para ver outras pessoas.</p><button type="button" className="mp85-comp-button subtle" onClick={()=>{setMode('month');setMonth(today.month);setSearch('');}}>Limpar filtros</button></section>}
    <div className="mp85-comp-info"><Gift size={18}/><p>Confira a homenagem antes de compartilhar com o aniversariante.</p></div>
    {selected&&<div className="mp85-comp-dialog-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null);}}>
      <section className="mp85-comp-dialog" role="dialog" aria-modal="true" aria-labelledby="mp85-bday-dialog-title">
        <div className="mp85-comp-dialog-header"><div><span className="mp85-comp-eyebrow">HOMENAGEM</span><h2 id="mp85-bday-dialog-title">Homenagem para {selected.person.name.split(' ')[0]}</h2></div><button type="button" onClick={()=>setSelected(null)} aria-label="Fechar"><X size={20}/></button></div>
        <div className="mp85-birthday-message">{message}</div>
        <p className="mp85-comp-intro">Nenhuma mensagem será enviada automaticamente.</p>
        <div className="mp85-comp-actions">{contact&&<a className="mp85-comp-button subtle" href={'https://wa.me/'+contact.number+'?text='+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>}<button type="button" className="mp85-comp-button subtle" onClick={()=>setSelected(null)}>Fechar</button><button type="button" className="mp85-comp-button primary" onClick={()=>void copy()}>{copied?<CheckCircle2 size={17}/>:<Heart size={17}/>} {copied?'Copiada':'Copiar homenagem'}</button></div>
      </section>
    </div>}
  </div>;
}
