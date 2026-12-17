import {strict as assert} from 'node:assert';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdir} from 'node:fs/promises';
const {chromium}=await import(pathToFileURL(join(process.env.MP85_BROWSER_DIR,'node_modules/playwright/index.mjs')).href);
const base='http://127.0.0.1:4174';
const origin='https://bbhqzjghgcvxftfhdvdy.supabase.co';
const fixtureId='00000000-0000-4000-8000-000000000016';
const epoch=Math.floor(Date.now()/1000);
const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
const token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:fixtureId,role:'authenticated',aud:'authenticated',iat:epoch,exp:epoch+3600,session_id:fixtureId,aal:'aal1'})+'.'+Buffer.from('synthetic-test-signature').toString('base64url');
const user={id:fixtureId,aud:'authenticated',role:'authenticated',email:'fixture@invalid.example',app_metadata:{provider:'email'},user_metadata:{},created_at:new Date().toISOString(),is_anonymous:false};
const session={access_token:token,refresh_token:'mock-refresh-not-a-secret',token_type:'bearer',expires_in:3600,expires_at:epoch+3600,user};
const projection={mode:'real-copy-summary-read-only',source:'homologacao',revision:2,asOf:'2026-12-16T13:00:00Z',records:1,activeMembers:1,departments:1,recordedCalls:1,callsWithoutDepartment:1,events:0,nominalAbsences:null,pastoralRisk:null,contacts:null};
let deny=false,unexpectedRows=false;
const observed=[];
const browser=await chromium.launch();
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),method=req.method();
  if(u.origin===base)return route.continue();
  if(u.origin!==origin)throw new Error('Unexpected outbound origin');
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']??'authorization,apikey,content-type,x-client-info','content-type':'application/json'};
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  observed.push(method+' '+u.pathname+u.search);
  if(u.pathname==='/auth/v1/token'&&u.search==='?grant_type=password'&&method==='POST')return route.fulfill({status:200,headers,json:session});
  if(u.pathname==='/auth/v1/user'&&method==='GET')return route.fulfill({status:200,headers,json:user});
  if(u.pathname==='/rest/v1/rpc/mp85_original_summary'&&method==='POST'){
   assert.equal(req.headers().authorization,'Bearer '+token);
   return route.fulfill({status:deny?403:200,headers,json:deny?{code:'42501',message:'denied'}:unexpectedRows?{...projection,people:[{name:'Nome fictício não exibido'}]}:projection});
  }
  if(u.pathname==='/auth/v1/logout'&&u.search==='?scope=local'&&method==='POST')return route.fulfill({status:204,headers});
  throw new Error('Unexpected endpoint: '+method+' '+u.pathname);
 });
 const page=await context.newPage();
 await page.goto(base);
 await page.getByRole('heading',{name:'Acesso à homologação'}).waitFor();
 await page.getByText('9.0 Portal · IEAD-JOTA',{exact:true}).waitFor();
 await mkdir('artifacts-v85-original',{recursive:true});
 await page.screenshot({path:'artifacts-v85-original/piloto-login-ficticio.png'});
 async function signIn(){
  await page.getByLabel('E-mail',{exact:true}).fill('fixture@invalid.example');
  await page.getByLabel('Senha de homologação',{exact:true}).fill('synthetic-password-not-real');
  await page.getByRole('button',{name:'Entrar para consultar'}).click();
  await page.getByRole('heading',{name:'Resumo da cópia'}).waitFor({timeout:20000});
 }
 await signIn();
 assert.equal(await page.locator('body').innerText().then(s=>s.includes('Nome fictício não exibido')),false);
 assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 await page.screenshot({path:'artifacts-v85-original/piloto-resumo-MOCK.png'});
 deny=true;
 await page.getByRole('button',{name:'Atualizar consulta'}).click();
 await page.getByRole('alert').waitFor();
 assert.equal(await page.getByRole('heading',{name:'Resumo da cópia'}).count(),0);
 deny=false;
 await signIn();
 unexpectedRows=true;
 await page.getByRole('button',{name:'Atualizar consulta'}).click();
 await page.getByRole('alert').waitFor();
 assert.equal(await page.getByRole('heading',{name:'Resumo da cópia'}).count(),0);
 assert.equal(await page.locator('body').innerText().then(s=>s.includes('Nome fictício não exibido')),false);
 unexpectedRows=false;
 await signIn();
 await page.getByRole('button',{name:'Sair',exact:true}).click();
 await page.getByRole('heading',{name:'Acesso à homologação'}).waitFor();
 await page.getByText('9.0 Portal · IEAD-JOTA',{exact:true}).waitFor();
 await page.reload();
 assert.equal(await page.getByRole('heading',{name:'Resumo da cópia'}).count(),0);
 assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
 assert(observed.includes('GET /auth/v1/user'));
 assert(observed.includes('POST /rest/v1/rpc/mp85_original_summary'));
 assert(observed.includes('POST /auth/v1/logout?scope=local'));
 await context.close();
}finally{await browser.close();}
