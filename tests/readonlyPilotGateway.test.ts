import {describe,it,expect} from 'vitest';
import {PILOT_ORIGIN,checkPilotRequest,createPilotGateway,validPilotKey} from '../src/integration/ReadonlyPilotGateway';
describe('isolated pilot transport allowlist',()=>{
 it('accepts only audited paths and methods',()=>{
  for(const [p,m] of [['/auth/v1/token?grant_type=password','POST'],['/auth/v1/user','GET'],['/auth/v1/logout?scope=local','POST'],['/rest/v1/rpc/mp85_original_summary','POST']])expect(()=>checkPilotRequest(PILOT_ORIGIN+p,m)).not.toThrow();
 });
 it('blocks production, other origins, refresh, CRUD, URL parameters and sync',()=>{
  for(const [p,m] of [['/rest/v1/rpc/mp85_real_readonly','POST'],['/rest/v1/mp_entities','GET'],['/rest/v1/mp_entities','PATCH'],['/rest/v1/rpc/mp_sync_push','POST'],['/rest/v1/rpc/mp85_original_summary?x=1','POST'],['/auth/v1/token?grant_type=refresh_token','POST'],['/auth/v1/logout?scope=global','POST'],['/auth/v1/signup','POST'],['/auth/v1/user','PUT']])expect(()=>checkPilotRequest(PILOT_ORIGIN+p,m)).toThrow();
  for(const host of ['https://qaaijdopbuhcfsuvtaew.supabase.co','https://other.example','http://bbhqzjghgcvxftfhdvdy.supabase.co'])expect(()=>checkPilotRequest(host+'/auth/v1/user','GET')).toThrow();
 });
 it('never accepts a secret or legacy JWT as client key',()=>{
  for(const key of [undefined,'','sb_secret_example123456','eyJhbGciOiJIUzI1NiJ9.test.test']){expect(validPilotKey(key)).toBe(false);expect(()=>createPilotGateway(key)).toThrow();}
  expect(validPilotKey('sb_publishable_fixture_browser_only')).toBe(true);
 });
});
