// Sandbox 8.5: sample people only. Never hydrate from localStorage/IndexedDB,
// never call production login, and never persist edits or synchronize to Supabase.
import { lazy, Suspense, useState } from 'react';
import { PreviewSettingsPortal, type DemoAppearance, type DemoDensity } from './PreviewSettingsPortal';
import { PreviewAgendaPortal } from './PreviewAgendaPortal';
import { PreviewBirthdaysPortal } from './PreviewBirthdaysPortal';
import { PreviewMissionsPortal } from './PreviewMissionsPortal';
import { PreviewTutorialPortal } from './PreviewTutorialPortal';
import { DemoCallOverview, DemoDepartmentRanking, type DemoFollowup } from './PreviewDepartmentFollowup';
import { DemoCareReport } from './PreviewCareReport';
import type { DemoResponsibilities } from './PreviewResponsibilities';
import { expandDemoDatabase, canOpenDemoView, type PreviewProfile, type DemoSize } from './PreviewLoadScenario';
import { DemoAdminCenter, DemoCareCenter, DemoSimpleRadar } from './PreviewAdminCare';
import { PortalHome, PORTAL_GROUPS } from './PreviewEbdPortal';
import { PreviewDepartmentsPortal } from './PreviewDepartmentsPortal';
import type { AppDatabase, UserSession, Person, Department, AttendanceRecord } from '../services/db';
import {
  LayoutDashboard, Users, ClipboardCheck, HeartHandshake, BarChart3,
  Network, CalendarDays, Cake, Settings, Sparkles, BookOpen, LockKeyhole,
  PanelLeftClose, PanelLeftOpen, Menu, X, RefreshCw,
} from 'lucide-react';

const DashboardView = lazy(() => import('../views/DashboardView').then(m => ({default:m.DashboardView})));
const PeopleListView = lazy(() => import('../views/PeopleListView').then(m => ({default:m.PeopleListView})));
const AttendanceView = lazy(() => import('../views/AttendanceView').then(m => ({default:m.AttendanceView})));
const RadarView = lazy(() => import('../views/RadarView').then(m => ({default:m.RadarView})));
const ReportsView = lazy(() => import('../views/ReportsView').then(m => ({default:m.ReportsView})));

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
  // Synthetic Thursday services and optional activities for the departmental ranking.
  for(let week=0;week<5;week++){
    for(let d=0;d<DEPARTMENTS.length;d++){
      if(d===1&&week<2)continue;
      const group=people.filter(p=>p.department===DEPARTMENTS[d]&&p.status==='Ativo');
      const date=daysFromToday(sundayOffset()-3-week*7);
      attendances.push({id:'demo-thu-'+d+'-'+week,date,type:'Quinta',department:DEPARTMENTS[d],presentIds:group.filter((_,i)=>(i+d+week)%4!==0).map(p=>p.id),updatedAt:date+'T23:45:00Z',updatedBy:group[0]?.id});
      if((d+week)%3===0){const extra=daysFromToday(sundayOffset()-5-week*7);attendances.push({id:'demo-extra-'+d+'-'+week,date:extra,type:'Terça',department:DEPARTMENTS[d],presentIds:group.map(p=>p.id)});}
    }
  }
  const month=daysFromToday(0).slice(0,7);
  return {
    people,departments,attendances,
    goals:[{month,targetMembers:40,targetAttendanceRate:85}],
    pastoralLogs:people.filter((p,i)=>p.status==='Ativo'&&i%3!==1).map((p,i)=>({id:'demo-care-'+i,personId:p.id,date:daysFromToday(-i%5),type:i%2?'Ligação':'Mensagem',notes:'Contato fictício de demonstração',recordedBy:'demo-leader'})),
    activityLogs:[],
    activityLogCount:0,
    weeklyMissions:[],
    specialMissions:[
      {id:'demo-mission-invite',title:'Convide uma vida para o culto',description:'Convite especial para fortalecer os vínculos e acolher visitantes.',department:'Geral',targetDepartment:'todos',createdBy:'demo-user',createdAt:daysFromToday(-3)+'T12:00:00Z',active:true,targetPerMultiplier:15,assignments:[]},
      {id:'demo-mission-care',title:'Semana do cuidado',description:'Orientação de cuidado e acolhimento ao departamento de Jovens.',department:DEPARTMENTS[1],targetDepartment:DEPARTMENTS[1],createdBy:'demo-user',createdAt:daysFromToday(-12)+'T12:00:00Z',active:false,targetPerMultiplier:10,assignments:[]},
    ],
    messageHistory:[],
    events:[
      {id:'demo-event-1',title:'Culto de demonstração',date:daysFromToday(3),description:'Programação fictícia para testar a tela Agenda.',createdBy:'demo-user'},
      {id:'demo-event-2',title:'Encontro de líderes (teste)',date:daysFromToday(8),description:'Evento fictício.',department:DEPARTMENTS[1],createdBy:'demo-user'},
    ],
  };
}
const DEMO_SESSION:UserSession = {code:'DEMO',role:'Pastor Admin',name:'Usuário Demonstração'};
const DEMO_LEADER:UserSession={code:'DEMO_LIDER',personId:'demo-leader',role:'Líder',name:'Líder de demonstração',department:DEPARTMENTS[1]};
const DEMO_DEPT_SECRETARY:UserSession={code:'DEMO_SECRETARIO_DEP',personId:'demo-dept-secretary',role:'Membro',name:'Secretário de demonstração',department:DEPARTMENTS[1]};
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
  {id:'administracao',label:'Administração',icon:Settings},
  {id:'central-cuidados',label:'Central de cuidados',icon:HeartHandshake},
  {id:'controle-chamadas',label:'Central de pendências',icon:ClipboardCheck},
  {id:'ranking-departamentos',label:'Ranking departamental',icon:BarChart3},
  {id:'relatorio-cuidado',label:'Relatório para equipe',icon:HeartHandshake},
  {id:'configuracoes',label:'Configurações',icon:Settings},
] as const;
type ViewName=typeof MENU[number]['id'];

export default function PreviewDemoApp() {
  const [db,setDb]=useState<AppDatabase>(createPreviewDemoDatabase);
  const [profile,setProfile]=useState<PreviewProfile>('pastor');
  const [followups,setFollowups]=useState<DemoFollowup[]>([]);
  const [responsibilities,setResponsibilities]=useState<DemoResponsibilities>({});
  const [advancedRadar,setAdvancedRadar]=useState(false);
  const [demoSize,setDemoSize]=useState<DemoSize>(24);
  const demoSession=profile==='lider'?DEMO_LEADER:profile==='secretaria'?DEMO_SECRETARY:profile==='secretario-dep'?DEMO_DEPT_SECRETARY:DEMO_PASTOR;
  const visibleMenu=MENU.filter(item=>canOpenDemoView(profile,item.id));
  const [view,setView]=useState<ViewName>('inicio');
  const [targetDepartment,setTargetDepartment]=useState<string|undefined>();
  const [moreOpen,setMoreOpen]=useState(false);
  const [collapsed,setCollapsed]=useState(false);
  const [notice,setNotice]=useState('');
  const [appearance,setAppearance]=useState<DemoAppearance>('light');
  const [density,setDensity]=useState<DemoDensity>('comfortable');

  const notify = (message:string) => {
    setNotice(message);
  };
  const navigate = (next:string, department?:string) => {
    if(!visibleMenu.some(item=>item.id===next))return;
    setAdvancedRadar(false);
    setView(next as ViewName);
    window.scrollTo({top:0,behavior:'instant'});
    setTargetDepartment(department);
    setMoreOpen(false);
  };
  const updateDb = (newDb:AppDatabase) => {
    setDb(newDb);
    notify('Alteração feita apenas nesta demonstração. Nenhum registro foi enviado ao banco oficial.');
  };
  const loadScenario=(size:DemoSize)=>{
    if(profile!=='pastor')return;
    const sample=expandDemoDatabase(createPreviewDemoDatabase(),size);
    setDb(sample);setDemoSize(size);setFollowups([]);setResponsibilities({});
    notify('Cenário fictício carregado: '+sample.people.length+' pessoas. Nenhum dado real foi consultado.');
  };
  const blocked = () => notify('Esta operação está bloqueada na demonstração e não será enviada ao Supabase.');
  const renderContent=() => {
    if(!visibleMenu.some(item=>item.id===view))return null;
    switch(view){
      case 'inicio':return <PortalHome db={db} session={demoSession} allowed={visibleMenu.map(item=>item.id)} onNavigate={navigate} departmentSecretary={profile==='secretario-dep'}/>;
      case 'dashboard':return <DashboardView demoMode db={db} session={demoSession} onNavigate={navigate} onOpenQuickAdd={blocked} onUpdateDatabase={updateDb}/>;
      case 'membros':return <PeopleListView db={db} session={demoSession}
        onUpdatePeople={people=>updateDb({...db,people})}
        onResetPassword={blocked} initialDepartmentFilter={targetDepartment}/>;
      case 'presenca':return <AttendanceView db={db} session={demoSession}
        onUpdateAttendances={attendances=>updateDb({...db,attendances})}
        initialDepartmentFilter={targetDepartment}/>;
      case 'radar':return advancedRadar&&profile!=='secretario-dep'?<><button type="button" className="btn btn-secondary" onClick={()=>setAdvancedRadar(false)}>Voltar ao radar simples</button><RadarView db={db} session={demoSession} onUpdatePastoralLogs={pastoralLogs=>updateDb({...db,pastoralLogs})}/></>:<DemoSimpleRadar db={db} session={demoSession} departmentSecretary={profile==='secretario-dep'} onReport={()=>navigate('relatorio-cuidado')} onAdvanced={()=>setAdvancedRadar(true)}/>;
      case 'relatorios':return <ReportsView db={db} session={demoSession}/>;
      case 'departamentos':return <PreviewDepartmentsPortal db={db} session={demoSession} onUpdateDatabase={updateDb} onNavigate={navigate}/>;
      case 'agenda':return <PreviewAgendaPortal db={db} session={demoSession} onUpdateDatabase={updateDb}/>;
      case 'aniversariantes':return <PreviewBirthdaysPortal db={db} session={demoSession}/>;
      case 'missoes-especiais':return <PreviewMissionsPortal db={db} session={demoSession} onUpdateDatabase={updateDb}/>;
      case 'tutorial':return <PreviewTutorialPortal session={demoSession} onNavigate={navigate}/>;
      case 'administracao':return <DemoAdminCenter key={profile} db={db} session={demoSession} onNavigate={navigate} responsibilities={responsibilities} onResponsibilities={setResponsibilities}/>;
      case 'central-cuidados':return <DemoCareCenter db={db} session={demoSession} departmentSecretary={profile==='secretario-dep'} onReport={()=>navigate('relatorio-cuidado')} onRadar={()=>navigate('radar')}/>;
      case 'controle-chamadas':return <DemoCallOverview db={db} session={demoSession} responsibilities={responsibilities} followups={followups} onFollowup={entry=>setFollowups(previous=>[entry,...previous])}/>;
      case 'ranking-departamentos':return <DemoDepartmentRanking db={db} session={demoSession}/>;
      case 'relatorio-cuidado':return <DemoCareReport db={db} session={demoSession} departmentSecretary={profile==='secretario-dep'}/>;
      case 'configuracoes':return <PreviewSettingsPortal db={db} session={demoSession} appearance={appearance} density={density} demoSize={demoSize} onLoadScenario={loadScenario} onAppearance={setAppearance} onDensity={setDensity} onReset={()=>{setDb(createPreviewDemoDatabase());setDemoSize(24);setFollowups([]);setResponsibilities({});notify('Somente exemplos fictícios foram restaurados.');}} onNavigate={navigate}/>;
    }
  };
  const mobileIds:ViewName[]=profile==='secretario-dep'?['inicio','central-cuidados','radar']:['inicio','presenca','central-cuidados','membros'];
  const groups=PORTAL_GROUPS.map(group=>({label:group.label,items:visibleMenu.filter(item=>(group.ids as readonly string[]).includes(item.id))})).filter(group=>group.items.length);
  const pageTitle=visibleMenu.find(item=>item.id===view)?.label||'Início';
  const navItem=(id:ViewName,label:string,Icon:typeof MENU[number]['icon'])=>(
    <button type="button" key={id}
      className={`preview-nav-item ${view===id?'active':''}`}
      aria-current={view===id?'page':undefined} title={label} aria-label={label}
      onClick={()=>navigate(id)}>
      <Icon size={19} aria-hidden="true"/><span>{label}</span>
    </button>
  );
  return (
    <div className={`preview-demo-shell ${collapsed?'is-collapsed':''} ${density==='compact'?'is-compact':''} ${appearance==='dark'?'is-dark':''}`}>
      <header className="preview-demo-security" role="status">
        <div className="preview-demo-security-text">
          <LockKeyhole size={17} aria-hidden="true"/>
          <strong>VERSÃO 8.5 • DEMONSTRAÇÃO ISOLADA</strong>
          <span>Dados 100% fictícios · sem conexão com o banco oficial</span>
        </div>
        <button type="button" title="Restaurar exemplos" aria-label="Restaurar exemplos fictícios" onClick={()=>{if(!window.confirm('Restaurar os exemplos e descartar as alterações desta demonstração?'))return;setDb(createPreviewDemoDatabase());setDemoSize(24);setFollowups([]);setResponsibilities({});notify('Dados fictícios restaurados.');}}>
          <RefreshCw size={17} aria-hidden="true"/><span className="mp85-reset-label">Restaurar exemplos</span>
        </button>
      </header>
      <aside className="preview-demo-sidebar" aria-label="Navegação de teste">
        <div className="preview-demo-brand">
          <img src="/logo.png" alt="Logo IEAD-JOTA"/>
          {!collapsed&&<div><strong>Multiplica Plus</strong><small>Portal 8.5 • Teste seguro</small></div>}
        </div>
        <nav className="preview-demo-sidebar-list">
          {groups.map(group=><section key={group.label} className="mp85-nav-group"><h3>{group.label}</h3>{group.items.map(item=>navItem(item.id,item.label,item.icon))}</section>)}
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
            <div><strong>{pageTitle}</strong><small>Multiplica Plus · IEAD-JOTA</small></div>
          </div>
          <div className="preview-demo-topbar-right mp85-profile"><label>Perfil de teste <select aria-label="Perfil de teste" value={profile} onChange={e=>{setProfile(e.target.value as typeof profile);setAdvancedRadar(false);setView('inicio');setTargetDepartment(undefined);setMoreOpen(false);}}><option value="pastor">Pastor</option><option value="secretaria">Secretaria Geral</option><option value="lider">Líder</option><option value="secretario-dep">Secretário departamental (teste)</option></select></label></div>
        </div>
        {notice && <div className="preview-demo-toast" role="status">
          <span>{notice}</span><button onClick={()=>setNotice('')} aria-label="Fechar aviso"><X size={16}/></button>
        </div>}
        <main className="preview-demo-main" id="main-content">
          <Suspense fallback={<div className="preview-demo-loading" role="status">Carregando tela de demonstração…</div>}>
            {view!=='inicio'&&<div className="mp85-page-heading"><button type="button" onClick={()=>navigate('inicio')}>Início</button><span aria-hidden="true">/</span><strong>{pageTitle}</strong></div>}
            <div className={view==='inicio'?'mp85-home-host':'mp85-module'} key={view}>
            {renderContent()}
            </div>
          </Suspense>
        </main>
      </div>
      <nav className="preview-demo-mobile-nav" aria-label="Navegação no celular">
        {mobileIds.map(id=>visibleMenu.find(item=>item.id===id)).filter(item=>item!==undefined).map(item=>navItem(item.id,item.id==='presenca'?'Chamadas':item.id==='central-cuidados'?'Cuidado':item.label,item.icon))}
        <button type="button" className={`preview-nav-item ${moreOpen?'active':''}`} aria-expanded={moreOpen} onClick={()=>setMoreOpen(!moreOpen)}>
          <Menu size={19}/><span>Mais</span>
        </button>
      </nav>
      {moreOpen&&<div className="preview-demo-more-layer">
        <button type="button" className="preview-demo-more-backdrop" aria-label="Fechar menu" onClick={()=>setMoreOpen(false)}/>
        <section className="preview-demo-more-panel" role="dialog" aria-modal="true" aria-label="Outras telas">
          <div className="preview-demo-more-header"><strong>Outras telas</strong><button type="button" onClick={()=>setMoreOpen(false)} aria-label="Fechar"><X size={19}/></button></div>
          <div className="mp85-more-groups">{groups.map(group=>{const items=group.items.filter(item=>!mobileIds.includes(item.id));return items.length?<section key={group.label}><h3>{group.label}</h3><div className="preview-demo-more-grid">{items.map(item=>navItem(item.id,item.label,item.icon))}</div></section>:null;})}</div>
        </section>
      </div>}
    </div>
  );
}
