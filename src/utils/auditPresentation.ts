import type {ActivityLog} from '../services/db';

export type AuditCategory='cadastro'|'chamada'|'alteracao'|'exclusao'|'acesso'|'outros';
export type AuditPeriod='3'|'7'|'30'|'all';
export const AUDIT_CATEGORIES:Record<AuditCategory,string>={cadastro:'Cadastros',chamada:'Chamadas',alteracao:'Alterações',exclusao:'Exclusões',acesso:'Acessos',outros:'Outras ações'};
const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const time=(value:string)=>new Date(value).getTime();
export function auditCategory(action:string):AuditCategory{
 const a=normalize(action||'');
 if(/exclu|apag|remov/.test(a))return 'exclusao';
 if(/chamada|presenca|frequencia/.test(a))return 'chamada';
 if(/cadastr|adicion|inseri|restaur/.test(a))return 'cadastro';
 if(/login|logout|acessou|entrou no sistema/.test(a))return 'acesso';
 if(/edit|alter|atuali|modific/.test(a))return 'alteracao';
 return 'outros';
}
export function filterAuditLogs(logs:readonly ActivityLog[],{period='3',query='',category='all',now=Date.now()}:{period?:AuditPeriod;query?:string;category?:AuditCategory|'all';now?:number}={}){
 const cutoff=period==='all'?-Infinity:now-Number(period)*86400000;
 const q=normalize(query.trim());
 const unique=new Map<string,ActivityLog>();
 for(const log of logs){if(log?.id)unique.set(log.id,log);}
 return [...unique.values()].filter(log=>{
  const stamp=time(log.timestamp);
  if(period!=='all'&&(!Number.isFinite(stamp)||stamp<cutoff||stamp>now))return false;
  if(category!=='all'&&auditCategory(log.action)!==category)return false;
  return !q||normalize([log.action,log.details,log.recordedByName,log.recordedByRole].filter(Boolean).join(' ')).includes(q);
 }).sort((a,b)=>(Number.isFinite(time(b.timestamp))?time(b.timestamp):0)-(Number.isFinite(time(a.timestamp))?time(a.timestamp):0));
}
const dayFormatter=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Porto_Velho',day:'2-digit',month:'2-digit',year:'numeric'});
const hourFormatter=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Porto_Velho',hour:'2-digit',minute:'2-digit'});
export function auditDay(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?'Data não informada':dayFormatter.format(date);}
export function auditHour(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?'Horário indisponível':hourFormatter.format(date);}
export function groupAuditLogs(logs:readonly ActivityLog[]){
 const groups=new Map<string,ActivityLog[]>();
 for(const log of logs){const day=auditDay(log.timestamp);const items=groups.get(day)||[];items.push(log);groups.set(day,items);}
 return [...groups].map(([day,items])=>({day,items}));
}
export function makeAuditExamples(now=Date.now()):ActivityLog[]{
 return [
  {id:'audit-example-1',recordedBy:'example-a',recordedByName:'Líder de exemplo',recordedByRole:'Líder',action:'Registrou chamada',details:'Exemplo de registro de presença.'},
  {id:'audit-example-2',recordedBy:'example-b',recordedByName:'Secretaria de exemplo',recordedByRole:'Secretaria Geral',action:'Cadastrou integrante',details:'Exemplo de inclusão de cadastro.'},
  {id:'audit-example-3',recordedBy:'example-a',recordedByName:'Líder de exemplo',recordedByRole:'Líder',action:'Atualizou cadastro',details:'Exemplo de alteração cadastral.'},
  {id:'audit-example-4',recordedBy:'example-c',recordedByName:'Pastor de exemplo',recordedByRole:'Pastor',action:'Realizou login',details:'Exemplo de acesso ao sistema.'},
 ].map((log,i)=>({...log,timestamp:new Date(now-(i+1)*3600000).toISOString()}));
}
