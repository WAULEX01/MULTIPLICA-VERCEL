// Laboratório descartável. Não publicar na Vercel, não usar credenciais reais.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const fail = (status, message) => Object.assign(new Error(message), {status});
export function issueLabToken(sessions, actor) {
  if (!uuid(actor)) throw Error('Identidade de teste inválida');
  const token = randomBytes(32).toString('hex');
  sessions.set(token, actor);
  return token;
}
export function validateDelta(body) {
  const keys = ['operationId','callId','baseVersion','add','remove'];
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== keys.length || !keys.every(k => Object.hasOwn(body,k))) throw fail(400,'Campos inválidos');
  if (!uuid(body.operationId) || !uuid(body.callId) || !Number.isSafeInteger(body.baseVersion) || body.baseVersion < 0 || !Array.isArray(body.add) || !Array.isArray(body.remove) || body.add.length+body.remove.length>1200 || !body.add.every(uuid) || !body.remove.every(uuid)) throw fail(400,'Operação inválida');
  const add=[...new Set(body.add.map(x=>x.toLowerCase()))].sort(), remove=[...new Set(body.remove.map(x=>x.toLowerCase()))].sort();
  if (add.some(x=>remove.includes(x))) throw fail(400,'Inclusão e remoção simultâneas');
  return {operationId:body.operationId.toLowerCase(),callId:body.callId.toLowerCase(),baseVersion:body.baseVersion,add,remove};
}
async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0]!=='application/json') throw fail(415,'Use JSON');
  const chunks=[]; let length=0;
  for await (const chunk of req) { length+=chunk.length; if (length>65536) throw fail(413,'Corpo excede limite'); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw fail(400,'JSON inválido'); }
}
export function createLabServer({sessions,apply}) {
  if (!(sessions instanceof Map) || typeof apply!=='function') throw Error('Configuração inválida');
  return createServer(async (req,res)=>{
    const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
    try {
      if (req.socket.remoteAddress!=='127.0.0.1' || !/^127\.0\.0\.1:\d+$/.test(req.headers.host||'') || req.headers.origin) throw fail(403,'Somente cliente local sem origem web');
      if (req.method!=='POST'||req.url!=='/lab/presence-delta') throw fail(404,'Rota inexistente');
      const token=/^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization||'')?.[1];
      const actor=token&&sessions.get(token);
      if(!actor) throw fail(401,'Sessão de teste inválida');
      const delta=validateDelta(await readBody(req));
      const result=await apply(actor,delta);
      if (!result || !['ack','conflict'].includes(result.status) || !Number.isSafeInteger(result.version) || result.version<1) throw fail(503,'Confirmação não disponível');
      send(result.status==='ack'?200:409,{status:result.status,operationId:delta.operationId,version:result.version,replayed:result.replayed===true});
    }catch(e){const status=[400,401,403,404,409,413,415,503].includes(e?.status)?e.status:503;send(status,{status:'error',message:status===503?'Confirmação não disponível; preserve a operação.':e.message});}
  });
}
export function dockerLabAdapter(containerId) {
  if(!/^[0-9a-f]{64}$/.test(containerId)) throw Error('Use somente ID do contêiner descartável criado pelo executor');
  return async (actor, input)=>{
    if(!uuid(actor)) throw fail(403,'Identidade inválida');
    const d=validateDelta(input);
    const array=v=>'ARRAY['+v.map(x=>"'"+x+"'").join(',')+']::uuid[]';
    const sql="select mp85_lab.apply_presence_delta('"+actor+"'::uuid,'"+d.operationId+"'::uuid,'"+d.callId+"'::uuid,"+d.baseVersion+","+array(d.add)+","+array(d.remove)+");";
    try {
      const {stdout}=await exec('docker',['exec',containerId,'psql','-X','-At','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-U','postgres','-d','mp85_local_lab','-c',sql],{timeout:15000,maxBuffer:65536});
      return JSON.parse(stdout.trim());
    } catch(e) {
      if(/ERROR:\s+42501:/.test(e.stderr||'')) throw fail(403,'Acesso negado');
      if(/ERROR:\s+22023:/.test(e.stderr||'')) throw fail(400,'Operação inválida');
      throw fail(503,'Confirmação não disponível');
    }
  };
}
