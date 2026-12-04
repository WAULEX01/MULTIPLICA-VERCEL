import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLabRecovery} from './recuperacao-local.mjs';
const identity='ficticio';
const send=async()=>{};
const result=(status,confirmed=0,remaining=1)=>({status,confirmed,remaining});
test('recupera falha temporária com espera progressiva e confirmações acumuladas',async()=>{
 let attempts=0;const delays=[];
 const c=createLabRecovery({identity,send,queue:{flush:async()=>++attempts===1?result('retry',1,1):result('complete',1,0)},wait:async d=>{delays.push(d);},now:()=> '2026-12-04T00:00:00Z'});
 const final=await c.run();assert.equal(final.status,'complete');assert.equal(final.confirmed,2);assert.equal(final.attempts,2);assert.deepEqual(delays,[1000]);assert.equal(final.remaining,0);
});
test('limita tentativas e não descarta pendências',async()=>{
 const delays=[];const c=createLabRecovery({identity,send,queue:{flush:async()=>result('retry')},wait:async d=>{delays.push(d);}});
 const final=await c.run();assert.equal(final.status,'retry_exhausted');assert.equal(final.attempts,4);assert.equal(final.remaining,1);assert.deepEqual(delays,[1000,2000,4000]);
});
test('não repete conflitos, sessões bloqueadas ou falhas de armazenamento',async()=>{
 for(const status of ['conflict','blocked']){
  const c=createLabRecovery({identity,send,queue:{flush:async()=>result(status)},wait:async()=>{throw Error('Não deveria repetir');}});
  const final=await c.run();assert.equal(final.status,status);assert.equal(final.attempts,1);
 }
 const c=createLabRecovery({identity,send,queue:{flush:async()=>{throw Error('Armazenamento');}}});assert.equal((await c.run()).status,'storage_or_session_error');
});
test('deduplica gatilhos simultâneos e interrompe após parada solicitada',async()=>{
 let release;let attempts=0;
 const c=createLabRecovery({identity,send,queue:{flush:async()=>{attempts++;return result('retry');}},wait:()=>new Promise(r=>{release=r;})});
 const first=c.run(),second=c.run();assert.equal(first,second);
 await Promise.resolve();assert.equal(c.diagnostics().status,'waiting');c.stop();release();
 assert.equal((await first).status,'stopped');assert.equal(attempts,1);
});
