import type { AppDatabase } from '../services/db';
import { officialDates, officialType } from './PreviewDepartmentFollowup';

const shift=(date:string,n:number)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export function executiveWeek(db:AppDatabase,reference:string,asOf:string){
 const weekday=new Date(reference+'T12:00:00Z').getUTCDay();
 const start=shift(reference,-((weekday+6)%7)),end=shift(start,6);
 const cutoff=end<asOf?end:shift(asOf,-1);
 const official=officialDates(start,cutoff);
 const departments=db.departments.filter(d=>!d.deleted);
 const active=db.attendances.filter(a=>!a.deleted&&a.date>=start&&a.date<=end&&a.date<=asOf);
 const rows=departments.map(d=>{
  const own=active.filter(a=>a.department===d.name);
  const missing=official.filter(date=>!own.some(a=>a.date===date&&a.type===officialType(date)));
  const extras=new Set(own.filter(a=>a.type!==officialType(a.date)).map(a=>a.date+'|'+a.type)).size;
  const newRecords=db.people.filter(p=>!p.deleted&&p.department===d.name&&(p.createdAt||p.startDate||'').slice(0,10)>=start&&(p.createdAt||p.startDate||'').slice(0,10)<=end&&(p.createdAt||p.startDate||'').slice(0,10)<=asOf).length;
  return {id:d.id,name:d.name,expected:official.length,completed:official.length-missing.length,missing,extras,newRecords};
 }).sort((a,b)=>b.missing.length-a.missing.length||a.name.localeCompare(b.name,'pt-BR'));
 return {start,end,official,rows,expected:official.length*departments.length,completed:rows.reduce((n,r)=>n+r.completed,0),extras:rows.reduce((n,r)=>n+r.extras,0),newRecords:rows.reduce((n,r)=>n+r.newRecords,0)};
}
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g,' ');
export function inspectDemoIntegrity(db:AppDatabase){
 const people=db.people.filter(p=>!p.deleted&&p.status==='Ativo');
 const deptNames=new Set(db.departments.filter(d=>!d.deleted).map(d=>d.name));
 const allPersonIds=new Set(db.people.map(p=>p.id));
 const names=new Map<string,string[]>();
 const phones=new Map<string,string[]>();
 for(const p of people){
  const name=norm(p.name||'');
  if(name)names.set(name,[...(names.get(name)||[]),p.name]);
  const phone=(p.phone||'').replace(/\D/g,'').replace(/^55(?=\d{10,11}$)/,'');
  if(phone.length>=10)phones.set(phone,[...(phones.get(phone)||[]),p.name]);
 }
 const calls=new Map<string,Set<string>>();
 const invalidRefs:string[]=[];
 for(const a of db.attendances.filter(a=>!a.deleted)){
  const key=a.date+' · '+a.department+' · '+a.type;
  const signatures=calls.get(key)||new Set<string>();
  signatures.add(JSON.stringify([...new Set(a.presentIds||[])].sort()));
  calls.set(key,signatures);
  if((a.presentIds||[]).some(id=>!allPersonIds.has(id)))invalidRefs.push(key);
 }
 return [
 {id:'contact',title:'Cadastros sem telefone',description:'Pessoas ativas sem número informado. Não significa cadastro inválido.',items:people.filter(p=>!(p.phone||'').replace(/\D/g,'')).map(p=>p.name+' · '+p.department)},
 {id:'names',title:'Possíveis homônimos',description:'Nomes iguais exigem conferência humana; nunca mesclar automaticamente.',items:[...names.values()].filter(a=>a.length>1).map(a=>a.join(' / '))},
 {id:'phones',title:'Telefones compartilhados',description:'Pode ser um contato familiar legítimo.',items:[...phones.values()].filter(a=>a.length>1).map(a=>a.join(' / '))},
 {id:'department',title:'Departamento principal não localizado',description:'Verifique o vínculo antes de corrigir.',items:people.filter(p=>!deptNames.has(p.department)).map(p=>p.name+' · '+p.department)},
 {id:'calls',title:'Chamadas com presenças divergentes',description:'Mesma data, departamento e tipo com listas diferentes.',items:[...calls].filter(([,v])=>v.size>1).map(([k])=>k)},
 {id:'references',title:'Chamadas com referência desconhecida',description:'Identificadores não encontrados no conjunto disponível.',items:[...new Set(invalidRefs)]},
 ];
}
