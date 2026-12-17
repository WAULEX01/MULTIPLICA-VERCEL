// Built local demo navigation. All remote requests are blocked; screenshots use fictitious data.
import { strict as assert } from 'node:assert';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium }=await import(pathToFileURL(join(process.env.MP85_BROWSER_DIR,'node_modules/playwright/index.mjs')).href);
const base='http://127.0.0.1:4173';
const out='artifacts-v85-original';
await mkdir(out,{recursive:true});
const menu=['Início','Painel geral','Membros','Chamadas','Radar pastoral','Departamentos','Relatórios','Agenda','Aniversariantes','Missões especiais','Ajuda e tutorial','Administração','Central de cuidados','Central de pendências','Ranking departamental','Relatório para equipe','Configurações'];
const report={demoOnly:true,desktop:[],mobile:[],errors:[],blockedRequests:[],networkAPIs:[]};
const browser=await chromium.launch({headless:true});
async function setup(viewport,isMobile=false){
  const ctx=await browser.newContext({viewport,isMobile,hasTouch:isMobile,deviceScaleFactor:1,locale:'pt-BR',timezoneId:'America/Porto_Velho',serviceWorkers:'block'});
  await ctx.route('**/*',async route=>{
    const req=route.request();
    const url=new URL(req.url());
    if(['fetch','xhr','websocket','eventsource'].includes(req.resourceType())) report.networkAPIs.push({type:req.resourceType(),origin:url.origin});
    if(url.origin!==base){report.blockedRequests.push({type:req.resourceType(),origin:url.origin});return route.abort();}
    return route.continue();
  });
  const p=await ctx.newPage();
  p.on('pageerror',e=>report.errors.push(e.message));
  await p.goto(base,{waitUntil:'domcontentloaded'});
  await p.getByText('VERSÃO 9.0 • DEMONSTRAÇÃO ISOLADA',{exact:true}).waitFor();
  await p.locator('.mp85-home-host > *').first().waitFor();
  return {ctx,p};
}
async function capture(p,label,device){
  const main=p.locator('#main-content');
  await main.locator('.mp85-module > *, .mp85-home-host > *').first().waitFor();
  const width=await p.evaluate(()=>({viewport:window.innerWidth,document:document.documentElement.scrollWidth}));
  const heading=await p.locator('.preview-demo-topbar-brand strong').innerText();
  assert.equal(heading,label);
  const file=String((report[device].length+1)).padStart(2,'0')+'-'+device+'.png';
  await p.screenshot({path:join(out,file),animations:'disabled',fullPage:false});
  report[device].push({screen:label,file,width,overflow:width.document>width.viewport+2});
}
try{
  const {ctx,p}=await setup({width:1440,height:900});
  for(const label of menu){
    await p.locator('.preview-demo-sidebar').getByRole('button',{name:label,exact:true}).click();
    await capture(p,label,'desktop');
  }
  const profile=p.getByLabel('Perfil de teste',{exact:true});
  await profile.selectOption('lider');
  assert.equal(await p.locator('.preview-demo-sidebar').getByRole('button',{name:'Administração',exact:true}).count(),0);
  await profile.selectOption('secretario-dep');
  assert.equal(await p.locator('.preview-demo-sidebar').getByRole('button',{name:'Chamadas',exact:true}).count(),0);
  await ctx.close();
  const mobile=await setup({width:390,height:844},true);
  const direct=new Map([['Início','Início'],['Chamadas','Chamadas'],['Central de cuidados','Cuidado'],['Membros','Membros']]);
  for(const label of menu){
    const p=mobile.p;
    const nav=p.getByRole('navigation',{name:'Navegação no celular'});
    if(direct.has(label)) await nav.getByRole('button',{name:direct.get(label),exact:true}).click();
    else {await nav.getByRole('button',{name:'Mais',exact:true}).click();await p.getByRole('dialog',{name:'Outras telas'}).getByRole('button',{name:label,exact:true}).click();}
    await capture(p,label,'mobile');
  }
  await mobile.ctx.close();
  assert.equal(report.desktop.length,17);
  assert.equal(report.mobile.length,17);
  assert.deepEqual(report.errors,[]);
  assert.deepEqual(report.networkAPIs,[]);
  assert.equal(report.mobile.filter(x=>x.overflow).length,0,'Horizontal overflow in mobile navigation');
}finally{
  await writeFile(join(out,'relatorio.json'),JSON.stringify(report,null,2));
  await browser.close();
}
