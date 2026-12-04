import type {AppDatabase,UserSession} from '../services/db';
export function buildDemoDeviceAudit(db:AppDatabase,session:UserSession,at=new Date().toISOString()){
 if(session.role!=='Líder'||!session.department)return null;
 const department=session.department;
 const people=db.people.filter(p=>p.department===department||p.departments?.some(d=>d.department===department)).map(p=>({id:p.id,name:p.name,department,status:p.status,role:p.departments?.find(d=>d.department===department)?.role||(p.department===department?p.role:undefined),updatedAt:p.updatedAt,deleted:p.deleted}));
 const ids=new Set(people.map(p=>p.id));
 const attendances=db.attendances.filter(a=>a.department===department).map(a=>({id:a.id,date:a.date,type:a.type,department,presentIds:a.presentIds.filter(id=>ids.has(id)),updatedAt:a.updatedAt,deleted:a.deleted,version:a.version}));
 const actors=new Set([session.personId,session.code].filter(Boolean));
 const activityLogs=(db.activityLogs||[]).filter(a=>actors.has(a.recordedBy)).map(a=>({id:a.id,timestamp:a.timestamp}));
 const pastoralLogs=db.pastoralLogs.filter(a=>ids.has(a.personId)&&actors.has(a.recordedBy)).map(a=>({id:a.id,personId:a.personId,date:a.date,type:a.type}));
 return {format:'multiplica-device-audit-demo-v2',simulation:true,version:'8.5.0',exportedAt:at,department,user:{id:session.personId,role:session.role},sources:{memory:{status:'available',people,attendances,activityLogs,pastoralLogs},deviceStorage:{status:'not-read'},server:{status:'not-read'}},queue:{status:'not-read',pending:null},notice:'Dados da demonstração. Armazenamento real, fila e servidor não consultados. Não usar para restauração.'};
}
