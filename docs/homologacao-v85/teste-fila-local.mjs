import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rm,writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {newLabQueueDirectory,openLabQueue,localLabTransport} from './fila-local.mjs';
import {createLabServer,issueLabToken} from './api-local.mjs';
const actor='00000000-0000-0000-0000-000000000003',other='00000000-0000-0000-0000-000000000001';
const delta={operationId:'50000000-0000-0000-0000-000000000006',callId:'30000000-0000-0000-0000-000000000001',baseVersion:1,add:['20000000-0000-0000-0000-000000000001'],remove:[]};
const next={...delta,operationId:'50000000-0000-0000-0000-000000000007'};
const ack=d=>({httpStatus:200,body:{status:'ack',operationId:d.operationId,version:2}});
async function fixture(t){
 const dir=await newLabQueueDirectory();let queue=await openLabQueue(dir,actor);
 t.after(async()=>{await queue.close();await rm(dir,{recursive:true,force:true});});
 return {dir,get q(){return queue;},async reopen(){await queue.close();queue=await openLabQueue(dir,actor);}};
}
test('grava antes de enviar, recupera após fechar e preserva fila sem confirmação',async t=>{
 const f=await fixture(t);await f.q.enqueue(delta);await f.q.enqueue(next);
 await f.reopen();assert.equal((await f.q.list()).length,2);
 let r=await f.q.flush({identity:actor,send:async()=>{throw Error('offline');}});assert.equal(r.status,'retry');
 await f.reopen();assert.equal((await f.q.list()).length,2);
 r=await f.q.flush({identity:actor,send:async()=>ack(next)});assert.equal(r.remaining,2);
 r=await f.q.flush({identity:actor,send:async d=>d.operationId===delta.operationId?ack(d):{httpStatus:503}});assert.equal(r.confirmed,1);
 await f.reopen();assert.deepEqual((await f.q.list()).map(x=>x.delta.operationId),[next.operationId]);
});
test('identidade, duplicidade, bloqueio de sessão e conflitos',async t=>{
 const f=await fixture(t);await f.q.enqueue(delta);await f.q.enqueue(delta);assert.equal((await f.q.list()).length,1);
 await assert.rejects(f.q.enqueue({...delta,baseVersion:2}));
 await assert.rejects(f.q.flush({identity:other,send:ack}));
 await assert.rejects(openLabQueue(f.dir,actor));
 const q2=await openLabQueue(f.dir,other);try{assert.equal((await q2.list()).length,0);}finally{await q2.close();}
 let r=await f.q.flush({identity:actor,send:async()=>({httpStatus:401})});assert.equal(r.status,'blocked');
 await f.reopen();assert.equal((await f.q.list())[0].status,'blocked');assert.equal(await f.q.retryBlocked(),true);
 r=await f.q.flush({identity:actor,send:async d=>({httpStatus:409,body:{status:'conflict',operationId:d.operationId}})});assert.equal(r.status,'conflict');
 await f.reopen();assert.equal((await f.q.list())[0].status,'conflict');assert.equal(await f.q.retryBlocked(),false);
});
test('arquivo corrompido não é substituído por fila vazia',async t=>{
 const f=await fixture(t);await f.q.close();const path=join(f.dir,actor+'.json');await writeFile(path,'{invalido');
 await assert.rejects(openLabQueue(f.dir,actor));assert.equal(await readFile(path,'utf8'),'{invalido');
});
test('HTTP real com servidor controlado: perda de confirmação e reenvio idempotente',async t=>{
 const f=await fixture(t),sessions=new Map(),token=issueLabToken(sessions,actor),applied=new Set();
 let lose=true;
 const server=createLabServer({sessions,apply:async(a,d)=>{assert.equal(a,actor);const replayed=applied.has(d.operationId);applied.add(d.operationId);if(lose){lose=false;throw Error('confirmação perdida');}return {status:'ack',version:2,replayed};}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const send=localLabTransport('http://127.0.0.1:'+server.address().port+'/lab/presence-delta',token);
 await f.q.enqueue(delta);let r=await f.q.flush({identity:actor,send});assert.equal(r.status,'retry');assert.equal(applied.size,1);
 await f.reopen();r=await f.q.flush({identity:actor,send});assert.equal(r.status,'complete');assert.equal(applied.size,1);
 await f.reopen();assert.equal((await f.q.list()).length,0);
 assert.throws(()=>localLabTransport('https://multiplicaplus.com.br/lab/presence-delta',token));
});
