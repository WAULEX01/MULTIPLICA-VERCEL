// An in-memory reference model for acceptance tests, NOT the production sync engine.
export type DemoOperation={id:string;device:string;baseVersion:number;add:string[];remove:string[]};
export type DemoSyncState={online:boolean;version:number;present:string[];deleted:boolean;queue:DemoOperation[];acknowledged:string[];applied:string[];conflicts:string[];lastResult:string};
export type DemoSyncEvent='offline'|'online'|'timeout'|'ack'|'ack-lost'|'remote-delete';
export function createDemoSyncState():DemoSyncState{
 return {online:true,version:1,present:['demo-a'],deleted:false,queue:[
 {id:'demo-op-a',device:'demo-device-a',baseVersion:1,add:['demo-b'],remove:[]},
 {id:'demo-op-b',device:'demo-device-b',baseVersion:1,add:['demo-c'],remove:[]}
 ],acknowledged:[],applied:[],conflicts:[],lastResult:'Duas alterações fictícias aguardam confirmação.'};
}
export function stepDemoSync(state:DemoSyncState,event:DemoSyncEvent):DemoSyncState{
 if(event==='offline'||event==='online')return {...state,online:event==='online',lastResult:event==='online'?'Conexão simulada restabelecida.':'Conexão simulada indisponível. A fila permanece.'};
 if(event==='remote-delete')return {...state,deleted:true,version:state.version+1,lastResult:'Exclusão remota fictícia registrada. Nenhuma operação pendente foi removida.'};
 if(!state.online||event==='timeout')return {...state,lastResult:'Sem confirmação: nenhuma operação removida da fila.'};
 const op=state.queue[0];
 if(!op)return {...state,lastResult:'Fila simulada vazia.'};
 if(state.deleted&&!state.applied.includes(op.id))return {...state,conflicts:[...new Set([...state.conflicts,op.id])],lastResult:'Conflito: registro excluído. Alteração preservada para revisão.'};
 // Conservative demo policy: stale removals require human review. The real server
 // contract must be verified separately; do not replace the official merge rules.
 if(op.remove.length&&op.baseVersion!==state.version&&!state.applied.includes(op.id))return {...state,conflicts:[...new Set([...state.conflicts,op.id])],lastResult:'Conflito de versão: remoção preservada para conferência.'};
 const already=state.applied.includes(op.id);
 const present=already?state.present:[...new Set([...state.present.filter(id=>!op.remove.includes(id)),...op.add])].sort();
 const updated={...state,present,version:state.version+(already?0:1),applied:already?state.applied:[...state.applied,op.id]};
 if(event==='ack-lost')return {...updated,lastResult:'Servidor fictício aplicou a operação, mas o ACK se perdeu. Fila preservada.'};
 return {...updated,queue:state.queue.slice(1),acknowledged:[...new Set([...state.acknowledged,op.id])],lastResult:already?'Confirmação de operação já aplicada: sem duplicação.':'Confirmação recebida. Apenas esta operação saiu da fila.'};
}
export function demoSyncDiagnostics(state:DemoSyncState){
 return ['demo-device-a','demo-device-b'].map((device,i)=>{
  const pending=state.queue.filter(op=>op.device===device);
  return {device,label:'Aparelho fictício '+(i+1),pending:pending.length,conflicts:pending.filter(op=>state.conflicts.includes(op.id)).length,confirmed:state.acknowledged.filter(id=>id==='demo-op-'+(i===0?'a':'b')).length};
 });
}
