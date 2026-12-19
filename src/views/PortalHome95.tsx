import { useMemo } from 'react';
import { ArrowRight, CalendarDays, ClipboardCheck, HeartHandshake, Users, ShieldCheck, BarChart3, Cake, Settings, BookOpen, ChevronRight } from 'lucide-react';
import type { AppDatabase, UserSession } from '../services/db';
import { canReviewCalls, latestService, departmentCallSummary } from '../portal/DepartmentFollowup';

export const PORTAL_GROUPS=[
 {label:'Visão geral',ids:['inicio','dashboard']},
 {label:'Ministério',ids:['presenca','membros','departamentos']},
 {label:'Cuidado e integração',ids:['central-cuidados','radar','relatorio-cuidado','missoes-especiais']},
 {label:'Gestão e indicadores',ids:['administracao','controle-chamadas','ranking-departamentos','relatorios']},
 {label:'Comunidade',ids:['agenda','aniversariantes']},
 {label:'Aplicativo',ids:['configuracoes','tutorial']},
] as const;
const ACTIONS=[
 {id:'presenca',label:'Registrar chamada',desc:'Cultos e encontros',icon:ClipboardCheck,tone:'violet'},
 {id:'central-cuidados',label:'Cuidar de pessoas',desc:'Listas e mensagens para a equipe',icon:HeartHandshake,tone:'teal'},
 {id:'membros',label:'Pessoas',desc:'Cadastros e departamentos',icon:Users,tone:'magenta'},
 {id:'administracao',label:'Gestão pastoral',desc:'Pendências e evolução',icon:ShieldCheck,tone:'violet'},
 {id:'radar',label:'Radar de cuidado',desc:'Prioridades de acolhimento',icon:HeartHandshake,tone:'orange'},
 {id:'relatorio-cuidado',label:'Relatório para equipe',desc:'Preparar mensagem de WhatsApp',icon:BookOpen,tone:'teal'},
 {id:'configuracoes',label:'Meu dispositivo',desc:'Configurações do perfil',icon:Settings,tone:'violet'},
];
const br=(date:string)=>date.split('-').reverse().join('/');
export function PortalHome95({db,session,allowed,onNavigate,departmentSecretary=false}:{db:AppDatabase;session:UserSession;allowed:readonly string[];onNavigate:(id:string)=>void;departmentSecretary?:boolean}){
 const global=canReviewCalls(session);
 const role=departmentSecretary?'Secretário departamental':session.role;
 const {date,type}=latestService(db);
 const summary=useMemo(()=>departmentCallSummary(db,date,type),[db,date,type]);
 const rows=summary.rows.filter(r=>global||r.name===session.department);
 const done=rows.filter(r=>r.done).length;
 const pending=rows.filter(r=>!r.done);
 const active=db.people.filter(p=>!p.deleted&&p.status==='Ativo'&&(global||p.department===session.department||p.departments?.some(d=>d.department===session.department)));
 const actions=ACTIONS.filter(a=>allowed.includes(a.id)&&(!global||a.id!=='configuracoes')).slice(0,global?4:6);
 const services=[{id:'agenda',label:'Agenda da igreja',icon:CalendarDays},{id:'aniversariantes',label:'Aniversariantes',icon:Cake},{id:'relatorios',label:'Relatórios',icon:BarChart3},{id:'tutorial',label:'Ajuda e orientações',icon:BookOpen},{id:'configuracoes',label:'Configurações',icon:Settings}].filter(a=>allowed.includes(a.id));
 const first=allowed.includes('presenca')?'presenca':'agenda';
 return <div className="mp85-home">
  <header className="mp85-hero">
   <div className="mp85-hero-content"><span className="mp85-eyebrow">IEAD-JOTA · CENTRAL MINISTERIAL</span><h1>A paz do Senhor!</h1><p>{session.name} <span aria-hidden="true">·</span> {role}</p><p className="mp85-hero-description">{global?'Acompanhe a igreja, fortaleça os departamentos e organize o cuidado.':session.department||'Organize o cuidado e prepare os relatórios da sua equipe.'}</p><button className="mp85-hero-button" type="button" onClick={()=>onNavigate(first)}>{first==='presenca'?'Registrar chamada':'Abrir agenda'}<ArrowRight size={18}/></button></div>
   <div className="mp85-hero-mark" aria-hidden="true"><HeartHandshake size={90} strokeWidth={1.1}/><span>Servir. Cuidar. Multiplicar.</span></div>
  </header>
  <div className="mp85-home-layout"><div className="mp85-home-main">
   <section className="mp85-surface"><div className="mp85-section-title"><div><span className="mp85-eyebrow">SEU DIA A DIA</span><h2>O que vamos fazer hoje?</h2></div></div><div className="mp85-actions">{actions.map(a=><button key={a.id} type="button" className="mp85-action" onClick={()=>onNavigate(a.id)}><span className={'mp85-action-icon '+a.tone}><a.icon size={25}/></span><strong>{a.label}</strong><small>{a.desc}</small><ChevronRight className="mp85-arrow" size={17}/></button>)}</div></section>
   <section className="mp85-surface"><div className="mp85-section-title"><div><span className="mp85-eyebrow">QUINTA &amp; DOMINGO</span><h2>{global?'Chamadas departamentais':'Último culto oficial'}</h2></div><span className="mp85-pill">{type} · {br(date)}</span></div>
    <div className="mp85-metrics"><div className="mp85-metric"><span>Com chamada</span><strong>{done}/{rows.length}</strong><small>departamentos</small></div><div className="mp85-metric attention"><span>Sem registro</span><strong>{pending.length}</strong><small>departamentos</small></div><div className="mp85-metric"><span>Membros ativos</span><strong>{active.length}</strong><small>{global?'visão geral':'no departamento'}</small></div></div>
    {pending.length>0?<div className="mp85-pending"><strong>Precisam de acompanhamento</strong>{pending.map(r=><div key={r.id}><span className="mp85-dot"/>{r.name}</div>)}</div>:<p className="mp85-muted">Nenhuma pendência neste culto.</p>}
    {(global||allowed.includes('central-cuidados'))&&<button className="mp85-inline"  type="button" onClick={()=>onNavigate(global?'controle-chamadas':'central-cuidados')}>{global?'Ver controle e pendências':'Abrir central de cuidados'}<ArrowRight size={16}/></button>}
   </section>
  </div><aside className="mp85-home-side"><section className="mp85-surface"><div className="mp85-section-title"><div><span className="mp85-eyebrow">MINISTÉRIO</span><h2>Outras áreas</h2></div></div><div className="mp85-service-list">{services.map(a=><button type="button" key={a.id} onClick={()=>onNavigate(a.id)}><span><a.icon size={19}/></span><strong>{a.label}</strong><ChevronRight size={16}/></button>)}</div></section><section className="mp85-reflection"><span className="mp85-eyebrow">NOSSO PROPÓSITO</span><h2>Cuidar de cada vida.</h2><p>Uma igreja que acompanha, acolhe e multiplica.</p><small>Multiplica Plus · IEAD-JOTA</small></section></aside></div>
 </div>;
}
