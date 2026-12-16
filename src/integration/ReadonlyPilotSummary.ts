// Aggregate-only contract. Never accept raw personal rows or a fallback snapshot.
export interface PilotSummary {
 readonly mode:'real-copy-summary-read-only';
 readonly source:'homologacao';
 readonly asOf:string|null;
 readonly revision:number;
 readonly records:number;
 readonly activeMembers:number;
 readonly departments:number;
 readonly recordedCalls:number;
 readonly callsWithoutDepartment:number;
 readonly events:number;
 readonly nominalAbsences:null;
 readonly pastoralRisk:null;
 readonly contacts:null;
}
export function parsePilotSummary(value:unknown):PilotSummary {
 const invalid=():never=>{throw new Error('INVALID_HOMOLOGATION_SUMMARY');};
 if(!value||typeof value!=='object'||Array.isArray(value))return invalid();
 const row=value as Record<string,unknown>;
 const counts=['revision','records','activeMembers','departments','recordedCalls','callsWithoutDepartment','events'] as const;
 const keys=['mode','source','asOf',...counts,'nominalAbsences','pastoralRisk','contacts'];
 if(Object.keys(row).length!==keys.length||keys.some(k=>!Object.hasOwn(row,k)))return invalid();
 if(row.mode!=='real-copy-summary-read-only'||row.source!=='homologacao')return invalid();
 if(row.asOf!==null&&(typeof row.asOf!=='string'||!Number.isFinite(Date.parse(row.asOf))))return invalid();
 for(const k of counts)if(typeof row[k]!=='number'||!Number.isSafeInteger(row[k])||(row[k] as number)<0)return invalid();
 if((row.activeMembers as number)>(row.records as number)||(row.callsWithoutDepartment as number)>(row.recordedCalls as number))return invalid();
 if(row.asOf===null&&counts.some(k=>row[k]!==0))return invalid();
 if(row.nominalAbsences!==null||row.pastoralRisk!==null||row.contacts!==null)return invalid();
 return Object.freeze({...row}) as unknown as PilotSummary;
}
