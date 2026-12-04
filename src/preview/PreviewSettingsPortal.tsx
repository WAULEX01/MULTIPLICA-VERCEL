import { useState } from 'react';
import type { AppDatabase, UserSession } from '../services/db';
import {
  AlertTriangle, ArrowRight, CheckCircle2, CircleHelp, CloudOff, Database, HardDriveDownload,
  LockKeyhole, Monitor, Moon, Palette, RefreshCcw, ShieldCheck, Smartphone, Sun, Users,
} from 'lucide-react';
import { DemoDeviceAudit } from './PreviewDepartmentFollowup';
import { DEMO_SIZES, type DemoSize } from './PreviewLoadScenario';
import type { DemoMeasurement } from './PreviewBenchmark';

type Tab='overview'|'visual'|'security'|'examples';
export type DemoAppearance='light'|'dark';
export type DemoDensity='comfortable'|'compact';
type Props={
  db:AppDatabase;
  session:UserSession;
  appearance:DemoAppearance;
  density:DemoDensity;
  demoSize:DemoSize;
  onLoadScenario:(size:DemoSize)=>void;
  onAppearance:(next:DemoAppearance)=>void;
  onDensity:(next:DemoDensity)=>void;
  onReset:()=>void;
  onNavigate:(view:string)=>void;
};
const tabs:Array<{id:Tab;label:string;icon:typeof ShieldCheck}>=[
  {id:'overview',label:'Visão geral',icon:Monitor},
  {id:'visual',label:'Aparência',icon:Palette},
  {id:'security',label:'Proteção',icon:ShieldCheck},
  {id:'examples',label:'Dados de teste',icon:Database},
];

export function PreviewSettingsPortal({db,session,appearance,density,demoSize,onLoadScenario,onAppearance,onDensity,onReset,onNavigate}:Props){
  const [tab,setTab]=useState<Tab>('overview');
  const [showDeviceAudit,setShowDeviceAudit]=useState(false);
  const [confirmReset,setConfirmReset]=useState(false);
  const [resetDone,setResetDone]=useState(false);
  const [measurement,setMeasurement]=useState<{source:AppDatabase;results:DemoMeasurement[]}|null>(null);
  const [measuring,setMeasuring]=useState(false);
  const [measureError,setMeasureError]=useState('');
  const measure=async()=>{
    if(measuring||!['Pastor','Pastor Admin'].includes(session.role))return;
    setMeasuring(true);setMeasureError('');setMeasurement(null);
    try{
      const {measureDemoProcessing}=await import('./PreviewBenchmark');
      const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Porto_Velho',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
      const today=['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-');
      setMeasurement({source:db,results:measureDemoProcessing(db,today)});
    }catch{setMeasureError('Não foi possível medir o processamento nesta sessão.');}
    finally{setMeasuring(false);}
  };
  const role= session.role==='Pastor'?'Pastor local':session.role;
  const limited=session.role==='Líder'||session.role==='Multiplicador'||session.role==='Membro';
  const counts={people:db.people.filter(p=>!p.deleted).length,calls:db.attendances.filter(a=>!a.deleted).length,depts:db.departments.filter(d=>!d.deleted).length};
  const handleReset=()=>{if(!confirmReset)return;onReset();setConfirmReset(false);setResetDone(true);};

  if(showDeviceAudit&&session.role==='Líder'&&session.department) {
    return <div className="mp85-complementary">
      <button className="mp85-comp-back" type="button" onClick={()=>setShowDeviceAudit(false)}>← Voltar às configurações</button>
      <DemoDeviceAudit db={db} session={session}/>
    </div>;
  }

  return <div className="mp85-complementary mp85-settings">
    <header className="mp85-comp-hero">
      <div><span className="mp85-comp-eyebrow"><ShieldCheck size={15}/> AMBIENTE CONTROLADO</span>
        <h1>Configurações</h1>
        <p>Personalize a sua demonstração e confira como os dados da versão 8.4 permanecem protegidos.</p>
      </div>
      <span className="mp85-comp-status safe"><LockKeyhole size={16}/> Somente demonstração</span>
    </header>

    <div className="mp85-settings-layout">
      <nav className="mp85-settings-tabs" aria-label="Categorias de configuração">
        {tabs.map(item=><button key={item.id} type="button" className={tab===item.id?'active':''} aria-current={tab===item.id?'page':undefined} onClick={()=>setTab(item.id)}>
          <item.icon size={19}/><span>{item.label}</span><ArrowRight size={16}/></button>)}
      </nav>
      <div className="mp85-settings-panels">
        {tab==='overview'&&<section className="mp85-comp-surface" aria-labelledby="mp85-settings-summary">
          <span className="mp85-comp-eyebrow">SUA EXPERIÊNCIA</span>
          <h2 id="mp85-settings-summary">Tudo organizado para seu perfil</h2>
          <div className="mp85-settings-person">
            <span aria-hidden="true"><Users size={25}/></span>
            <div><strong>{session.name}</strong><small>{role}{session.department?' · '+session.department:' · Visão geral'}</small></div>
          </div>
          <div className="mp85-comp-kpi-grid">
            <div><small>Versão experimental</small><strong>8.5</strong><span>Portal EBD · teste</span></div>
            <div><small>Registros demonstrativos</small><strong>{counts.people}</strong><span>Pessoas fictícias</span></div>
            <div><small>Chamadas fictícias</small><strong>{counts.calls}</strong><span>Somente na memória</span></div>
            <div><small>Departamentos</small><strong>{counts.depts}</strong><span>Ambiente isolado</span></div>
          </div>
          <div className="mp85-comp-info safe"><CheckCircle2 size={18}/><p>Esta versão não usa uma sessão real do Supabase. As alterações demonstrativas não são enviadas ao banco oficial.</p></div>
          <div className="mp85-comp-actions">
            <button type="button" className="mp85-comp-button primary" onClick={()=>setTab('visual')}><Palette size={17}/> Ajustar aparência</button>
            <button type="button" className="mp85-comp-button subtle" onClick={()=>onNavigate('tutorial')}><CircleHelp size={17}/> Abrir orientações</button>
            {session.role==='Líder'&&<button type="button" className="mp85-comp-button subtle" onClick={()=>setShowDeviceAudit(true)}><HardDriveDownload size={17}/> Auditoria fictícia do dispositivo</button>}
          </div>
        </section>}

        {tab==='visual'&&<section className="mp85-comp-surface" aria-labelledby="mp85-setting-visual">
          <span className="mp85-comp-eyebrow">PREFERÊNCIAS VISUAIS</span><h2 id="mp85-setting-visual">Aparência do portal</h2>
          <p className="mp85-comp-intro">As escolhas são temporárias e funcionam somente nesta prévia. Não mudam os demais aparelhos.</p>
          <fieldset className="mp85-comp-choice"><legend>Tema</legend>
            <div className="mp85-comp-options">
              <button type="button" aria-pressed={appearance==='light'} className={appearance==='light'?'selected':''} onClick={()=>onAppearance('light')}><Sun size={22}/><strong>Claro</strong><small>Fundos claros e contraste suave</small></button>
              <button type="button" aria-pressed={appearance==='dark'} className={appearance==='dark'?'selected':''} onClick={()=>onAppearance('dark')}><Moon size={22}/><strong>Escuro</strong><small>Paleta escura experimental</small></button>
            </div>
          </fieldset>
          <fieldset className="mp85-comp-choice"><legend>Espaçamento</legend>
            <div className="mp85-comp-options">
              <button type="button" aria-pressed={density==='comfortable'} className={density==='comfortable'?'selected':''} onClick={()=>onDensity('comfortable')}><Smartphone size={22}/><strong>Confortável</strong><small>Mais espaço para tocar</small></button>
              <button type="button" aria-pressed={density==='compact'} className={density==='compact'?'selected':''} onClick={()=>onDensity('compact')}><Monitor size={22}/><strong>Compacto</strong><small>Exibe mais informações na tela</small></button>
            </div>
          </fieldset>
          <div className="mp85-comp-info"><Palette size={18}/><p>Os controles estão funcionais na prévia. O acabamento completo do modo escuro faz parte da revisão visual final.</p></div>
        </section>}

        {tab==='security'&&<section className="mp85-comp-surface" aria-labelledby="mp85-setting-security">
          <span className="mp85-comp-eyebrow">PROTEÇÃO DOS REGISTROS</span><h2 id="mp85-setting-security">Conexões e sincronização</h2>
          <p className="mp85-comp-intro">A versão experimental foi separada do serviço de dados da igreja para permitir testes de design.</p>
          <div className="mp85-comp-security-list">
            <div><span className="mp85-comp-security-icon"><CloudOff size={20}/></span><div><strong>Supabase oficial</strong><small>Desconectado nesta versão</small></div><span className="mp85-comp-status safe">Bloqueado</span></div>
            <div><span className="mp85-comp-security-icon"><Database size={20}/></span><div><strong>Armazenamento demonstrativo</strong><small>Dados fictícios mantidos apenas na memória</small></div><span className="mp85-comp-status safe">Ativo</span></div>
            <div><span className="mp85-comp-security-icon"><RefreshCcw size={20}/></span><div><strong>Sincronização de chamadas</strong><small>Desativada no protótipo; funcionamento oficial preservado na 8.4</small></div><span className="mp85-comp-status">Inativa</span></div>
            <div><span className="mp85-comp-security-icon"><LockKeyhole size={20}/></span><div><strong>Login oficial</strong><small>Não utilizado na demonstração</small></div><span className="mp85-comp-status safe">Isolado</span></div>
          </div>
          <div className="mp85-comp-info warn"><AlertTriangle size={18}/><p>Esta tela não verifica o estado de sincronização de celulares reais. O controle diário e o acompanhamento das chamadas permanecem como melhorias para homologação futura.</p></div>
        </section>}

        {tab==='examples'&&<section className="mp85-comp-surface" aria-labelledby="mp85-setting-demo">
          <span className="mp85-comp-eyebrow">DADOS FICTÍCIOS</span><h2 id="mp85-setting-demo">Gerenciar demonstração</h2>
          <p className="mp85-comp-intro">Faça testes livremente: nenhuma edição chega ao banco da igreja. Para voltar à amostra original, use o botão abaixo.</p>
          <div className="mp85-comp-kpi-grid">
            <div><small>Pessoas</small><strong>{counts.people}</strong></div>
            <div><small>Departamentos</small><strong>{counts.depts}</strong></div>
            <div><small>Chamadas</small><strong>{counts.calls}</strong></div>
          </div>
          {(session.role==='Pastor'||session.role==='Pastor Admin')&&<fieldset className="mp85-comp-choice"><legend>Laboratório de desempenho</legend><p>Carregue uma amostra totalmente fictícia para testar a fluidez das telas. A troca descarta apenas as edições desta sessão demonstrativa.</p><div className="mp85-comp-options">{DEMO_SIZES.map(size=><button key={size} type="button" aria-pressed={demoSize===size} className={demoSize===size?'selected':''} onClick={()=>{if(window.confirm('Carregar '+size+' cadastros fictícios e descartar as alterações de teste?')){onLoadScenario(size);setConfirmReset(false);setResetDone(false);}}}><Database size={21}/><strong>{size} pessoas</strong><small>{size===24?'Amostra básica':size===600?'Carga típica':'Carga ampliada'}</small></button>)}</div><small>Não usa o banco nem o armazenamento oficial. A medida de velocidade depende do aparelho.</small><div className="mp85-comp-actions"><button className="mp85-comp-button primary" type="button" disabled={measuring} onClick={measure}>{measuring?'Medindo…':'Medir processamento neste aparelho'}</button></div>{measureError&&<p role="status">{measureError}</p>}{measurement?.source===db&&<div className="mp85-comp-surface" role="status"><h3>Resultados locais · {db.people.length} registros</h3>{measurement.results.map(r=><p key={r.label}><strong>{r.label}</strong> — {r.ms.toFixed(1)} ms</p>)}<small>Tempo de cálculo JavaScript de uma execução. Não mede renderização, abertura da tela, rede ou sincronização. Repita a medição para comparar.</small></div>}</fieldset>}
          {!confirmReset?<button type="button" className="mp85-comp-button subtle" onClick={()=>{setConfirmReset(true);setResetDone(false);}}><RefreshCcw size={17}/> Restaurar dados fictícios</button>:
          <div className="mp85-comp-reset-confirm" role="group" aria-label="Confirmar restauração"><strong>Deseja descartar as alterações desta demonstração?</strong><p>Os exemplos serão recriados. Nenhuma informação da versão 8.4 será alterada.</p><div className="mp85-comp-actions"><button className="mp85-comp-button primary" type="button" onClick={handleReset}>Sim, restaurar exemplos</button><button type="button" className="mp85-comp-button subtle" onClick={()=>setConfirmReset(false)}>Cancelar</button></div></div>}
          {resetDone&&<p className="mp85-comp-feedback" role="status"><CheckCircle2 size={17}/> Exemplos restaurados nesta sessão.</p>}
          <div className="mp85-comp-info"><HardDriveDownload size={18}/><p>Os dados demonstrativos não são um backup do Supabase. Não devem ser utilizados para restaurar informações reais.</p></div>
        </section>}
      </div>
    </div>
  </div>;
}
