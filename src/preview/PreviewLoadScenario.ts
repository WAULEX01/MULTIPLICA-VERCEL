import type {AppDatabase,Person,AttendanceRecord} from '../services/db';
export const DEMO_SIZES=[24,600,1200] as const;
export type DemoSize=typeof DEMO_SIZES[number];
export function expandDemoDatabase(base:AppDatabase,size:DemoSize):AppDatabase{
 if(size===24||!base.departments.length)return base;
 const departments=base.departments.filter(d=>!d.deleted);
 if(!departments.length)return base;
 const people=[...base.people];
 const added:Person[]=[];
 for(let i=people.length;i<size;i++){
  const dept=departments[i%departments.length].name;
  added.push({id:'demo-load-'+i,name:'Pessoa fictícia '+String(i+1).padStart(4,'0'),phone:'',department:dept,departments:[{department:dept,role:'Membro'}],role:'Membro',status:i%17===0?'Visitante':'Ativo',startDate:'2026-01-01',createdAt:'2026-01-01'});
 }
 const grouped=new Map<string,Person[]>();
 for(const p of added){if(p.status!=='Ativo')continue;const list=grouped.get(p.department)||[];list.push(p);grouped.set(p.department,list);}
 const attendances:AttendanceRecord[]=base.attendances.map((a,j)=>({...a,presentIds:[...new Set([...a.presentIds,...(grouped.get(a.department)||[]).filter((_,i)=>(i+j)%5!==0).map(p=>p.id)])]}));
 return {...base,people:[...people,...added],attendances};
}
// This is an explicit demo-navigation policy, not production authentication.
export type PreviewProfile='pastor'|'secretaria'|'lider'|'secretario-dep';
export function canOpenDemoView(profile:PreviewProfile,view:string){
 if(profile==='pastor'||profile==='secretaria')return true;
 if(profile==='secretario-dep')return ['inicio','central-cuidados','relatorio-cuidado','radar','tutorial'].includes(view);
 return !['administracao','controle-chamadas','ranking-departamentos'].includes(view);
}
