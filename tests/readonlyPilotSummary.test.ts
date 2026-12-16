import {describe,it,expect} from 'vitest';
import {parsePilotSummary} from '../src/integration/ReadonlyPilotSummary';
const valid=()=>({mode:'real-copy-summary-read-only',source:'homologacao',asOf:'2026-12-16T13:00:00Z',revision:2,records:4,activeMembers:3,departments:2,recordedCalls:5,callsWithoutDepartment:1,events:0,nominalAbsences:null,pastoralRisk:null,contacts:null});
describe('aggregate-only pilot',()=>{
 it('preserves counts, incomplete calls and unknown metrics',()=>{const s=parsePilotSummary(valid());expect(s.callsWithoutDepartment).toBe(1);expect(s.nominalAbsences).toBeNull();expect(Object.isFrozen(s)).toBe(true);});
 it('rejects personal payload, errors, production and synthetic snapshots',()=>{
  for(const x of [null,{}, {...valid(),people:[{name:'Fixture'}]}, {...valid(),password:'fixture'}, {...valid(),mode:'real-copy-read-only'}, {...valid(),source:'production'}, {...valid(),source:'demo'}])expect(()=>parsePilotSummary(x)).toThrow();
 });
 it('rejects false counts and missing fields',()=>{
  for(const x of [{...valid(),activeMembers:5},{...valid(),callsWithoutDepartment:6},{...valid(),records:-1},{...valid(),recordedCalls:1.5},{...valid(),events:'0'},{...valid(),nominalAbsences:0},{...valid(),contacts:undefined},{...valid(),asOf:null}])expect(()=>parsePilotSummary(x)).toThrow();
 });
});
