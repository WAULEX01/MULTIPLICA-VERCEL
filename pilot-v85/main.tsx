import {createRoot} from 'react-dom/client';
import {useState,useRef,useEffect} from 'react';
import type {FormEvent} from 'react';
import {createPilotGateway,validPilotKey} from '../src/integration/ReadonlyPilotGateway';
import type {PilotGateway,PilotSummary} from '../src/integration/ReadonlyPilotGateway';
import logo from '../public/logo.png';
import './pilot.css';
type State={kind:'locked';error?:string}|{kind:'busy'}|{kind:'ready';summary:PilotSummary};
const key=import.meta.env.VITE_MP85_PILOT_PUBLISHABLE_KEY;
const configured=validPilotKey(key);
function Pilot(){
 const [state,setState]=useState<State>({kind:'locked'});
 const gateway=useRef<PilotGateway|null>(null);
 const generation=useRef(0);
 const timer=useRef<number|undefined>(undefined);
 function lock(error?:string){
  generation.current++;window.clearTimeout(timer.current);
  const old=gateway.current;gateway.current=null;
  setState({kind:'locked',error});
  if(old)void old.close();
 }
 function accept(g:PilotGateway,gen:number,summary:PilotSummary){
  if(generation.current!==gen||gateway.current!==g){void g.close();return;}
  if(Date.now()>=g.expiresAt()){lock('Sessão expirada. Entre novamente.');return;}
  window.clearTimeout(timer.current);
  timer.current=window.setTimeout(()=>lock('Sessão expirada. Entre novamente.'),Math.max(0,g.expiresAt()-Date.now()));
  setState({kind:'ready',summary});
 }
 useEffect(()=>{
  const onHide=()=>{if(document.visibilityState==='hidden'&&gateway.current)lock();};
  const onPageHide=()=>{if(gateway.current)lock();};
  document.addEventListener('visibilitychange',onHide);
  window.addEventListener('pagehide',onPageHide);
  return()=>{document.removeEventListener('visibilitychange',onHide);window.removeEventListener('pagehide',onPageHide);generation.current++;window.clearTimeout(timer.current);const g=gateway.current;gateway.current=null;if(g)void g.close();};
 },[]);
 async function login(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!configured||gateway.current)return;
  const data=new FormData(event.currentTarget);
  const email=String(data.get('email')??''),password=String(data.get('password')??'');
  event.currentTarget.reset();
  const gen=++generation.current;
  let g:PilotGateway;
  try{g=createPilotGateway(key);}catch{lock('Ambiente de homologação não configurado.');return;}
  gateway.current=g;setState({kind:'busy'});
  try{accept(g,gen,await g.login(email,password));}
  catch{if(gen===generation.current)lock('Acesso não autorizado ou consulta indisponível. Nenhum dado foi carregado.');}
 }
 async function refresh(){
  const g=gateway.current;if(!g||state.kind!=='ready')return;
  const gen=++generation.current;setState({kind:'busy'});
  try{accept(g,gen,await g.refresh());}
  catch{if(gen===generation.current)lock('Consulta indisponível. Entre novamente.');}
 }
 return <div className="pilot-shell">
  <header className="pilot-top"><img src={logo} alt="IEAD-JOTA"/><div><strong>Multiplica Plus</strong><small>8.5 Original · IEAD-JOTA</small></div><span className="pilot-pill">Homologação</span></header>
  <main>
   <div className="pilot-hero"><span>AMBIENTE INDEPENDENTE</span><h1>{state.kind==='ready'?'A paz do Senhor!':'Acesso à homologação'}</h1><p>Cópia dos dados • somente leitura • versão 8.4 preservada</p></div>
   {state.kind==='locked'&&<section className="pilot-card pilot-auth">
    <h2>Entrar com conta autorizada</h2>
    <p>Use a conta de teste já autorizada no Supabase. Não use as credenciais dos líderes da versão oficial.</p>
    {!configured?<p role="alert" className="pilot-error">A conexão ainda não foi configurada neste ambiente.</p>:<form onSubmit={login} autoComplete="off">
     <label>E-mail<input type="email" name="email" autoComplete="off" required/></label>
     <label>Senha de homologação<input type="password" name="password" autoComplete="off" required/></label>
     <button type="submit">Entrar para consultar</button>
    </form>}
    {state.error&&<p role="alert" className="pilot-error">{state.error}</p>}
    <small>A sessão fica apenas na memória e termina ao sair da página ou após até 10 minutos.</small>
   </section>}
   {state.kind==='busy'&&<section className="pilot-card"><h2 role="status">Verificando acesso e consulta…</h2><button className="pilot-secondary" onClick={()=>lock()}>Cancelar</button></section>}
   {state.kind==='ready'&&<>
    <div className="pilot-toolbar"><div><h2>Resumo da cópia</h2><p>{state.summary.asOf?'Última atualização registrada: '+new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Porto_Velho'}).format(new Date(state.summary.asOf)):'Sem atualização informada'}</p></div><button onClick={refresh}>Atualizar consulta</button><button className="pilot-secondary" onClick={()=>lock()}>Sair</button></div>
    <section className="pilot-grid" aria-label="Indicadores recebidos">
    {[
     ['Cadastros na cópia',state.summary.records],['Pessoas com status ativo',state.summary.activeMembers],
     ['Departamentos',state.summary.departments],['Registros de chamadas',state.summary.recordedCalls],
     ['Eventos',state.summary.events],['Chamadas sem departamento',state.summary.callsWithoutDepartment]
    ].map(([label,value])=><article className="pilot-card" key={label}><span>{label}</span><strong>{value}</strong></article>)}
    </section>
    <section className="pilot-card pilot-pending"><h2>O que ainda não está disponível</h2><p>Presenças individuais, radar de ausência, telefones, aniversários, missões e auditoria. Registros sem departamento não são atribuídos a nenhuma equipe.</p><small>Esta página é a ponte de validação, não o painel completo da 8.5.</small></section>
   </>}
  </main>
 </div>;
}
createRoot(document.getElementById('root')!).render(<Pilot/>);
