// Sandbox 8.5: sample people only. Never hydrate from localStorage/IndexedDB,
// never call production login, and never persist edits or synchronize to Supabase.
import { lazy, Suspense, useState } from 'react';
import { DemoDeviceAudit, DemoCallOverview, canReviewCalls } from './PreviewDepartmentFollowup';
import type { AppDatabase, UserSession, Person, Department, AttendanceRecord } from '../services/db';
import {
  LayoutDashboard, Users, ClipboardCheck, HeartHandshake, BarChart3,
  Network, CalendarDays, Cake, Settings, Sparkles, BookOpen, LockKeyhole,
  PanelLeftClose, PanelLeftOpen, Menu, X, RefreshCw,
} from 'lucide-react';

const InicioView = lazy(() => import('../views/InicioView').then(m => ({default:m.InicioView})));
const DashboardView = lazy(() => import('../views/DashboardView').then(m => ({default:m.DashboardView})));
const PeopleListView = lazy(() => import('../views/PeopleListView').then(m => ({default:m.PeopleListView})));
const AttendanceView = lazy(() => import('../views/AttendanceView').then(m => ({default:m.AttendanceView})));
const RadarView = lazy(() => import('../views/RadarView').then(m => ({default:m.RadarView})));
const ReportsView = lazy(() => import('../views/ReportsView').then(m => ({default:m.ReportsView})));
const DepartmentsView = lazy(() => import('../views/DepartmentsView').then(m => ({default:m.DepartmentsView})));
const AgendaView = lazy(() => import('../views/AgendaView').then(m => ({default:m.AgendaView})));
const BirthdaysView = lazy(() => import('../views/BirthdaysView').then(m => ({default:m.BirthdaysView})));
const SpecialMissionsView = lazy(() => import('../views/SpecialMissionsView').then(m => ({default:m.SpecialMissionsView})));
const SettingsView = lazy(() => import('../views/SettingsView').then(m => ({default:m.SettingsView})));
const TutorialView = lazy(() => import('../views/TutorialView').then(m => ({default:m.TutorialView})));

const DEPARTMENTS = [
  'Integração / Discipulado (Geral IEAD-JK)',
  'Novo Alvorecer (Jovens)',
  'Geração de Davi (Adolescentes)',
  'Atalaias de Cristo (Irmãs)',
  'GIDEÕES (VARÕES IEADJOTA)',
  'REDENÇÃO DA CRIANÇA E DO ADOLESCENTE',
];
const NAMES = [
  'Ana de Exemplo','João de Exemplo','Mariana de Exemplo','Pedro de Exemplo',
  'Clara de Exemplo','Miguel de Exemplo','Rafaela de Exemplo','Daniel de Exemplo',
  'Beatriz de Exemplo','Lucas de Exemplo','Julia de Exemplo','Samuel de Exemplo',
  'Lorena de Exemplo','Davi de Exemplo','Lívia de Exemplo','André de Exemplo',
  'Sofia de Exemplo','Matheus de Exemplo','Elisa de Exemplo','Gabriel de Exemplo',
  'Isabela de Exemplo','Vinícius de Exemplo','Helena de Exemplo','Tiago de Exemplo',
];
const pad = (v:number) => String(v).padStart(2,'0');
const iso = (day:Date) => [day.getFullYear(),pad(day.getMonth()+1),pad(day.getDate())].join('-');
const daysFromToday = (delta:number) => {
  const date = new Date();
  date.setHours(12,0,0,0);
  date.setDate(date.getDate()+delta);
  return iso(date);
};
const sundayOffset = () => -new Date().getDay();

// All identifiers, names and visits below are demonstrative, never user records.
export function createPreviewDemoDatabase():AppDatabase {
  const departments:Department[] = DEPARTMENTS.map((name,i)=>({
    id:`demo-dept-${i+1}`,name,description:`Departamento de demonstração ${i+1}. Nenhum dado é oficial.`,
  }));
  const people:Person[] = NAMES.map((name,i)=>{
    const department=DEPARTMENTS[i%DEPARTMENTS.length];
    const role = i%12===0?'Líder':i%12===6?'Multiplicador':'Membro';
    return {
      id:`demo-person-${i+1}`,
      name,
      phone:'', // no real number: prevents accidental WhatsApp delivery
      department,
      departments:[{department,role}],
      role,
      status:i%11===0?'Visitante':'Ativo',
      startDate:daysFromToday(-150),
      createdAt:daysFromToday(-150),
      birthDate:`199${i%8}-${pad(i%12+1)}-${pad(i%27+1)}`,
      observations:'Registro fictício criado apenas para demonstrar o layout.',
    };
  });
  const attendances:AttendanceRecord[]=[];
  for(let week=0;week<5;week++){
    for(let d=0;d<DEPARTMENTS.length;d++){
      // Synthetic omissions demonstrate follow-up without claiming real absences.
      if((d===1&&week<3)||(d===4&&week===0))continue;
      const group = people.filter(p=>p.department===DEPARTMENTS[d]&&p.status==='Ativo');
      attendances.push({
        id:`demo-call-${d}-${week}`,
        date:daysFromToday(sundayOffset()-week*7),
        type:'Domingo',
        department:DEPARTMENTS[d],
        updatedBy:group[0]?.id,
        updatedAt:daysFromToday(sundayOffset()-week*7)+'T23:'+pad(10+d*5)+':00.000Z',
        presentIds:group.filter((_,i)=>(i+week+d)%5!==0).map(p=>p.id),
      });
    }
  }
  const month=daysFromToday(0).slice(0,7);
  return {
    people,departments,attendances,
    goals:[{month,targetMembers:40,targetAttendanceRate:85}],
    pastoralLogs:[],
    activityLogs:[],
    activityLogCount:0,
    weeklyMissions:[],
    specialMissions:[],
    messageHistory:[],
    events:[
      {id:'demo-event-1',title:'Culto de demonstração',date:daysFromToday(3),description:'Programação fictícia para testar a tela Agenda.',createdBy:'demo-user'},
      {id:'demo-event-2',title:'Encontro de líderes (teste)',date:daysFromToday(8),description:'Evento fictício.',department:DEPARTMENTS[1],createdBy:'demo-user'},
    ],
  };
}
const DEMO_SESSION:UserSession = {code:'DEMO',role:'Pastor Admin',name:'Usuário Demonstração'};
const DEMO_LEADER:UserSession={code:'DEMO_LIDER',personId:'demo-leader',role:'Líder',name:'Líder de demonstração',department:DEPARTMENTS[1]};
const DEMO_SECRETARY:UserSession={code:'DEMO_SECRETARIA',role:'Secretaria Geral',name:'Secretaria de demonstração'};
const DEMO_PASTOR:UserSession={...DEMO_SESSION,role:'Pastor',name:'Pastor de demonstração'};
const MENU = [
  {id:'inicio',label:'Início',icon:LayoutDashboard},
  {id:'dashboard',label:'Painel geral',icon:BarChart3},
  {id:'membros',label:'Membros',icon:Users},
  {id:'presenca',label:'Chamadas',icon:ClipboardCheck},
  {id:'radar',label:'Radar pastoral',icon:HeartHandshake},
  {id:'departamentos',label:'Departamentos',icon:Network},
  {id:'relatorios',label:'Relatórios',icon:BarChart3},
  {id:'agenda',label:'Agenda',icon:CalendarDays},
  {id:'aniversariantes',label:'Aniversariantes',icon:Cake},
  {id:'missoes-especiais',label:'Missões especiais',icon:Sparkles},
  {id:'tutorial',label:'Ajuda e tutorial',icon:BookOpen},
  {id:'controle-chamadas',label:'Controle de chamadas',icon:ClipboardCheck},
  {id:'configuracoes',label:'Configurações',icon:Settings},
] as const;
type ViewName=typeof MENU[number]['id'];

export default function PreviewDemoApp() {
  const [db,setDb]=useState<AppDatabase>(createPreviewDemoDatabase);
  const [profile,setProfile]=useState<'pastor'|'secretaria'|'lider'>('pastor');
  const demoSession=profile==='lider'?DEMO_LEADER:profile==='secretaria'?DEMO_SECRETARY:DEMO_PASTOR;
  const visibleMenu=MENU.filter(item=>item.id==='controle-chamadas'?canReviewCalls(demoSession):profile!=='lider'||item.id!=='departamentos');
  const [view,setView]=useState<ViewName>('inicio');
  const [targetDepartment,setTargetDepartment]=useState<string|undefined>();
  const [moreOpen,setMoreOpen]=useState(false);
  const [collapsed,setCollapsed]=useState(false);
  const [notice,setNotice]=useState('');

  const notify = (message:string) => {
    setNotice(message);
  };
  const navigate = (next:string, department?:string) => {
    if(!visibleMenu.some(item=>item.id===next))return;
    setView(next as ViewName);
    setTargetDepartment(department);
    setMoreOpen(false);
  };
  const updateDb = (newDb:AppDatabase) => {
    setDb(newDb);
    notify('Alteração feita apenas nesta demonstração. Nenhum registro foi enviado ao banco oficial.');
  };
  const blocked = () => notify('Esta operação está bloqueada na demonstração e não será enviada ao Supabase.');
  const renderContent=() => {
    switch(view){
      case 'inicio':return <InicioView db={db} session={demoSession} onNavigate={navigate}/>;
      case 'dashboard':return <DashboardView db={db} session={demoSession} onNavigate={navigate} onOpenQuickAdd={blocked} onUpdateDatabase={updateDb}/>;
      case 'membros':return <PeopleListView db={db} session={demoSession}
        onUpdatePeople={people=>updateDb({...db,people})}
        onResetPassword={blocked} initialDepartmentFilter={targetDepartment}/>;
      case 'presenca':return <AttendanceView db={db} session={demoSession}
        onUpdateAttendances={attendances=>updateDb({...db,attendances})}
        initialDepartmentFilter={targetDepartment}/>;
      case 'radar':return <RadarView db={db} session={demoSession}
        onUpdatePastoralLogs={pastoralLogs=>updateDb({...db,pastoralLogs})}/>;
      case 'relatorios':return <ReportsView db={db} session={demoSession}/>;
      case 'departamentos':return <DepartmentsView db={db} session={demoSession}
        onUpdateDepts={departments=>updateDb({...db,departments})}
        onHardDeleteDept={id=>updateDb({...db,departments:db.departments.filter(d=>d.id!==id)})}
        onNavigate={navigate}/>;
      case 'agenda':return <AgendaView db={db} session={demoSession} onUpdateDatabase={updateDb}/>;
      case 'aniversariantes':return <BirthdaysView db={db} session={demoSession}/>;
      case 'missoes-especiais':return <SpecialMissionsView db={db} session={demoSession} onUpdateDatabase={updateDb}/>;
      case 'tutorial':return <TutorialView session={demoSession}/>;
      case 'controle-chamadas':return <DemoCallOverview db={db} session={demoSession}/>;
      case 'configuracoes':if(profile==='lider')return <DemoDeviceAudit db={db} session={demoSession}/>;
        return <SettingsView db={db} session={demoSession}
        onResetData={()=>{setDb(createPreviewDemoDatabase());notify('Apenas os dados fictícios foram restaurados.');}}
        onUpdateGoals={goals=>updateDb({...db,goals})}
        onUpdateDatabase={updateDb}
        onForcePull={blocked} onForcePush={blocked}/>;
    }
  };
  const navItem=(id:ViewName,label:string,Icon:typeof MENU[number]['icon'])=>(
    <button type="button" key={id}
      className={`preview-nav-item ${view===id?'active':''}`}
      aria-current={view===id?'page':undefined}
      onClick={()=>navigate(id)}>
      <Icon size={19} aria-hidden="true"/><span>{label}</span>
    </button>
  );
  return (
    <div className={`preview-demo-shell ${collapsed?'is-collapsed':''}`}>
      <header className="preview-demo-security" role="status">
        <div className="preview-demo-security-text">
          <LockKeyhole size={17} aria-hidden="true"/>
          <strong>VERSÃO 8.5 • DEMONSTRAÇÃO ISOLADA</strong>
          <span>Dados 100% fictícios · sem conexão com o banco oficial</span>
        </div>
        <button type="button" onClick={()=>{setDb(createPreviewDemoDatabase());notify('Dados fictícios restaurados.');}}>
          <RefreshCw size={15} aria-hidden="true"/> Restaurar exemplos
        </button>
      </header>
      <aside className="preview-demo-sidebar" aria-label="Navegação de teste">
        <div className="preview-demo-brand">
          <img src="/logo.png" alt="Logo IEAD-JOTA"/>
          {!collapsed&&<div><strong>Multiplica Plus</strong><small>Portal 8.5 • Teste seguro</small></div>}
        </div>
        <nav className="preview-demo-sidebar-list">
          {visibleMenu.map(item=>navItem(item.id,item.label,item.icon))}
        </nav>
        <button type="button" className="preview-demo-collapse" onClick={()=>setCollapsed(!collapsed)}>
          {collapsed?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}
          {!collapsed&&'Recolher menu'}
        </button>
      </aside>
      <div className="preview-demo-workspace">
        <div className="preview-demo-topbar">
          <div className="preview-demo-topbar-brand">
            <img src="/logo.png" alt=""/>
            <div><strong>Multiplica Plus</strong><small>IEAD-JOTA · Protótipo seguro</small></div>
          </div>
          <div className="preview-demo-topbar-right"><label>Perfil de teste <select aria-label="Perfil de teste" value={profile} onChange={e=>{setProfile(e.target.value as typeof profile);setView('inicio');setTargetDepartment(undefined);setMoreOpen(false);}}><option value="pastor">Pastor</option><option value="secretaria">Secretaria Geral</option><option value="lider">Líder</option></select></label></div>
        </div>
        {notice && <div className="preview-demo-toast" role="status">
          <span>{notice}</span><button onClick={()=>setNotice('')} aria-label="Fechar aviso"><X size={16}/></button>
        </div>}
        <main className="preview-demo-main" id="main-content">
          <Suspense fallback={<div className="preview-demo-loading" role="status">Carregando tela de demonstração…</div>}>
            {view==='inicio'&&canReviewCalls(demoSession)&&<section className="glass-card" style={{padding:'1rem',marginBottom:'1rem'}}><strong>Acompanhamento das chamadas</strong><p>Confira registros e pendências por culto e prepare orientações para os departamentos.</p><button type="button" className="btn btn-primary btn-small" onClick={()=>navigate('controle-chamadas')}>Abrir controle de chamadas</button></section>}
            {renderContent()}
          </Suspense>
        </main>
      </div>
      <nav className="preview-demo-mobile-nav" aria-label="Navegação no celular">
        {visibleMenu.filter(item=>['inicio','membros','presenca','radar'].includes(item.id)).map(item=>navItem(item.id,item.label,item.icon))}
        <button type="button" className={`preview-nav-item ${moreOpen?'active':''}`} aria-expanded={moreOpen} onClick={()=>setMoreOpen(!moreOpen)}>
          <Menu size={19}/><span>Mais</span>
        </button>
      </nav>
      {moreOpen&&<div className="preview-demo-more-layer">
        <button type="button" className="preview-demo-more-backdrop" aria-label="Fechar menu" onClick={()=>setMoreOpen(false)}/>
        <section className="preview-demo-more-panel" role="dialog" aria-modal="true" aria-label="Outras telas">
          <div className="preview-demo-more-header"><strong>Outras telas</strong><button type="button" onClick={()=>setMoreOpen(false)} aria-label="Fechar"><X size={19}/></button></div>
          <div className="preview-demo-more-grid">{visibleMenu.filter(item=>!['inicio','membros','presenca','radar'].includes(item.id)).map(item=>navItem(item.id,item.label,item.icon))}</div>
        </section>
      </div>}
    </div>
  );
}
