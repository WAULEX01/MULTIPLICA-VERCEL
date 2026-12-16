// Contract for the existing homologation-only read RPC. NOT an AppDatabase,
// not a credential verifier and never imported by the offline demo.
export type PilotPerson={id:string;name:string;department:string;status:string};
export type PilotDepartment={id:string;name:string};
export type PilotCall={id:string;date:string;department:string|null;type:string;presentCount:number};
export type PilotEvent={id:string;date:string;title:string;department:string|null};
export interface ReadonlyPilotProjection{
  readonly mode:'real-copy-read-only';
  readonly source:'homologacao';
  readonly asOf:string|null;
  readonly revision:number;
  readonly people:readonly PilotPerson[];
  readonly departments:readonly PilotDepartment[];
  readonly attendances:readonly PilotCall[];
  readonly events:readonly PilotEvent[];
  readonly unavailable:readonly ['nominalAttendance','contactDetails','birthdates','pastoralCare','missions','audit','responsibilities','sync'];
}
const unavailable=['nominalAttendance','contactDetails','birthdates','pastoralCare','missions','audit','responsibilities','sync'] as const;
function fail():never{throw new Error('INVALID_HOMOLOGATION_PROJECTION');}
function record(value:unknown,keys:readonly string[]):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))return fail();
  const row=value as Record<string,unknown>;
  const own=Object.keys(row);
  if(own.length!==keys.length||keys.some(k=>!Object.hasOwn(row,k)))return fail();
  return row;
}
function str(v:unknown):string{if(typeof v!=='string'||!v.trim())return fail();return v;}
function id(v:unknown):string{
  const s=str(v);
  if(/^(demo-|beta85-lab-)/i.test(s))return fail();
  return s;
}
// Five historical calls in the copy have no department. Preserve unknown, never invent one.
function optionalDepartment(v:unknown):string|null{
  if(v===null)return null;
  if(typeof v!=='string')return fail();
  return v.trim()?v:null;
}
function amount(v:unknown):number{
  if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail();
  return v;
}
function date(v:unknown):string{
  const s=str(v);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return fail();
  const t=Date.parse(s+'T00:00:00.000Z');
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s)return fail();
  return s;
}
function rows<T extends {id:string}>(v:unknown,parse:(item:unknown)=>T):readonly T[]{
  if(!Array.isArray(v))return fail();
  const all=v.map(parse);
  if(new Set(all.map(r=>r.id)).size!==all.length)return fail();
  return Object.freeze(all.map(r=>Object.freeze(r)));
}
/** Called only AFTER an authenticated server RPC. Validation cannot grant access. */
export function parseReadonlyPilotProjection(value:unknown):ReadonlyPilotProjection{
  const x=record(value,['mode','source','asOf','revision','people','departments','attendances','events']);
  if(x.mode!=='real-copy-read-only'||x.source!=='homologacao')return fail();
  const asOf=x.asOf===null?null:str(x.asOf);
  if(asOf!==null&&!Number.isFinite(Date.parse(asOf)))return fail();
  const revision=amount(x.revision);
  const people=rows(x.people,v=>{const r=record(v,['id','name','department','status']);return {id:id(r.id),name:str(r.name),department:str(r.department),status:str(r.status)};});
  const departments=rows(x.departments,v=>{const r=record(v,['id','name']);return {id:id(r.id),name:str(r.name)};});
  const attendances=rows(x.attendances,v=>{const r=record(v,['id','date','department','type','presentCount']);return {id:id(r.id),date:date(r.date),department:optionalDepartment(r.department),type:str(r.type),presentCount:amount(r.presentCount)};});
  const events=rows(x.events,v=>{const r=record(v,['id','date','title','department']);return {id:id(r.id),date:date(r.date),title:str(r.title),department:optionalDepartment(r.department)};});
  if(asOf===null&&(people.length||departments.length||attendances.length||events.length||revision))return fail();
  return Object.freeze({mode:'real-copy-read-only',source:'homologacao',asOf,revision,people,departments,attendances,events,unavailable:Object.freeze(unavailable)});
}
/** No conversion to nominal presence, no unverified zeroes, no mutation or storage. */
export function summarizePilotProjection(p:ReadonlyPilotProjection){
  return Object.freeze({records:p.people.length,activeMembers:p.people.filter(x=>x.status==='Ativo').length,departments:p.departments.length,recordedCalls:p.attendances.length,callsWithoutDepartment:p.attendances.filter(x=>x.department===null).length,events:p.events.length,nominalAbsences:null,pastoralRisk:null,contacts:null});
}
export type PilotReadState={kind:'ready';projection:ReadonlyPilotProjection}|{kind:'unavailable'};
/** Transport must call the protected RPC using the verified user's access token.
 * No demo fallback, no retries, no logging of payload, no stale result on failure.
 * Caller must clear old state on sign-out/refresh and discard canceled responses.
 */
export async function readPilotProjection(authenticatedRead:()=>Promise<unknown>):Promise<PilotReadState>{
  try{return {kind:'ready',projection:parseReadonlyPilotProjection(await authenticatedRead())};}
  catch{return {kind:'unavailable'};}
}
