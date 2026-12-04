import type {DemoSyncState,DemoSyncEvent} from './PreviewSyncModel';

export type DemoRecoveryResult={status:'complete'|'conflict'|'pending'|'cancelled'|'error';attempts:number;confirmed:number;remaining:number;waits:number[]};
export async function recoverDemoQueue({initial,attempt,wait,cancelled=()=>false,progress=()=>{},loseFirstAck=false}:{
 initial:DemoSyncState;attempt:(event:DemoSyncEvent)=>Promise<DemoSyncState>;wait:(ms:number)=>Promise<void>;cancelled?:()=>boolean;progress?:(message:string)=>void;loseFirstAck?:boolean;
}):Promise<DemoRecoveryResult>{
 let state=initial,attempts=0,confirmed=0;
 const waits:number[]=[];
 const result=(status:DemoRecoveryResult['status']):DemoRecoveryResult=>({status,attempts,confirmed,remaining:state.queue.length,waits:[...waits]});
 try{
  while(attempts<4){
   if(cancelled())return result('cancelled');
   if(!state.queue.length)return result('complete');
   if(state.conflicts.includes(state.queue[0].id))return result('conflict');
   attempts++;
   progress('Tentativa '+attempts+' de 4');
   const previous=state.queue[0].id;
   state=await attempt(loseFirstAck&&attempts===1?'ack-lost':'ack');
   const advanced=state.acknowledged.includes(previous)&&!state.queue.some(op=>op.id===previous);
   if(advanced)confirmed++;
   if(cancelled())return result('cancelled');
   if(!state.queue.length)return result('complete');
   if(state.conflicts.includes(state.queue[0].id))return result('conflict');
   if(!advanced&&attempts<4){
    const ms=1000*2**(attempts-1);waits.push(ms);
    progress('Sem confirmação. Próxima tentativa em '+ms/1000+' s.');
    await wait(ms);
   }
  }
  return result('pending');
 }catch{return result('error');}
}
