// Local-only recovery controller. The caller supplies the laboratory queue and transport.
export function createLabRecovery({queue,identity,send,wait=ms=>new Promise(r=>setTimeout(r,ms)),now=()=>new Date().toISOString(),maxAttempts=4}){
 if(!Number.isInteger(maxAttempts)||maxAttempts<1||maxAttempts>6)throw Error('Limite de tentativas inválido');
 let active=null, stopped=false;
 let report={status:'idle',attempts:0,confirmed:0,remaining:null,lastAttempt:null,nextDelayMs:null};
 const snapshot=()=>({...report});
 async function execute(){
  report={status:'running',attempts:0,confirmed:0,remaining:null,lastAttempt:null,nextDelayMs:null};
  try{
   for(let i=0;i<maxAttempts&&!stopped;i++){
    report={...report,status:'running',attempts:i+1,lastAttempt:now(),nextDelayMs:null};
    const result=await queue.flush({identity,send});
    report={...report,status:result.status,confirmed:report.confirmed+result.confirmed,remaining:result.remaining};
    if(stopped||result.status!=='retry')break;
    if(i+1===maxAttempts){report.status='retry_exhausted';break;}
    const delay=Math.min(1000*2**i,8000);
    report={...report,status:'waiting',nextDelayMs:delay};
    await wait(delay);
   }
   if(stopped)report={...report,status:'stopped',nextDelayMs:null};
  }catch{report={...report,status:'storage_or_session_error',nextDelayMs:null};}
  return snapshot();
 }
 return {
  run:()=>{if(active)return active;stopped=false;active=execute().finally(()=>{active=null;});return active;},
  stop:()=>{stopped=true;},
  diagnostics:snapshot,
 };
}
