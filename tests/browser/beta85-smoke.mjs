// Browser smoke test with entirely mocked HTTP. No church data or real credentials.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.BETA_PLAYWRIGHT_MODULE).href);
const base = 'http://127.0.0.1:4173';
const testOrigin = 'https://bbhqzjghgcvxftfhdvdy.supabase.co';
const gen = 'beta85-lab-bbhqzjghgcvxftfhdvdy';
const uid = '11111111-1111-4111-8111-111111111111';
const prefix = 'beta85-lab-' + uid + '-';
const actor = prefix + 'actor';
const dept = 'Laboratório 8.5';
const now = new Date().toISOString();
const stamp = {version:1,deleted:false,updatedAt:now,updatedBy:actor};
const legacy = 'a'.repeat(64);
const expiry = Math.floor(Date.now()/1000)+1800;
const user = {id:uid,aud:'authenticated',role:'authenticated',email:'teste@example.invalid',app_metadata:{provider:'email',providers:['email']},user_metadata:{},created_at:now,updated_at:now};
const jwt = [Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:expiry,iat:expiry-1800,email:user.email})).toString('base64url'),'fake-signature'].join('.');
const people = [
  {...stamp,id:actor,name:'Pastor de homologação',username:actor,role:'Pastor',department:dept,status:'Ativo',phone:'',startDate:'2026-12-01',createdAt:'2026-12-01',passwordChanged:true},
  {...stamp,id:prefix+'p1',name:'Pessoa fictícia A',role:'Membro',department:dept,status:'Ativo',phone:'',startDate:'2026-12-01',createdAt:'2026-12-01'},
  {...stamp,id:prefix+'p2',name:'Pessoa fictícia B',role:'Membro',department:dept,status:'Ativo',phone:'',startDate:'2026-12-01',createdAt:'2026-12-01'},
];
const snapshot = {people,departments:[{...stamp,id:prefix+'dept',name:dept,description:'Fictício',missionsEnabled:false}],attendances:[{...stamp,id:prefix+'call',date:'2026-12-13',type:'Domingo',department:dept,presentIds:[prefix+'p1']}],goals:[],pastoralLogs:[],weeklyMissions:[],specialMissions:[],messageHistory:[],events:[],activityLogs:[],activity_log_count:0,server_revision:123,appVersion:'v8.5.0',dataGeneration:gen,schemaVersion:11};
const browser = await chromium.launch({headless:true});
try {
  for (const [label,viewport] of [['desktop',{width:1280,height:900}],['mobile',{width:390,height:844}]]) {
    const context = await browser.newContext({viewport,serviceWorkers:'block'});
    const page = await context.newPage();
    const errors = [], unexpected = [], calls = [];
    page.on('pageerror',err=>errors.push(err.message));
    await context.route('**/*',async route=>{
      const req=route.request(), u=new URL(req.url());
      if(u.origin===base) return route.continue();
      // Even the test Supabase project is intercepted; never send external traffic.
      if(u.origin!==testOrigin){ if(u.hostname.includes('supabase')||u.hostname.endsWith('multiplicaplus.com.br'))unexpected.push(u.origin+u.pathname); return route.abort(); }
      const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      const respond=(obj,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(obj)});
      if(u.pathname==='/auth/v1/token'){calls.push('auth');return respond({access_token:jwt,refresh_token:'fake-refresh-token',token_type:'bearer',expires_in:1800,expires_at:expiry,user});}
      if(u.pathname==='/auth/v1/logout')return respond({});
      if(u.pathname==='/rest/v1/rpc/mp85_real_readonly'){calls.push('real');return respond({mode:'real-copy-read-only',people:[{id:'mock-real-person',name:'Sentinela consulta teste',department:'Teste',status:'Ativo'}],departments:[{id:'mock-dept',name:'Teste'}],attendances:[{id:'mock-call',date:'2026-12-13',presentCount:1}],events:[]});}
      if(u.pathname!=='/rest/v1/rpc/mp85_lab_rpc'){unexpected.push(u.pathname);return respond({message:'blocked'},403);}
      const body=req.postDataJSON(), action=body.p_action;
      calls.push(action);
      switch(action){
        case 'open':return respond({ok:true,code:actor,name:people[0].name,role:'Pastor',personId:actor,department:null,sessionToken:legacy,expiresAt:new Date(expiry*1000).toISOString(),mode:'synthetic-read-only'});
        case 'snapshot':return respond(snapshot);
        case 'pull':return respond({changes:{},server_revision:123,activity_log_count:0,reset_required:false,appVersion:'v8.5.0'});
        case 'activity':return respond({logs:[],activityLogs:[],total:0,activity_log_count:0});
        case 'logout':return respond({ok:true});
        case 'switch':return respond({ok:true,department:dept,global:true});
        default:unexpected.push(action);return respond({message:'blocked'},403);
      }
    });
    await page.goto(base,{waitUntil:'domcontentloaded'});
    await page.locator('#login-username').fill('teste@example.invalid',{timeout:20000});
    await page.locator('#login-password').fill('senha-ficticia-sem-acesso');
    await page.getByRole('button',{name:'Entrar no Sistema'}).click();
    await page.getByText('LABORATÓRIO 8.5 • Dados fictícios • Somente consulta',{exact:false}).waitFor({timeout:30000});
    assert.ok(calls.includes('auth')&&calls.includes('open')&&calls.includes('snapshot'),label+': missing login/snapshot');
    assert.equal(await page.evaluate(()=>localStorage.getItem('multiplica_plus_session')?.includes('beta-lab-memory-only')),true);
    assert.equal(await page.evaluate(()=>Object.values(localStorage).some(v=>v.includes('fake-refresh-token')||v.includes('a'.repeat(64)))),false);
    if(label==='desktop'){
      await page.locator('.sidebar-link').filter({hasText:'Membros'}).click();
      await page.getByText('Pessoa fictícia A',{exact:true}).first().waitFor({timeout:15000});
      await page.locator('.sidebar-link').filter({hasText:'Chamadas'}).click();
      await page.locator('.ebd-attendance-page').waitFor({timeout:15000});
    }else{
      await page.locator('.mobile-nav-item').filter({hasText:'Membros'}).click();
      await page.getByText('Pessoa fictícia A',{exact:true}).first().waitFor({timeout:15000});
      await page.locator('.mobile-nav-more').click();
      await page.getByRole('dialog',{name:'Mais opções'}).waitFor();
      assert.ok(await page.locator('.ebd-more-group').count()>0);
    }
    assert.deepEqual(unexpected,[],label+': unexpected network or write');
    assert.deepEqual(errors,[],label+': uncaught browser error');
    console.log(label+': login simulado, snapshot, navegação, isolamento e memória de tokens OK');
    await context.close();
    const realContext = await browser.newContext({viewport,serviceWorkers:'block'});
    const realPage = await realContext.newPage();
    const realCalls=[];
    realPage.on('pageerror',err=>errors.push(err.message));
    await realContext.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin===base)return route.continue();
      if(u.origin!==testOrigin){unexpected.push(u.origin+u.pathname);return route.abort();}
      const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      const respond=(obj,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(obj)});
      realCalls.push(u.pathname);
      if(u.pathname==='/auth/v1/token')return respond({access_token:jwt,refresh_token:'fake-refresh-token',token_type:'bearer',expires_in:1800,expires_at:expiry,user});
      if(u.pathname==='/auth/v1/logout')return respond({});
      if(u.pathname==='/rest/v1/rpc/mp85_real_readonly')return respond({mode:'real-copy-read-only',people:[{id:'mock-real-person',name:'Sentinela consulta teste',department:'Teste',status:'Ativo'}],departments:[{id:'mock-dept',name:'Teste'}],attendances:[{id:'mock-call',date:'2026-12-13',presentCount:1}],events:[]});
      unexpected.push(u.pathname);return respond({},403);
    });
    await realPage.goto(base+'/?consulta=real',{waitUntil:'domcontentloaded'});
    await realPage.getByLabel('E-mail de homologação').fill('teste@example.invalid');
    await realPage.getByLabel('Senha de homologação').fill('senha-ficticia-sem-acesso');
    await realPage.getByRole('button',{name:'Entrar para consultar'}).click();
    await realPage.getByText('Sentinela consulta teste',{exact:true}).waitFor();
    assert.equal(await realPage.evaluate(async()=>localStorage.length===0&&sessionStorage.length===0&&(await indexedDB.databases()).length===0),true,label+': real reader must not persist browser data');
    await realPage.getByRole('button',{name:'Sair',exact:true}).click();
    await realPage.getByRole('button',{name:'Entrar para consultar'}).waitFor();
    assert.equal(await realPage.getByText('Sentinela consulta teste',{exact:true}).count(),0);
    assert.ok(realCalls.includes('/rest/v1/rpc/mp85_real_readonly'));
    assert.deepEqual(unexpected,[],label+': real reader unexpected network');
    assert.deepEqual(errors,[],label+': real reader uncaught error');
    await realContext.close();
  }
} finally { await browser.close(); }
