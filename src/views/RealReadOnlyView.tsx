import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase, closeBetaLab } from '../services/supabase';
import './realReadOnly.css';
type Row = { id: string; name?: string; department?: string; status?: string; date?: string; type?: string; presentCount?: number; title?: string };
const tabs = [['people','Pessoas'],['departments','Departamentos'],['attendances','Chamadas'],['events','Agenda']] as const;
type Tab = typeof tabs[number][0];
type Snapshot = Record<Tab, Row[]> & { mode: string; asOf?: string };
export function RealReadOnlyView() {
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [snapshot,setSnapshot] = useState<Snapshot|null>(null);
  const [tab,setTab] = useState<Tab>('people');
  const [filter,setFilter] = useState('');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const expiry = useRef<number|undefined>(undefined);
  const generation = useRef(0);
  const clear = async (message = '') => {
    ++generation.current;
    window.clearTimeout(expiry.current);
    setSnapshot(null); setFilter(''); setPassword(''); setNotice(message); setBusy(false);
    await closeBetaLab();
  };
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => { if(event.persisted) window.location.reload(); };
    window.addEventListener('pageshow',restore);
    return () => { window.clearTimeout(expiry.current); window.removeEventListener('pageshow',restore); };
  },[]);
  const load = async () => {
    const {data,error} = await supabase.rpc('mp85_real_readonly');
    if(error || data?.mode !== 'real-copy-read-only' || tabs.some(([key])=>!Array.isArray(data[key]))) throw Error('READ_DENIED');
    return data as Snapshot;
  };
  const enter = async (event: FormEvent) => {
    event.preventDefault(); if(busy) return;
    const current = ++generation.current;
    setBusy(true); setNotice('');
    try {
      const {data,error} = await supabase.auth.signInWithPassword({email:email.trim(),password});
      setPassword('');
      if(error || !data.session) throw Error('AUTH_DENIED');
      const remaining = Math.min(15*60*1000, (data.session.expires_at || 0)*1000-Date.now());
      if(remaining <= 0) throw Error('EXPIRED');
      expiry.current = window.setTimeout(()=>void clear('Sessão encerrada. Entre novamente.'),remaining);
      const result = await load();
      if(current === generation.current) setSnapshot(result);
    } catch { if(current === generation.current) await clear('Acesso não autorizado ou indisponível. Confira a conta de homologação.'); }
    finally { if(current === generation.current) setBusy(false); }
  };
  const refresh = async () => {
    if(busy) return;
    const current = generation.current;
    setBusy(true); setNotice('');
    try { const result = await load(); if(current === generation.current) setSnapshot(result); }
    catch { if(current === generation.current) await clear('Consulta encerrada. Entre novamente.'); }
    finally { if(current === generation.current) setBusy(false); }
  };
  const filtered = snapshot?.[tab].filter(row=>[row.name,row.department,row.status,row.date,row.type,row.title].some(value=>String(value||'').toLocaleLowerCase('pt-BR').includes(filter.toLocaleLowerCase('pt-BR')))) || [];
  return <main className="real-ro">
    <header className="real-header"><img src="/logo.png" alt="Multiplica Plus" width="54" height="54"/><div><h1>Multiplica Plus 8.5 Beta</h1><p>Homologação • Dados reais da cópia • Somente consulta</p></div></header>
    {notice && <p role="alert" className="real-notice">{notice}</p>}
    {!snapshot ? <section className="real-login"><h2>Consulta restrita</h2><p>Acesso exclusivo à conta autorizada de homologação. Não utilize as credenciais antigas dos líderes.</p><form onSubmit={enter} autoComplete="off">
      <label>E-mail de homologação<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="off"/></label>
      <label>Senha de homologação<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="off"/></label>
      <button disabled={busy}>{busy?'Consultando…':'Entrar para consultar'}</button>
    </form><a href="/">Voltar ao laboratório fictício</a></section> : <>
      <div className="real-toolbar"><p>Cópia de homologação, sem sincronização ao vivo com a 8.4. Nenhuma edição disponível.</p><button onClick={()=>void refresh()} disabled={busy}>Atualizar consulta</button><button onClick={()=>void clear()}>Sair</button></div>
      <div className="real-stats">{tabs.map(([key,label])=><button key={key} aria-pressed={tab===key} onClick={()=>{setTab(key);setFilter('');}}><strong>{snapshot[key].length}</strong><span>{label}</span></button>)}</div>
      <section className="real-panel"><h2>{tabs.find(([key])=>key===tab)?.[1]}</h2><label>Pesquisar<input type="search" value={filter} onChange={e=>setFilter(e.target.value)}/></label><p>{filtered.length} registros encontrados</p>
      <div className="real-rows">{filtered.map(row=><article key={row.id}><strong>{row.name || row.title || [row.date,row.type].filter(Boolean).join(' • ') || 'Registro'}</strong><span>{[row.department,row.status,tab==='events'?row.date:undefined,row.presentCount!==undefined?row.presentCount+' presentes':undefined].filter(Boolean).join(' • ')}</span></article>)}</div></section>
      <p className="real-foot">Sessão temporária em memória; sem exportação, edição, sincronização ou gravação de cadastros. Última alteração na cópia: {snapshot.asOf?new Date(snapshot.asOf).toLocaleString('pt-BR'):'não informada'}.</p>
    </>}
  </main>;
}
