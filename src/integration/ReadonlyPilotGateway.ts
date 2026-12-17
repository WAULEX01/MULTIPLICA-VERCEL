import {createClient} from '@supabase/supabase-js';
import {parsePilotSummary} from './ReadonlyPilotSummary';
import type {PilotSummary} from './ReadonlyPilotSummary';
export type {PilotSummary} from './ReadonlyPilotSummary';

// Exact isolated database; there is no configurable URL or production fallback.
export const PILOT_ORIGIN='https://bbhqzjghgcvxftfhdvdy.supabase.co';
export const PILOT_MAX_SESSION_MS=10*60_000;
export type PilotGateway={login:(email:string,password:string)=>Promise<PilotSummary>;refresh:()=>Promise<PilotSummary>;close:()=>Promise<void>;expiresAt:()=>number};

export function validPilotKey(key:unknown):key is string{
 return typeof key==='string'&&/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(key);
}
// Deny all endpoints except the password auth, user verification, current session
// logout and the audited read-only function. No table CRUD, refresh or realtime.
export function checkPilotRequest(url:string,method:string){
 const u=new URL(url);
 if(u.origin!==PILOT_ORIGIN||u.username||u.password||u.hash)throw new Error('PILOT_NETWORK_DENIED');
 const exact=(path:string,verb:string,search:string)=>u.pathname===path&&method.toUpperCase()===verb&&u.search===search;
 if(!(
  exact('/auth/v1/token','POST','?grant_type=password')||
  exact('/auth/v1/user','GET','')||
  exact('/auth/v1/logout','POST','?scope=local')||
  exact('/rest/v1/rpc/mp85_original_summary','POST','')
 ))throw new Error('PILOT_NETWORK_DENIED');
}
export function createPilotGateway(publishableKey:unknown):PilotGateway{
 if(!validPilotKey(publishableKey))throw new Error('PILOT_NOT_CONFIGURED');
 const restrictedFetch:typeof fetch=async(input,init)=>{
  const url=input instanceof Request?input.url:String(input);
  const method=init?.method??(input instanceof Request?input.method:'GET');
  checkPilotRequest(url,method);
  // Restrict network even when the SDK internally attempts another operation.
  const timeout=AbortSignal.timeout(15000);
  const requestSignal=init?.signal??(input instanceof Request?input.signal:undefined);
  return fetch(input,{...init,signal:requestSignal?AbortSignal.any([requestSignal,timeout]):timeout,cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
 };
 const client=createClient(PILOT_ORIGIN,publishableKey,{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'mp85-original-isolated-pilot'},
  global:{fetch:restrictedFetch},
 });
 let closed=false,loginStarted=false,pending=false,expires=0,personId='',token='';
 function ensureOpen(){if(closed||!token||!personId||Date.now()>=expires)throw new Error('PILOT_SESSION_EXPIRED');}
 async function close(){
  closed=true;token='';personId='';expires=0;
  // Close this pilot session only. Failure never retains a usable local gateway.
  try{await client.auth.signOut({scope:'local'});}catch{/* local session inaccessible */}
 }
 async function read():Promise<PilotSummary>{
  ensureOpen();
  const {data:userData,error:userError}=await client.auth.getUser(token);
  ensureOpen();
  if(userError||!userData.user||userData.user.id!==personId)throw new Error('PILOT_IDENTITY_DENIED');
  // Server enforces the existing preview allowlist on EVERY projection request.
  const {data,error}=await client.rpc('mp85_original_summary');
  ensureOpen();
  if(error)throw new Error('PILOT_READ_DENIED');
  // The server returns counts only. Reject a nominal snapshot, even if valid.
  return parsePilotSummary(data);
 }
 return {
  async login(email,password){
   if(closed||loginStarted)throw new Error('PILOT_LOGIN_STATE');
   // Claim the gateway before awaiting auth; double submit cannot replace identity.
   loginStarted=true;pending=true;
   try{
    const {data,error}=await client.auth.signInWithPassword({email:email.trim(),password});
    if(closed||error||!data.session||!data.user||!data.session.expires_at||data.user.is_anonymous)throw new Error('PILOT_LOGIN_DENIED');
    token=data.session.access_token;personId=data.user.id;
    expires=Math.min(Date.now()+PILOT_MAX_SESSION_MS,data.session.expires_at*1000-10000);
    return await read();
   }catch{await close();throw new Error('PILOT_ACCESS_UNAVAILABLE');}
   finally{pending=false;}
  },
  async refresh(){
   if(pending)throw new Error('PILOT_REQUEST_IN_PROGRESS');
   pending=true;
   try{return await read();}catch{await close();throw new Error('PILOT_ACCESS_UNAVAILABLE');}
   finally{pending=false;}
  },
  close,expiresAt:()=>expires,
 };
}
