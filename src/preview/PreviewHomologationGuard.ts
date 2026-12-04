// Preparation only: this module does not create a client or make network calls.
import {allowsLabOrigin} from './PreviewLabPersistence';
const existingProjects=new Set(['qaaijdopbuhcfsuvtaew','nknntdcdhofkimzfkmbf','wcyipjruotfgqowqqvhv']);
export type HomologationConfig={enabled:boolean;expectedProjectRef:string;supabaseUrl:string;expectedPreviewOrigin:string;currentOrigin:string};
export function validateHomologationConfig(config:HomologationConfig){
 if(!config.enabled)return {ok:false as const,reason:'Integração desativada'};
 const ref=config.expectedProjectRef;
 if(!/^[a-z0-9]{20}$/.test(ref)||existingProjects.has(ref))return {ok:false as const,reason:'Projeto não permitido'};
 try{
  const target=new URL(config.supabaseUrl),origin=new URL(config.currentOrigin),expected=new URL(config.expectedPreviewOrigin);
  if(target.href!=='https://'+ref+'.supabase.co/')return {ok:false as const,reason:'Endereço do banco não corresponde ao projeto autorizado'};
  if(origin.origin!==config.currentOrigin||expected.origin!==config.expectedPreviewOrigin||origin.origin!==expected.origin||!allowsLabOrigin(origin.hostname,origin.protocol))return {ok:false as const,reason:'Origem experimental não autorizada'};
  return {ok:true as const,projectRef:ref,origin:origin.origin};
 }catch{return {ok:false as const,reason:'Configuração inválida'};}
}
