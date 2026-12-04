// Exclusive local test client. No production storage, URLs or authentication.
import {mkdtemp,readFile,rename,open,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {validateDelta} from './api-local.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const validateActor=v=>{if(!uuid(v))throw Error('Identidade fictícia inválida');return v.toLowerCase();};
export async function newLabQueueDirectory(){return mkdtemp(join(tmpdir(),'mp85-outbox-lab-'));}
function assertDirectory(directory){
 const dir=resolve(directory);
 if(dirname(dir)!==resolve(tmpdir())||!basename(dir).startsWith('mp85-outbox-lab-'))throw Error('Diretório de teste inválido');
 return dir;
}
function validateQueue(data,actor){
 if(!data||data.format!=='mp85-outbox-lab-v1'||data.actor!==actor||!Array.isArray(data.items)||data.items.length>200)throw Error('Fila inválida: não sobrescrever');
 const ids=new Set();
 return data.items.map(item=>{
  const delta=validateDelta(item.delta);
  if(ids.has(delta.operationId)||!['pending','conflict','blocked'].includes(item.status))throw Error('Fila inválida: não sobrescrever');
  ids.add(delta.operationId);
  return {delta,status:item.status};
 });
}
// Each identity has its own queue; a single writer is enforced with an exclusive
// file lock. After a crashed writer, fail closed; no automatic lock deletion.
export async function openLabQueue(directory,identity){
 const dir=assertDirectory(directory),actor=validateActor(identity);
 const path=join(dir,actor+'.json'),lockPath=path+'.lock';
 const lock=await open(lockPath,'wx',0o600);
 let closed=false,failed=false,items,chain=Promise.resolve();
 try{
  try{items=validateQueue(JSON.parse(await readFile(path,'utf8')),actor);}
  catch(e){if(e.code!=='ENOENT')throw e;items=[];}
 }catch(e){await lock.close();await unlink(lockPath);throw e;}
 async function commit(next){
  const temp=path+'.'+randomUUID()+'.tmp';
  try{
   const file=await open(temp,'wx',0o600);
   try{await file.writeFile(JSON.stringify({format:'mp85-outbox-lab-v1',actor,items:next}));await file.sync();}finally{await file.close();}
   await rename(temp,path);
   // On supported systems, persist the directory entry as well.
   const parent=await open(dir,'r');
   try{await parent.sync();}finally{await parent.close();}
   items=next;
  }catch(e){failed=true;try{await unlink(temp);}catch{}throw e;}
 }
 function serial(fn){if(closed)return Promise.reject(Error('Fila fechada'));const result=chain.then(()=>{if(failed)throw Error('Persistência incerta: feche e reabra a fila antes de prosseguir');return fn();});chain=result.catch(()=>{});return result;}
 return {
  list:()=>serial(()=>structuredClone(items)),
  enqueue:delta=>serial(async()=>{
   const d=validateDelta(delta),old=items.find(x=>x.delta.operationId===d.operationId);
   if(old){if(JSON.stringify(old.delta)!==JSON.stringify(d))throw Error('ID reutilizado com conteúdo diferente');return;}
   if(items.length>=200)throw Error('Fila cheia: preserve os itens existentes');
   await commit([...items,{delta:d,status:'pending'}]);
  }),
  retryBlocked:()=>serial(async()=>{
   if(items[0]?.status!=='blocked')return false;
   await commit([{...items[0],status:'pending'},...items.slice(1)]);return true;
  }),
  // No automatic deletion after timeout, conflict, 401, malformed ACK or 5xx.
  // Stop at the first unresolved item; do not reorder subsequent operations.
  flush:({identity:sessionActor,send})=>serial(async()=>{
   if(validateActor(sessionActor)!==actor)throw Error('Sessão não pertence à fila');
   if(typeof send!=='function')throw Error('Transporte inválido');
   let confirmed=0;
   while(items.length){
    const item=items[0];
    if(item.status!=='pending')return {confirmed,remaining:items.length,status:item.status};
    let result;
    try{result=await send(item.delta);}catch{return {confirmed,remaining:items.length,status:'retry'};}
    if(result?.httpStatus===200&&result.body?.status==='ack'&&result.body.operationId===item.delta.operationId&&Number.isSafeInteger(result.body.version)&&result.body.version>=1){
     await commit(items.slice(1));confirmed++;continue;
    }
    if(result?.httpStatus===409&&result.body?.status==='conflict'&&result.body.operationId===item.delta.operationId){
     await commit([{...item,status:'conflict'},...items.slice(1)]);
     return {confirmed,remaining:items.length,status:'conflict'};
    }
    if([400,401,403].includes(result?.httpStatus)){
     await commit([{...item,status:'blocked'},...items.slice(1)]);
     return {confirmed,remaining:items.length,status:'blocked'};
    }
    return {confirmed,remaining:items.length,status:'retry'};
   }
   return {confirmed,remaining:0,status:'complete'};
  }),
  close:async()=>{if(closed)return;closed=true;await chain;await lock.close();await unlink(lockPath);}
 };
}
export function localLabTransport(url,token,timeoutMs=3000){
 const u=new URL(url);
 if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port||u.pathname!=='/lab/presence-delta'||u.username||u.password||u.search||u.hash)throw Error('Destino local inválido');
 if(!/^[0-9a-f]{64}$/.test(token))throw Error('Token de teste inválido');
 return async delta=>{
  const r=await fetch(u,{method:'POST',redirect:'error',signal:AbortSignal.timeout(timeoutMs),headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(delta)});
  let body;try{body=await r.json();}catch{}
  return {httpStatus:r.status,body};
 };
}
