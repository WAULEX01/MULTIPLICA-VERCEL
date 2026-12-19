import {personInDepartment, type AppDatabase, type UserSession} from '../services/db';
import {getCachedRadarAttendanceIndex} from '../utils/radarAttendanceIndex';

export function radarSummary(db:AppDatabase, dept:string, asOf:string) {
  const index=getCachedRadarAttendanceIndex(db.attendances.filter(a=>!a.deleted && a.date<=asOf),asOf);
  return db.people.filter(p=>!p.deleted && p.status==='Ativo' && (!dept || personInDepartment(p,dept)))
    .map(p=>({p,n:index.calculateAbsences(p.id,dept||p.department,p.startDate||asOf),last:index.lastPresence(p.id,dept||p.department)}))
    .filter(x=>x.n>0);
}

export function weeklyBadge(db:AppDatabase|null,session:UserSession|null,asOf:string) {
  if (!db || !session || !['Pastor','Pastor Admin','Secretaria Geral','Líder'].includes(session.role)) return 0;
  if (session.role==='Líder' && !session.department) return 0;
  return radarSummary(db,session.department||'',asOf).length;
}
