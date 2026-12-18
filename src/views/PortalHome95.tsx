import { ArrowRight, CalendarDays, ClipboardCheck, HeartHandshake, Users, ShieldCheck, BarChart3, Cake, Settings, BookOpen, ChevronRight } from 'lucide-react';
import type { AppDatabase, UserSession } from '../services/db';
import { personInDepartment } from '../services/db';
import { getLocalDateISO } from '../utils/localDate';

export const PORTAL_GROUPS_95 = [
  {label:'Visão geral', ids:['inicio','dashboard']},
  {label:'Ministério', ids:['presenca','membros','departamentos']},
  {label:'Cuidado e integração', ids:['radar','missoes-especiais']},
  {label:'Gestão e indicadores', ids:['relatorios']},
  {label:'Comunidade', ids:['agenda','aniversariantes']},
  {label:'Aplicativo', ids:['configuracoes','tutorial']},
];

export function PortalHome95({db, session, allowed, onNavigate}: {
  db: AppDatabase; session: UserSession; allowed: readonly string[]; onNavigate: (id:string)=>void;
}) {
  const global = ['Pastor','Pastor Admin','Secretaria Geral'].includes(session.role);
  const today = getLocalDateISO();
  const day = new Date(today+'T12:00:00Z');
  do { day.setUTCDate(day.getUTCDate()-1); } while (![0,4].includes(day.getUTCDay()));
  const date = day.toISOString().slice(0,10);
  const type = day.getUTCDay() === 0 ? 'Domingo' : 'Quinta';
  const departments = db.departments.filter(d=>!d.deleted && (global || d.name===session.department));
  const done = departments.filter(d=>db.attendances.some(a=>!a.deleted && a.department===d.name && a.date===date && a.type===type));
  const pending = departments.filter(d=>!done.includes(d));
  const active = db.people.filter(p=>!p.deleted && p.status==='Ativo' && (global || (!!session.department && personInDepartment(p,session.department))));
  const actions = [
    {id:'presenca', label:'Registrar chamada', desc:'Cultos e encontros', icon:ClipboardCheck,tone:'violet'},
    {id:'radar', label:'Cuidar de pessoas', desc:'Acompanhamento pastoral', icon:HeartHandshake,tone:'teal'},
    {id:'membros', label:'Pessoas', desc:'Cadastros e departamentos', icon:Users,tone:'magenta'},
    {id:'dashboard', label:'Gestão pastoral', desc:'Visão geral e indicadores', icon:ShieldCheck,tone:'violet'},
    {id:'relatorios', label:'Relatórios', desc:'Dados e análises', icon:BarChart3,tone:'orange'},
    {id:'configuracoes', label:'Meu dispositivo', desc:'Configurações do perfil', icon:Settings,tone:'violet'},
  ].filter(a=>allowed.includes(a.id)).slice(0,4);
  const services = [
    {id:'agenda',label:'Agenda da igreja',icon:CalendarDays},
    {id:'aniversariantes',label:'Aniversariantes',icon:Cake},
    {id:'relatorios',label:'Relatórios',icon:BarChart3},
    {id:'tutorial',label:'Ajuda e orientações',icon:BookOpen},
    {id:'configuracoes',label:'Configurações',icon:Settings},
  ].filter(a=>allowed.includes(a.id));
  return <div className="mp85-home">
    <header className="mp85-hero">
      <div className="mp85-hero-content"><span className="mp85-eyebrow">IEAD-JOTA · CENTRAL MINISTERIAL</span>
        <h1>A paz do Senhor!</h1><p>{session.name} · {session.role}</p>
        <p className="mp85-hero-description">{global?'Acompanhe a igreja, fortaleça os departamentos e organize o cuidado.':session.department||'Organize o cuidado da sua equipe.'}</p>
        {allowed.includes('presenca')&&<button className="mp85-hero-button" type="button" onClick={()=>onNavigate('presenca')}>Registrar chamada <ArrowRight size={18}/></button>}
      </div>
      <div className="mp85-hero-mark" aria-hidden="true"><HeartHandshake size={90} strokeWidth={1.1}/><span>Servir. Cuidar. Multiplicar.</span></div>
    </header>
    <div className="mp85-home-layout"><div className="mp85-home-main">
      <section className="mp85-surface"><div className="mp85-section-title"><div><span className="mp85-eyebrow">SEU DIA A DIA</span><h2>O que vamos fazer hoje?</h2></div></div>
        <div className="mp85-actions">{actions.map(a=><button key={a.id} type="button" className="mp85-action" onClick={()=>onNavigate(a.id)}>
          <span className={'mp85-action-icon '+a.tone}><a.icon size={25}/></span><strong>{a.label}</strong><small>{a.desc}</small><ChevronRight className="mp85-arrow" size={17}/>
        </button>)}</div>
      </section>
      <section className="mp85-surface"><div className="mp85-section-title"><div><span className="mp85-eyebrow">QUINTA &amp; DOMINGO</span><h2>{global?'Chamadas departamentais':'Último culto oficial'}</h2></div><span className="mp85-pill">{type} · {date.split('-').reverse().join('/')}</span></div>
        <div className="mp85-metrics"><div className="mp85-metric"><span>Com chamada</span><strong>{done.length}/{departments.length}</strong><small>departamentos</small></div>
          <div className="mp85-metric attention"><span>Sem registro</span><strong>{pending.length}</strong><small>departamentos</small></div>
          <div className="mp85-metric"><span>Membros ativos</span><strong>{active.length}</strong><small>{global?'visão geral':'no departamento'}</small></div>
        </div>
        {pending.length>0?<div className="mp85-pending"><strong>Precisam de acompanhamento</strong>{pending.map(d=><div key={d.id}><span className="mp85-dot"/>{d.name}</div>)}</div>:<p className="mp85-muted">Nenhuma pendência neste culto.</p>}
        {allowed.includes('radar')&&<button className="mp85-inline" type="button" onClick={()=>onNavigate('radar')}>Abrir radar de cuidado <ArrowRight size={16}/></button>}
      </section>
    </div><aside className="mp85-home-side"><section className="mp85-surface"><div className="mp85-section-title"><div><span className="mp85-eyebrow">MINISTÉRIO</span><h2>Outras áreas</h2></div></div>
      <div className="mp85-service-list">{services.map(a=><button type="button" key={a.id} onClick={()=>onNavigate(a.id)}><span><a.icon size={19}/></span><strong>{a.label}</strong><ChevronRight size={16}/></button>)}</div>
    </section><section className="mp85-reflection"><span className="mp85-eyebrow">NOSSO PROPÓSITO</span><h2>Cuidar de cada vida.</h2><p>Uma igreja que acompanha, acolhe e multiplica.</p></section></aside></div>
  </div>;
}
