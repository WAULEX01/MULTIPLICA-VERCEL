import { useMemo, useState } from 'react';
import type { AppDatabase, SpecialMission, UserSession } from '../services/db';
import { isSameDepartment } from '../services/db';
import { ArrowRight, CheckCircle2, CirclePause, ClipboardList, Flame, Plus, Search, Sparkles, Target, Users, X } from 'lucide-react';

type Props={db:AppDatabase;session:UserSession;onUpdateDatabase:(next:AppDatabase)=>void};
const br=(date:string)=>date.slice(0,10).split('-').reverse().join('/');
export function PreviewMissionsPortal({db,session,onUpdateDatabase}:Props){
  const [filter,setFilter]=useState<'all'|'active'|'inactive'>('all');
  const [search,setSearch]=useState('');
  const [formOpen,setFormOpen]=useState(false);
  const [editing,setEditing]=useState<string|null>(null);
  const [title,setTitle]=useState('');
  const [description,setDescription]=useState('');
  const [department,setDepartment]=useState('todos');
  const [goal,setGoal]=useState(15);
  const [error,setError]=useState('');
  const global=['Pastor','Pastor Admin','Secretaria Geral'].includes(session.role);
  const authorized=global||session.role==='Líder';
  const departments=(db.departments||[]).filter(d=>!d.deleted);
  const all=(db.specialMissions||[]).filter(m=>!m.deleted&&(global||m.targetDepartment==='todos'||!!session.department&&isSameDepartment(m.targetDepartment,session.department)));
  const filtered=useMemo(()=>all.filter(m=>{
    if(filter==='active'&&!m.active||filter==='inactive'&&m.active)return false;
    const q=search.trim().toLocaleLowerCase('pt-BR');
    return !q||[m.title,m.description,m.targetDepartment].join(' ').toLocaleLowerCase('pt-BR').includes(q);
  }).sort((a,b)=>Number(b.active)-Number(a.active)||b.createdAt.localeCompare(a.createdAt)),[all,filter,search]);
  const active=all.filter(m=>m.active).length;
  const paused=all.length-active;
  const targets=new Set(all.flatMap(m=>m.assignments?.flatMap(a=>a.recipientIds)||[])).size;
  const start=(mission?:SpecialMission)=>{
    if(!authorized)return;
    setEditing(mission?.id||null);setTitle(mission?.title||'');setDescription(mission?.description||'');
    setDepartment(mission?.targetDepartment||(!global?session.department||'todos':'todos'));
    setGoal(mission?.targetPerMultiplier||15);setFormOpen(true);setError('');
  };
  const submit=(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();if(!authorized)return;
    if(!title.trim()){setError('Informe o título da missão.');return;}
    const target=global?department:session.department||'todos';
    const next:SpecialMission={
      id:editing||'demo-mission-'+crypto.randomUUID(),
      title:title.trim(),description:description.trim(),department:target==='todos'?'Geral':target,
      targetDepartment:target,createdBy:session.personId||'demo-staff',
      createdAt:editing?(all.find(m=>m.id===editing)?.createdAt||new Date().toISOString()):new Date().toISOString(),
      active:editing?!!all.find(m=>m.id===editing)?.active:true,targetPerMultiplier:goal,
      assignments:editing?all.find(m=>m.id===editing)?.assignments:[],
    };
    const nextMissions=editing?(db.specialMissions||[]).map(m=>m.id===editing?next:m):[...(db.specialMissions||[]),next];
    onUpdateDatabase({...db,specialMissions:nextMissions});setFormOpen(false);
  };
  const toggle=(mission:SpecialMission)=>{
    if(!authorized)return;
    onUpdateDatabase({...db,specialMissions:(db.specialMissions||[]).map(m=>m.id===mission.id?{...m,active:!m.active}:m)});
  };
  return <div className="mp85-complementary mp85-missions">
    <header className="mp85-comp-hero">
      <div><span className="mp85-comp-eyebrow"><Sparkles size={15}/> GRANDE COMISSÃO</span><h1>Missões especiais</h1><p>Planeje ações de cuidado, evangelismo e integração com objetivos claros para as equipes.</p></div>
      {authorized&&<button className="mp85-comp-button primary" type="button" onClick={()=>start()}><Plus size={18}/> Criar missão</button>}
    </header>
    <section className="mp85-comp-kpi-grid" aria-label="Resumo das missões">
      <div><small>Missões cadastradas</small><strong>{all.length}</strong><span>No perfil selecionado</span></div>
      <div><small>Missões em andamento</small><strong>{active}</strong><span>Ativas na demonstração</span></div>
      <div><small>Missões pausadas</small><strong>{paused}</strong><span>Exemplos desativados</span></div>
      <div><small>Destinatários distribuídos</small><strong>{targets}</strong><span>Se houver distribuição fictícia</span></div>
    </section>
    <section className="mp85-comp-surface mp85-missions-control">
      <div className="mp85-comp-section-head"><div><span className="mp85-comp-eyebrow">ACOMPANHAMENTO</span><h2>Encontre suas missões</h2></div></div>
      <label className="mp85-comp-search"><Search size={18}/><span className="mp85-comp-sr">Pesquisar missões</span><input placeholder="Buscar missão ou departamento..." value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <div className="mp85-missions-filters" aria-label="Filtrar por situação">
        <button className={filter==='all'?'active':''} aria-pressed={filter==='all'} type="button" onClick={()=>setFilter('all')}>Todas <strong>{all.length}</strong></button>
        <button className={filter==='active'?'active':''} aria-pressed={filter==='active'} type="button" onClick={()=>setFilter('active')}>Em andamento <strong>{active}</strong></button>
        <button className={filter==='inactive'?'active':''} aria-pressed={filter==='inactive'} type="button" onClick={()=>setFilter('inactive')}>Pausadas <strong>{paused}</strong></button>
      </div>
    </section>
    {filtered.length?<div className="mp85-missions-grid">{filtered.map(m=>{
      const delivered=(m.assignments||[]).reduce((sum,a)=>sum+a.sentIds.length,0);
      const distributed=new Set((m.assignments||[]).flatMap(a=>a.recipientIds)).size;
      const percentage=distributed?Math.min(100,Math.round(100*delivered/distributed)):0;
      return <article className="mp85-mission-card" key={m.id}>
        <div className="mp85-mission-card-top"><span className="mp85-mission-symbol"><Flame size={23}/></span><span className={`mp85-comp-status ${m.active?'safe':''}`}>{m.active?<CheckCircle2 size={15}/>:<CirclePause size={15}/>} {m.active?'Em andamento':'Pausada'}</span></div>
        <span className="mp85-comp-eyebrow">{m.targetDepartment==='todos'?'TODOS OS DEPARTAMENTOS':m.targetDepartment}</span>
        <h3>{m.title}</h3><p>{m.description||'Sem descrição adicional.'}</p>
        <div className="mp85-mission-metadata"><span><Target size={16}/> Meta de {m.targetPerMultiplier||15} contatos por multiplicador</span><span><ClipboardList size={16}/> Criada em {br(m.createdAt)}</span></div>
        <div className="mp85-mission-progress"><div><span>Progresso demonstrativo</span><strong>{delivered}/{distributed||0}</strong></div><div className="mp85-mission-bar"><span style={{width:percentage+'%'}}/></div><small>{distributed?'Contatos marcados nos exemplos':'Nenhum destinatário distribuído neste exemplo'}</small></div>
        {authorized&&<div className="mp85-mission-actions"><button type="button" className="mp85-comp-button subtle" onClick={()=>start(m)}>Editar exemplo <ArrowRight size={16}/></button><button type="button" className="mp85-comp-button subtle" onClick={()=>toggle(m)}>{m.active?'Pausar':'Reativar'}</button></div>}
      </article>;
    })}</div>:<section className="mp85-comp-surface mp85-comp-empty"><Sparkles size={29}/><h3>Nenhuma missão encontrada</h3><p>Tente outros filtros ou crie uma missão fictícia para experimentar a área.</p>{authorized&&<button type="button" className="mp85-comp-button primary" onClick={()=>start()}><Plus size={17}/> Nova missão demonstrativa</button>}</section>}
    <div className="mp85-comp-info"><Users size={19}/><p>Nenhuma mensagem, foto ou vídeo será enviado. Os registros são exemplos locais e não alteram missões da versão 8.4.</p></div>
    {formOpen&&<div className="mp85-comp-dialog-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setFormOpen(false);}}>
      <section className="mp85-comp-dialog" role="dialog" aria-modal="true" aria-labelledby="mp85-missions-form-heading">
        <div className="mp85-comp-dialog-header"><div><span className="mp85-comp-eyebrow">MISSÃO FICTÍCIA</span><h2 id="mp85-missions-form-heading">{editing?'Editar missão':'Nova missão'}</h2></div><button type="button" onClick={()=>setFormOpen(false)} aria-label="Fechar"><X size={21}/></button></div>
        <form className="mp85-comp-form" onSubmit={submit}>
          <label>Nome da missão<input autoFocus required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ex.: Vamos cuidar de cada vida"/></label>
          <label>Descrição<textarea rows={4} maxLength={400} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Descreva a proposta da equipe"/></label>
          {global&&<label>Departamento de destino<select value={department} onChange={e=>setDepartment(e.target.value)}><option value="todos">Todos os departamentos</option>{departments.map(d=><option key={d.id} value={d.name}>{d.name}</option>)}</select></label>}
          <label>Meta por multiplicador<input type="number" min={1} max={100} value={goal} onChange={e=>setGoal(Math.min(100,Math.max(1,Number(e.target.value)||1)))}/></label>
          {error&&<p className="mp85-comp-error" role="alert">{error}</p>}
          <div className="mp85-comp-actions"><button type="button" className="mp85-comp-button subtle" onClick={()=>setFormOpen(false)}>Cancelar</button><button type="submit" className="mp85-comp-button primary"><CheckCircle2 size={17}/> Salvar exemplo</button></div>
        </form>
      </section>
    </div>}
  </div>;
}
