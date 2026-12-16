import type {AppDatabase} from '../services/db';
import {createRadarAttendanceIndex} from '../utils/radarAttendanceIndex';
import {executiveWeek,inspectDemoIntegrity} from './PreviewExecutiveMetrics';
import {latestDemoService} from './PreviewDepartmentFollowup';

export type DemoMeasurement={label:string;ms:number;result:number};
export function measureDemoProcessing(db:AppDatabase,asOf:string,clock=()=>performance.now()):DemoMeasurement[]{
 const sample=(label:string,run:()=>number)=>{
  const start=clock(),result=run(),ms=Math.max(0,clock()-start);
  return {label,ms,result};
 };
 const latest=latestDemoService(db,asOf);
 return [
  sample('Radar: índice e alertas',()=>{
   const index=createRadarAttendanceIndex(db.attendances.filter(a=>!a.deleted&&a.date<=asOf),asOf);
   return db.people.filter(p=>!p.deleted&&p.status==='Ativo'&&index.calculateAbsences(p.id,p.department,p.startDate||asOf)>0).length;
  }),
  sample('Relatório executivo semanal',()=>executiveWeek(db,latest.date,asOf).completed),
  sample('Integridade de cadastros e chamadas',()=>inspectDemoIntegrity(db).reduce((n,row)=>n+row.items.length,0)),
 ];
}
