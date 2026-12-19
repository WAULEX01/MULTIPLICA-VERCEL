import { useMemo, useState } from 'react';
import type { AppDatabase, Person, UserSession } from '../services/db';
import { compareByName, getPersonDepartments, getPersonSubGroup, isSameDepartment, personInDepartment } from '../services/db';
import { getLocalDateISO } from '../utils/localDate';

export function isGideones(name?: string) {
  return !!name && /gide[oõ]es/i.test(name.normalize('NFC'));
}
export function isHuperete(person: Person, dept: string) {
  return (getPersonSubGroup(person, dept) || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === 'huperetes';
}
export function setHuperete(person: Person, dept: string, add: boolean): Person {
  if (!personInDepartment(person, dept)) return person;
  const departments = getPersonDepartments(person).map(entry => {
    if (!isSameDepartment(entry.department, dept)) return entry;
    if (add) return { ...entry, subGroup: 'Huperetes' };
    if (!isHuperete(person, dept)) return entry;
    const { subGroup, ...rest } = entry;
    return { ...rest, subGroup: 'Gideões' };
  });
  return { ...person, departments };
}
const admin = (s: UserSession) => ['Pastor Admin','Pastor','Secretaria Geral'].includes(s.role);
const canManage = (s: UserSession, dept:string) => admin(s) || (s.role === 'Líder' && !!s.department && isSameDepartment(s.department, dept));
const canEdit = (s: UserSession, p: Person, dept:string) =>
  p.id !== s.personId && (s.role === 'Pastor Admin' || s.role === 'Pastor' ||
  (s.role === 'Secretaria Geral' && !['Pastor Admin','Pastor','Secretaria Geral'].includes(p.role)) ||
  (s.role === 'Líder' && !!s.department && isSameDepartment(s.department,dept) && ['Membro','Multiplicador'].includes(p.role)));
const panel: React.CSSProperties = { padding: 18, margin: '16px 0' };
const row: React.CSSProperties = { display: 'flex', alignItems:'center', justifyContent:'space-between', gap:12, flexWrap:'wrap', padding:'10px 0', borderBottom:'1px solid var(--power-line, #ddd)' };

export function HuperetesManager({db,session,department,onUpdatePeople}: {
  db: AppDatabase; session: UserSession; department: string; onUpdatePeople: (p: Person[])=>void;
}) {
  const [search,setSearch]=useState('');
  const [open,setOpen]=useState(false);
  const people = useMemo(()=>db.people.filter(p=>!p.deleted && p.status==='Ativo' && personInDepartment(p,department)).sort(compareByName),[db.people,department]);
  if (!isGideones(department)) return null;
  const members=people.filter(p=>isHuperete(p,department));
  const normalized = (s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const filtered=people.filter(p=>normalized(p.name).includes(normalized(search.trim())));
  const change=(p:Person,add:boolean)=>{
    if (!canEdit(session,p,department)) return;
    const old=getPersonSubGroup(p,department);
    if(add && old && !['gideões','gideoes','huperetes'].includes(old.toLowerCase())) {
      if(!window.confirm(p.name+' está em '+old+'. Substituir essa classificação por Huperetes?'))return;
    }
    onUpdatePeople(db.people.map(current=>current.id===p.id ? setHuperete(current,department,add):current));
  };
  return <section className="glass-card" style={panel}>
    <h2>Huperetes <small>· {members.length} integrantes</small></h2>
    <p>Subdivisão dos Gideões para acompanhar os obreiros. A classificação não altera o perfil nem o acesso ao aplicativo.</p>
    {canManage(session,department) && <button className="btn btn-secondary" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Fechar gestão':'Gerenciar integrantes'}</button>}
    {open&&canManage(session,department)&&<div style={{marginTop:14}}>
      <label>Buscar integrante dos Gideões <input className="form-control" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Digite o nome" /></label>
      <p><small>Inclua ou retire uma pessoa de cada vez. Os demais dados e permissões são preservados.</small></p>
      {filtered.map(p=><div style={row} key={p.id}>
        <div><strong>{p.name}</strong><br/><small>{isHuperete(p,department)?'Huperetes':getPersonSubGroup(p,department)||'Sem subgrupo'}</small></div>
        {canEdit(session,p,department)?<button className="btn btn-secondary btn-small" type="button" onClick={()=>change(p,!isHuperete(p,department))}>{isHuperete(p,department)?'Retirar dos Huperetes':'Adicionar aos Huperetes'}</button>:<small>Alteração pelo pastor</small>}
      </div>)}
      {!filtered.length&&<p>Nenhum integrante encontrado.</p>}
    </div>}
  </section>;
}

export function HuperetesReport({db,session}: {db:AppDatabase;session:UserSession}) {
  const [date,setDate]=useState(getLocalDateISO);
  const [type,setType]=useState('Domingo');
  const gideones=db.departments.find(d=>!d.deleted&&isGideones(d.name));
  const department=gideones?.name||'';
  const allowed=admin(session)||(session.role==='Líder'&&!!session.department&&isSameDepartment(session.department,department));
  if(!allowed||!department)return null;
  const people=db.people.filter(p=>!p.deleted&&p.status==='Ativo'&&personInDepartment(p,department)&&isHuperete(p,department)&&(!p.startDate||p.startDate<=date)).sort(compareByName);
  const calls=db.attendances.filter(a=>!a.deleted&&isSameDepartment(a.department,department)&&a.date===date&&a.type===type);
  const signatures=calls.map(a=>JSON.stringify([...new Set(a.presentIds||[])].sort()));
  const conflict=calls.some(a=>!Array.isArray(a.presentIds))||new Set(signatures).size>1;
  const ready=date<=getLocalDateISO()&&calls.length>0&&!conflict;
  const present=new Set(calls[0]?.presentIds||[]);
  const rows=people.map(p=>({name:p.name,present:present.has(p.id)}));
  const download=()=>{
    if(!ready)return;
    const safe=(value:string)=>'"'+( /^[=+@\t\r-]/.test(value)? "'"+value :value).replace(/"/g,'""')+'"';
    const csv='\ufeff'+[['Nome','Situação'],...rows.map(p=>[p.name,p.present?'Presente':'Não consta na chamada'])].map(row=>row.map(safe).join(';')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='huperetes-'+date+'.csv';link.click();URL.revokeObjectURL(url);
  };
  return <section className="glass-card" style={panel}>
    <h2>Relatório dos Huperetes</h2>
    <p>Consulta a chamada existente dos Gideões. Confira os registros antes do acompanhamento.</p>
    <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
      <label>Data <input className="form-control" type="date" max={getLocalDateISO()} value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label>Culto <select className="form-control" value={type} onChange={e=>setType(e.target.value)}>
        {['Domingo','EBD','Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Manual'].map(x=><option key={x}>{x}</option>)}
      </select></label>
    </div>
    <p><small>O grupo é o cadastro atual. Em datas antigas, integrantes podem ter mudado de grupo. Não consta na chamada não comprova ausência.</small></p>
    {!ready?<p role="status"><strong>{conflict?'Chamadas divergentes. Confira os registros antes de gerar o relatório.':'Sem chamada válida registrada para o culto selecionado.'}</strong></p>:<>
      <p><strong>{rows.filter(p=>p.present).length} presentes · {rows.filter(p=>!p.present).length} não constam na chamada</strong></p>
      {rows.length?<div>{rows.map((p,i)=><div key={i} style={row}><strong>{p.name}</strong><span>{p.present?'Presente':'Não consta na chamada'}</span></div>)}</div>:<p>Nenhum integrante ativo classificado no grupo.</p>}
      <button className="btn btn-secondary" type="button" onClick={download}>Baixar relatório CSV</button>
    </>}
  </section>;
}
