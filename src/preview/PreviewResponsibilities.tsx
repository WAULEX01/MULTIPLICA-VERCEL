import { useState } from 'react';
import type { AppDatabase, UserSession } from '../services/db';
import { personInDepartment } from '../services/db';
import { canReviewCalls } from './PreviewDepartmentFollowup';

export const RESPONSIBILITY_ROLES=['Líder principal','1º secretário','2º secretário'] as const;
export type ResponsibilityRole=typeof RESPONSIBILITY_ROLES[number];
export type DemoResponsibilities=Record<string,Partial<Record<ResponsibilityRole,string>>>;
export function resolveResponsible(db:AppDatabase,assignments:DemoResponsibilities,departmentId:string,role:ResponsibilityRole){
 const dept=db.departments.find(d=>!d.deleted&&d.id===departmentId);
 const id=assignments[departmentId]?.[role];
 return dept&&id?db.people.find(p=>p.id===id&&!p.deleted&&p.status==='Ativo'&&personInDepartment(p,dept.name)):undefined;
}
export function DemoResponsibilityEditor({db,session,assignments,onChange}:{db:AppDatabase;session:UserSession;assignments:DemoResponsibilities;onChange:(next:DemoResponsibilities)=>void}){
 const [department,setDepartment]=useState(db.departments.find(d=>!d.deleted)?.id||'');
 if(!canReviewCalls(session))return null;
 const dept=db.departments.find(d=>!d.deleted&&d.id===department);
 const candidates=dept?db.people.filter(p=>!p.deleted&&p.status==='Ativo'&&personInDepartment(p,dept.name)).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')):[];
 const current=assignments[department]||{};
 const change=(role:ResponsibilityRole,id:string)=>{
  if(!dept||id&&!candidates.some(p=>p.id===id)||id&&RESPONSIBILITY_ROLES.some(r=>r!==role&&current[r]===id))return;
  onChange({...assignments,[department]:{...current,[role]:id}});
 };
 return <div className="glass-card" style={{padding:16,marginBottom:12}}><span className="mp85-eyebrow">LIDERANÇA DEPARTAMENTAL</span><h2>Responsáveis</h2><p>Vincule três pessoas distintas do departamento. Esta configuração é apenas de demonstração e não concede permissões.</p><label>Departamento <select value={department} onChange={e=>setDepartment(e.target.value)}>{db.departments.filter(d=>!d.deleted).map(d=><option value={d.id} key={d.id}>{d.name}</option>)}</select></label>{RESPONSIBILITY_ROLES.map(role=>{const person=resolveResponsible(db,assignments,department,role);return <div key={role} style={{display:'grid',gap:6,padding:'12px 0',borderBottom:'1px solid #e6d8ee'}}><label>{role}<select value={person?.id||''} onChange={e=>change(role,e.target.value)}><option value="">Não vinculado</option>{candidates.filter(p=>!RESPONSIBILITY_ROLES.some(r=>r!==role&&current[r]===p.id)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><small>{person?'Telefone: '+(person.phone||'Não cadastrado (teste)'):'Sem responsável selecionado'}</small></div>})}<p><small>Alterações ficam em memória e desaparecem ao recarregar. Nenhum telefone real foi importado.</small></p></div>;
}
