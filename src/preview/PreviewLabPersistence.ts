import {createDemoSyncState,stepDemoSync,type DemoSyncEvent} from './PreviewSyncModel';

// Never open the production cache. Only fixed, synthetic event names are stored.
export const LAB_DB='mp85_homologacao_eventos_ficticios_v1';
const STORE='lab-events',KEY='sync-scenario';
const LIMIT=200;
const EVENTS:readonly DemoSyncEvent[]=['offline','online','timeout','ack','ack-lost','remote-delete'];
export function allowsLabOrigin(hostname:string,protocol:string){
 const host=hostname.toLowerCase();
 return ((host==='localhost'||host==='127.0.0.1')&&(protocol==='http:'||protocol==='https:'))||
  (protocol==='https:'&&/^ieadjota-multiplicaplus-[a-z0-9-]+\.vercel\.app$/.test(host));
}
export function validateLabEvents(value:unknown):DemoSyncEvent[]{
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>LIMIT||!value.every(v=>typeof v==='string'&&EVENTS.includes(v as DemoSyncEvent)))throw Error('Histórico de teste inválido. Nenhum dado foi sobrescrito.');
 return [...value] as DemoSyncEvent[];
}
export function replayLabEvents(value:unknown){
 return validateLabEvents(value).reduce(stepDemoSync,createDemoSyncState());
}
export function appendLabEvent(value:unknown,event:DemoSyncEvent){
 const events=validateLabEvents(value);
 if(!EVENTS.includes(event)||events.length>=LIMIT)throw Error('Limite do cenário atingido. Reinicie apenas o laboratório para continuar.');
 return [...events,event];
}
function openLab():Promise<IDBDatabase>{
 if(!allowsLabOrigin(window.location.hostname,window.location.protocol))return Promise.reject(Error('Armazenamento de teste bloqueado neste endereço. Use a publicação experimental da Vercel ou localhost.'));
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(LAB_DB,1);
  let blocked=false;
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);};
  req.onblocked=()=>{blocked=true;reject(Error('Banco de teste ocupado em outra aba.'));};
  req.onerror=()=>reject(req.error||Error('Não foi possível abrir o armazenamento de teste.'));
  req.onsuccess=()=>{if(blocked){req.result.close();return;}req.result.onversionchange=()=>req.result.close();resolve(req.result);};
 });
}
export async function accessLab(command:'read'|'reset'|DemoSyncEvent){
 const db=await openLab();
 try{
  return await new Promise<DemoSyncEvent[]>((resolve,reject)=>{
   const tx=db.transaction(STORE,command==='read'?'readonly':'readwrite');
   const store=tx.objectStore(STORE);
   let result:DemoSyncEvent[]=[];
   let failure:unknown;
   tx.oncomplete=()=>resolve(result);
   tx.onerror=()=>reject(failure||tx.error||Error('Falha de armazenamento.'));
   tx.onabort=()=>reject(failure||tx.error||Error('Transação interrompida; nenhuma alteração confirmada.'));
   const req=store.get(KEY);
   req.onsuccess=()=>{
    try{
     result=command==='reset'?[]:command==='read'?validateLabEvents(req.result):appendLabEvent(req.result,command);
     if(command!=='read')store.put(result,KEY);
    }catch(e){failure=e;tx.abort();}
   };
  });
 }finally{db.close();}
}
