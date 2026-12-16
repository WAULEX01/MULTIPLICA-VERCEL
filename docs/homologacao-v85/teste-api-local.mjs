import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLabServer,issueLabToken,validateDelta,dockerLabAdapter} from './api-local.mjs';
const actor='00000000-0000-0000-0000-000000000003', other='00000000-0000-0000-0000-000000000001';
const call='30000000-0000-0000-0000-000000000001', person='20000000-0000-0000-0000-000000000001';
const delta={operationId:'50000000-0000-0000-0000-000000000006',callId:call,baseVersion:1,add:[person],remove:[]};
async function fixture(t,apply){
 const sessions=new Map(), token=issueLabToken(sessions,actor), second=issueLabToken(sessions,other);
 const server=createLabServer({sessions,apply});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const url='http://127.0.0.1:'+server.address().port+'/lab/presence-delta';
 const send=(body=delta,auth=token,extra={})=>fetch(url,{method:'POST',headers:{'content-type':'application/json',...(auth?{authorization:'Bearer '+auth}:{}),...extra},body:JSON.stringify(body)});
 return {send,token,second};
}
test('autenticação local e autor derivado exclusivamente da sessão',async t=>{
 const calls=[];const f=await fixture(t,async(a,d)=>{calls.push([a,d]);return {status:'ack',version:2};});
 assert.equal((await f.send(delta,'')).status,401);
 assert.equal((await f.send({...delta,actorId:other})).status,400);
 assert.equal((await f.send(delta,f.token,{origin:'https://exemplo.test'})).status,403);
 assert.equal(calls.length,0);
 assert.equal((await f.send()).status,200);
 assert.equal((await f.send(delta,f.second)).status,200);
 assert.deepEqual(calls.map(x=>x[0]),[actor,other]);
});
test('sem ACK em conflito ou falha do adaptador',async t=>{
 let mode='conflict';const f=await fixture(t,async()=>{if(mode==='failure')throw Error('interno');return {status:mode,version:3};});
 let r=await f.send();assert.equal(r.status,409);assert.equal((await r.json()).status,'conflict');
 mode='failure';r=await f.send();assert.equal(r.status,503);assert.equal((await r.json()).status,'error');
 mode='invalid';assert.equal((await f.send()).status,503);
});
test('valida formato, limites e deltas incompatíveis',()=>{
 assert.deepEqual(validateDelta({...delta,add:[person,person]}).add,[person]);
 for(const bad of [{...delta,baseVersion:-1},{...delta,baseVersion:1.1},{...delta,callId:"'"},{...delta,remove:[person]},{...delta,add:Array(1201).fill(person)},{...delta,unknown:1}])assert.throws(()=>validateDelta(bad));
 assert.throws(()=>dockerLabAdapter('official'));
});
// Real PostgreSQL test is opt-in, only the fresh container ID passed by the shell runner.
test('HTTP + PostgreSQL real: reenvio, escopo e conflito',{skip:!process.env.MP85_FRESH_CONTAINER},async t=>{
 const f=await fixture(t,dockerLabAdapter(process.env.MP85_FRESH_CONTAINER));
 // After the SQL suite, call A is deleted and B has two presences. Use B.
 const b={...delta,callId:'30000000-0000-0000-0000-000000000002',baseVersion:3,add:[]};
 assert.equal((await f.send(b)).status,403);
 let r=await f.send(b,f.second);assert.equal(r.status,200);let v=await r.json();assert.equal(v.status,'ack');
 r=await f.send(b,f.second);assert.equal(r.status,200);const repeat=await r.json();assert.equal(repeat.replayed,true);assert.equal(repeat.version,v.version);
 r=await f.send({...delta,baseVersion:4},f.second);assert.equal(r.status,409);
});
