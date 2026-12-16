import {describe,it,expect} from 'vitest';
import {parseReadonlyPilotProjection,summarizePilotProjection,readPilotProjection} from '../src/integration/ReadonlyPilotProjection';
const fixture=()=>({mode:'real-copy-read-only',source:'homologacao',asOf:'2026-12-16T12:00:00Z',revision:1,people:[{id:'fixture-p1',name:'Exemplo',department:'Depto teste',status:'Ativo'}],departments:[{id:'fixture-d1',name:'Depto teste'}],attendances:[{id:'fixture-a1',date:'2026-12-13',department:'Depto teste',type:'Domingo',presentCount:0}],events:[{id:'fixture-e1',date:'2026-12-18',title:'Evento teste',department:null}]});
describe('isolated real-copy RPC projection (synthetic fixtures only)',()=>{
 it('reports partial capabilities and does not infer absences from recorded totals',()=>{
  const p=parseReadonlyPilotProjection(fixture());
  expect(p.attendances[0].presentCount).toBe(0);
  expect(p.attendances[0]).not.toHaveProperty('presentIds');
  expect(p.unavailable).toContain('nominalAttendance');
  expect(summarizePilotProjection(p)).toMatchObject({activeMembers:1,recordedCalls:1,nominalAbsences:null,pastoralRisk:null,contacts:null});
 });
 it('rejects demo, production and incomplete envelopes',()=>{
  expect(()=>parseReadonlyPilotProjection({...fixture(),mode:'demo'})).toThrow();
  expect(()=>parseReadonlyPilotProjection({...fixture(),source:'production'})).toThrow();
  expect(()=>parseReadonlyPilotProjection({...fixture(),attendances:undefined})).toThrow();
  expect(()=>parseReadonlyPilotProjection({...fixture(),asOf:null})).toThrow();
 });
 it('rejects leaked secret fields and synthetic identifiers instead of displaying them',()=>{
  let f=fixture();
  expect(()=>parseReadonlyPilotProjection({...f,people:[{...f.people[0],password:'test secret'}]})).toThrow();
  expect(()=>parseReadonlyPilotProjection({...f,people:[{...f.people[0],id:'demo-person-1'}]})).toThrow();
  expect(()=>parseReadonlyPilotProjection({...f,people:[{...f.people[0],id:'beta85-lab-fixture'}]})).toThrow();
 });
 it('rejects duplicates, missing or invalid counts, and invalid dates',()=>{
  const f=fixture();
  expect(()=>parseReadonlyPilotProjection({...f,people:[...f.people,...f.people]})).toThrow();
  for(const presentCount of [null,-1,NaN,1.5,'0'])expect(()=>parseReadonlyPilotProjection({...f,attendances:[{...f.attendances[0],presentCount}]})).toThrow();
  expect(()=>parseReadonlyPilotProjection({...f,attendances:[{...f.attendances[0],date:'2026-02-30'}]})).toThrow();
 });
 it('marks a rejected read unavailable and never falls back to demo records',async()=>{
  expect(await readPilotProjection(async()=>{throw new Error('403');})).toEqual({kind:'unavailable'});
  expect(await readPilotProjection(async()=>null)).toEqual({kind:'unavailable'});
  expect((await readPilotProjection(async()=>fixture())).kind).toBe('ready');
 });
 it('preserves calls without department without treating them as absences',()=>{
  const f=fixture();
  for(const department of [null,'','  ']){
   const p=parseReadonlyPilotProjection({...f,attendances:[{...f.attendances[0],department}]});
   expect(p.attendances[0].department).toBeNull();
   expect(summarizePilotProjection(p)).toMatchObject({recordedCalls:1,callsWithoutDepartment:1,nominalAbsences:null});
  }
 });
 it('distinguishes empty valid datasets from unavailable reads',()=>{
  const p=parseReadonlyPilotProjection({...fixture(),revision:0,asOf:null,people:[],departments:[],attendances:[],events:[]});
  expect(summarizePilotProjection(p)).toMatchObject({records:0,nominalAbsences:null});
  expect(Object.isFrozen(p.people)).toBe(true);
 });
});
