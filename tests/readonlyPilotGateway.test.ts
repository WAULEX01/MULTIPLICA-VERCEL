import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest';
const mock=vi.hoisted(()=>({signInWithPassword:vi.fn(),getUser:vi.fn(),signOut:vi.fn(),rpc:vi.fn()}));
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({auth:mock,rpc:mock.rpc})}));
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

describe('pilot lifecycle without network or real credentials',()=>{
 const user={id:'fixture-user',is_anonymous:false};
 const credentials={email:'fixture@invalid.example',password:'synthetic-only'};
 const summary={mode:'real-copy-summary-read-only',source:'homologacao',asOf:'2026-12-16T12:00:00Z',revision:1,records:2,activeMembers:1,departments:1,recordedCalls:1,callsWithoutDepartment:0,events:0,nominalAbsences:null,pastoralRisk:null,contacts:null};
 const session=()=>({data:{user,session:{access_token:'fixture-token',expires_at:Math.floor(Date.now()/1000)+3600}},error:null});
 const gateway=()=>createPilotGateway('sb_publishable_fixture_browser_only');
 function deferred<T>(){let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};}
 beforeEach(()=>{
  vi.resetAllMocks();
  mock.signInWithPassword.mockImplementation(async()=>session());
  mock.getUser.mockResolvedValue({data:{user},error:null});
  mock.rpc.mockResolvedValue({data:summary,error:null});
  mock.signOut.mockResolvedValue({error:null});
 });
 afterEach(()=>vi.useRealTimers());
 it('only queries the summary after matching verified identity and logs out locally',async()=>{
  const g=gateway();
  expect(await g.login(credentials.email,credentials.password)).toEqual(summary);
  expect(mock.getUser).toHaveBeenCalledWith('fixture-token');
  expect(mock.rpc).toHaveBeenCalledTimes(1);
  expect(mock.rpc).toHaveBeenCalledWith('mp85_original_summary');
  await g.close();
  expect(mock.signOut).toHaveBeenCalledWith({scope:'local'});
  expect(g.expiresAt()).toBe(0);
  await expect(g.refresh()).rejects.toThrow();
  expect(mock.rpc).toHaveBeenCalledTimes(1);
 });
 it('blocks simultaneous login and refresh without replacing the first session',async()=>{
  const d=deferred<ReturnType<typeof session>>();
  mock.signInWithPassword.mockReturnValueOnce(d.promise);
  const g=gateway(), first=g.login(credentials.email,credentials.password);
  await expect(g.login(credentials.email,credentials.password)).rejects.toThrow('PILOT_LOGIN_STATE');
  await expect(g.refresh()).rejects.toThrow('PILOT_REQUEST_IN_PROGRESS');
  expect(mock.signInWithPassword).toHaveBeenCalledTimes(1);
  expect(mock.rpc).not.toHaveBeenCalled();
  d.resolve(session());
  expect(await first).toEqual(summary);
  await g.close();
 });
 it('never queries the summary when login completes after cancellation',async()=>{
  const d=deferred<ReturnType<typeof session>>();
  mock.signInWithPassword.mockReturnValueOnce(d.promise);
  const g=gateway(), first=g.login(credentials.email,credentials.password);
  await g.close();
  d.resolve(session());
  await expect(first).rejects.toThrow('PILOT_ACCESS_UNAVAILABLE');
  expect(mock.getUser).not.toHaveBeenCalled();
  expect(mock.rpc).not.toHaveBeenCalled();
  expect(g.expiresAt()).toBe(0);
  expect(mock.signOut).toHaveBeenLastCalledWith({scope:'local'});
 });
 it('denies identity mismatch and never accepts a nominal payload',async()=>{
  const g=gateway();
  mock.getUser.mockResolvedValueOnce({data:{user:{id:'different-fixture'}},error:null});
  await expect(g.login(credentials.email,credentials.password)).rejects.toThrow();
  expect(mock.rpc).not.toHaveBeenCalled();
  const h=gateway();
  mock.rpc.mockResolvedValueOnce({data:{...summary,people:[{name:'synthetic'}]},error:null});
  await expect(h.login(credentials.email,credentials.password)).rejects.toThrow();
  expect(h.expiresAt()).toBe(0);
 });
 it('discards a pending response after expiry and does not return cached data',async()=>{
  vi.useFakeTimers();
  const g=gateway();
  await g.login(credentials.email,credentials.password);
  const d=deferred<{data:typeof summary,error:null}>();
  mock.rpc.mockReturnValueOnce(d.promise);
  const started=g.refresh();
  await Promise.resolve();
  expect(mock.rpc).toHaveBeenCalledTimes(2);
  await expect(g.refresh()).rejects.toThrow('PILOT_REQUEST_IN_PROGRESS');
  expect(mock.rpc).toHaveBeenCalledTimes(2);
  vi.setSystemTime(g.expiresAt()+1);
  d.resolve({data:summary,error:null});
  await expect(started).rejects.toThrow();
  expect(g.expiresAt()).toBe(0);
 });
 it('does not re-enable an expired session even when remote logout fails',async()=>{
  vi.useFakeTimers();
  const g=gateway();
  await g.login(credentials.email,credentials.password);
  vi.setSystemTime(g.expiresAt()+1);
  mock.signOut.mockRejectedValueOnce(new Error('offline'));
  await expect(g.refresh()).rejects.toThrow();
  expect(g.expiresAt()).toBe(0);
  expect(mock.rpc).toHaveBeenCalledTimes(1);
  await expect(g.login(credentials.email,credentials.password)).rejects.toThrow('PILOT_LOGIN_STATE');
 });
});
