import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const source = (relative:string) =>
  readFileSync(new URL('../' + relative, import.meta.url), 'utf8');

describe('8.5 preview isolation - never allow production mutations', () => {
  it('boots the synthetic-data shell, NOT the production App', () => {
    const entry = source('src/main.tsx');
    expect(entry).toContain("import PreviewDemoApp from './preview/PreviewDemoApp.tsx'");
    expect(entry).toContain('<PreviewDemoApp />');
    expect(entry).not.toContain("import App from './App.tsx'");
  });
  it('does not import auth, production cache, or sync engine into the demo shell', () => {
    const demo = source('src/preview/PreviewDemoApp.tsx');
    expect(demo).toContain('createPreviewDemoDatabase');
    expect(demo).toContain('DEMO_SESSION');
    expect(demo).not.toMatch(/from ['"].*services\/(api|supabase|syncEngine|localPersistence|release)['"]/);
    expect(demo).not.toMatch(/\blocalStorage\s*\./);
    expect(demo).not.toMatch(/\bsessionStorage\s*\./);
    expect(demo).not.toContain('saveDB(');
    expect(demo).not.toContain('initializeDB');
    expect(demo).not.toContain('apiPushPatches');
  });
  it('blocks browser external API requests and service worker auto-registration', () => {
    const html = source('index.html');
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("form-action 'self'");
    expect(html).not.toContain("serviceWorker.register");
    expect(html).not.toContain('preloadAppViews.ts');
  });
  it('does not contain a live Supabase project endpoint or publishable key', () => {
    const disabled = source('src/services/supabase.ts');
    expect(disabled).toContain('preview-offline.invalid');
    expect(disabled).toContain('PREVIEW_DEMO_NETWORK_DISABLED');
    expect(disabled).not.toContain('qaaijdopbuhcfsuvtaew');
    expect(disabled).not.toContain('sb_publishable_');
    expect(disabled).not.toContain('VITE_SUPABASE_URL');
    expect(disabled).toContain('isSupabaseConfigured = () => false');
  });
  it('blocks all centralized RPC, upload and calendar APIs', () => {
    const api = source('src/services/api.ts');
    expect(api).toContain('assertPreviewOffline(): void');
    for (const signature of [
      "const rpc = async",
      "export async function apiUploadMedia",
      "export async function apiGetCalendarSettings",
      "export async function apiSaveCalendarSettings",
      "export async function apiProxyIcs",
    ]) {
      const start = api.indexOf(signature);
      expect(start).toBeGreaterThan(-1);
      expect(api.slice(start, start + 230)).toContain('assertPreviewOffline();');
    }
  });
});


describe('8.5 departmental call coverage', () => {
  it('counts departments, not attendance members; ignores duplicates, deleted calls and other services', async () => {
    const { departmentCallSummary, canReviewCalls } = await import('../src/preview/PreviewDepartmentFollowup');
    const db: import('../src/services/db').AppDatabase = {
      people:[], goals:[], pastoralLogs:[],
      departments:[{id:'a',name:'A',description:''},{id:'b',name:'B',description:''},{id:'c',name:'C',description:'',deleted:true}],
      attendances:[
        {id:'1',date:'2026-11-29',type:'Domingo',department:'A',presentIds:[]},
        {id:'2',date:'2026-11-29',type:'Domingo',department:'A',presentIds:['p1','p2']},
        {id:'3',date:'2026-11-29',type:'Domingo',department:'B',presentIds:[],deleted:true},
        {id:'4',date:'2026-11-29',type:'EBD',department:'B',presentIds:['p3']},
        {id:'5',date:'2026-11-22',type:'Domingo',department:'B',presentIds:[]},
      ],
    };
    const report=departmentCallSummary(db,'2026-11-29','Domingo','2026-12-01');
    expect(report.done).toBe(1);
    expect(report.pending).toBe(1);
    expect(report.pct).toBe(50);
    expect(report.rows.filter(r=>!r.done).map(r=>r.name)).toEqual(['B']);
    expect(report.rows[0]).not.toHaveProperty('present');
    expect(departmentCallSummary(db,'2026-11-29','EBD','2026-12-01').rows.filter(r=>r.done).map(r=>r.name)).toEqual(['B']);
    expect(departmentCallSummary(db,'2026-11-30','Domingo','2026-12-01').done).toBe(0);
    const base={code:'DEMO',name:'Demo'};
    expect(canReviewCalls({...base,role:'Pastor'})).toBe(true);
    expect(canReviewCalls({...base,role:'Secretaria Geral'})).toBe(true);
    expect(canReviewCalls({...base,role:'Líder'})).toBe(false);
    expect(canReviewCalls({...base,role:'Multiplicador'})).toBe(false);
  });
});

describe('8.5 official dates, voluntary care and WhatsApp report',()=>{
 it('recognizes only Thursday and Sunday, including dates with no recorded calls; no premature charge',async()=>{
  const {officialDates,departmentCallSummary,latestDemoService,monthlyDepartmentRanking}=await import('../src/preview/PreviewDepartmentFollowup');
  const db:import('../src/services/db').AppDatabase={people:[],goals:[],pastoralLogs:[],departments:[{id:'a',name:'A',description:''}],attendances:[{id:'1',date:'2026-11-24',type:'Terça',department:'A',presentIds:[]},{id:'2',date:'2026-11-24',type:'Terça',department:'A',presentIds:[]},{id:'3',date:'2026-11-29',type:'Domingo',department:'A',presentIds:[]}]};
  expect(officialDates('2026-11-23','2026-11-29')).toEqual(['2026-11-26','2026-11-29']);
  expect(departmentCallSummary(db,'2026-11-26','Quinta','2026-11-30').pending).toBe(1);
  expect(departmentCallSummary(db,'2026-11-26','Quinta','2026-11-26').pending).toBe(0);
  expect(departmentCallSummary(db,'2026-11-25','Quarta','2026-11-30').pending).toBe(0);
  expect(latestDemoService(db,'2026-12-04')).toEqual({date:'2026-12-03',type:'Quinta'});
  const rank=monthlyDepartmentRanking(db,'2026-11','2026-12-01')[0];
  expect(rank.extras).toBe(1);expect(rank.completed).toBe(1);expect(rank.expected).toBe(9);
 });
 it('does not infer absent people from missing or conflicting calls',async()=>{
  const {buildCareReport}=await import('../src/preview/PreviewCareReport');
  const db:import('../src/services/db').AppDatabase={people:[{id:'p',name:'Exemplo',phone:'',department:'A',role:'Membro',status:'Ativo',startDate:'2026-01-01',createdAt:'2026-01-01'}],goals:[],pastoralLogs:[],departments:[{id:'a',name:'A',description:''}],attendances:[]};
  expect(buildCareReport(db,'A','2026-11-29','Domingo').ready).toBe(false);
  expect(buildCareReport(db,'A','2026-11-29','Domingo').absent).toEqual([]);
  db.attendances.push({id:'a',date:'2026-11-29',department:'A',type:'Domingo',presentIds:[]});
  expect(buildCareReport(db,'A','2026-11-29','Domingo').absent.map(p=>p.id)).toEqual(['p']);
  db.attendances.push({id:'b',date:'2026-11-29',department:'A',type:'Domingo',presentIds:['p']});
  expect(buildCareReport(db,'A','2026-11-29','Domingo').ready).toBe(false);
 });
});


describe('8.5 administration and measurable department evolution',()=>{
 it('limits device monitoring to pastoral profiles and measures recorded activity, not external contacts',async()=>{
  const {canMonitorSync,departmentGrowth}=await import('../src/preview/PreviewAdminCare');
  const base={code:'DEMO',name:'Demo'};
  expect(canMonitorSync({...base,role:'Pastor'})).toBe(true);
  expect(canMonitorSync({...base,role:'Pastor Admin'})).toBe(true);
  expect(canMonitorSync({...base,role:'Secretaria Geral'})).toBe(false);
  expect(canMonitorSync({...base,role:'Líder'})).toBe(false);
  const db:import('../src/services/db').AppDatabase={people:[{id:'p',name:'Exemplo',phone:'',department:'A',role:'Membro',status:'Ativo',startDate:'2026-11-01',createdAt:'2026-11-01'}],goals:[],pastoralLogs:[{id:'x',personId:'p',date:'2026-11-25',type:'Mensagem',notes:'Exemplo',recordedBy:'demo'}],departments:[{id:'a',name:'A',description:''}],attendances:[{id:'a',date:'2026-11-29',department:'A',type:'Domingo',presentIds:[]}]};
  const row=departmentGrowth(db,'2026-11','2026-12-01')[0];
  expect(row.active).toBe(1);expect(row.newRecords).toBe(1);expect(row.previousRecords).toBe(0);
  expect(row.score).toBe(1);expect(row).not.toHaveProperty('cared');expect(row).not.toHaveProperty('interactions');
 });
});


describe('8.5 EBD portal navigation',()=>{
 it('groups every existing screen once and keeps the portal independent of storage and network',async()=>{
  const {PORTAL_GROUPS}=await import('../src/preview/PreviewEbdPortal');
  const ids=PORTAL_GROUPS.flatMap(group=>[...group.ids]);
  expect(new Set(ids).size).toBe(ids.length);
  const app=source('src/preview/PreviewDemoApp.tsx');
  const menu=app.slice(app.indexOf('const MENU = ['),app.indexOf('type ViewName='));
  const menuIds=[...menu.matchAll(/id:'([^']+)'/g)].map(m=>m[1]);
  expect([...ids].sort()).toEqual(menuIds.sort());
  expect(app).toContain('<PortalHome');
  expect(app).toContain('groups.map');
  expect(app).toContain('if(!visibleMenu.some(item=>item.id===view))return null;');
  const home=source('src/preview/PreviewEbdPortal.tsx');
  expect(home).not.toMatch(/\b(?:localStorage|sessionStorage|indexedDB|fetch)\b/);
  expect(home).toContain('allowed.includes');
 });
});


describe('8.5 weekly executive, integrity and department responsibilities',()=>{
 it('counts only elapsed official services, ignores duplicate and deleted calls, includes extras',async()=>{
  const {executiveWeek,inspectDemoIntegrity}=await import('../src/preview/PreviewExecutiveMetrics');
  const db:import('../src/services/db').AppDatabase={departments:[{id:'a',name:'A',description:''},{id:'b',name:'B',description:''}],people:[],goals:[],pastoralLogs:[],attendances:[
    {id:'1',date:'2026-11-26',type:'Quinta',department:'A',presentIds:[]},
    {id:'2',date:'2026-11-26',type:'Quinta',department:'A',presentIds:[]},
    {id:'3',date:'2026-11-29',type:'Domingo',department:'B',presentIds:[],deleted:true},
    {id:'4',date:'2026-11-24',type:'Terça',department:'B',presentIds:['unknown']},
    {id:'5',date:'2026-11-24',type:'Terça',department:'B',presentIds:[]}
  ]};
  const snapshot=JSON.stringify(db);
  const week=executiveWeek(db,'2026-11-29','2026-11-30');
  expect(week.start).toBe('2026-11-23');expect(week.end).toBe('2026-11-29');
  expect(week.expected).toBe(4);expect(week.completed).toBe(1);expect(week.extras).toBe(1);
  expect(executiveWeek(db,'2026-11-29','2026-11-29').expected).toBe(2);
  const issues=inspectDemoIntegrity(db);
  expect(issues.find(x=>x.id==='calls')?.items.length).toBe(1);
  expect(issues.find(x=>x.id==='references')?.items.length).toBe(1);
  expect(JSON.stringify(db)).toBe(snapshot);
 });
 it('resolves only active people in the selected department',async()=>{
  const {resolveResponsible}=await import('../src/preview/PreviewResponsibilities');
  const p={id:'p',name:'Exemplo',phone:'',department:'A',role:'Líder' as const,status:'Ativo' as const,startDate:'2026-01-01',createdAt:'2026-01-01'};
  const db:import('../src/services/db').AppDatabase={departments:[{id:'a',name:'A',description:''},{id:'b',name:'B',description:''}],people:[p],goals:[],pastoralLogs:[],attendances:[]};
  expect(resolveResponsible(db,{a:{'Líder principal':'p'}},'a','Líder principal')?.id).toBe('p');
  expect(resolveResponsible(db,{b:{'1º secretário':'p'}},'b','1º secretário')).toBeUndefined();
  expect(resolveResponsible({...db,people:[{...p,deleted:true}]},{a:{'Líder principal':'p'}},'a','Líder principal')).toBeUndefined();
 });
 it('handles a synthetic 600-person dataset without modifying it',async()=>{
  const {executiveWeek,inspectDemoIntegrity}=await import('../src/preview/PreviewExecutiveMetrics');
  const departments=Array.from({length:6},(_,i)=>({id:'d'+i,name:'D'+i,description:''}));
  const people=Array.from({length:600},(_,i)=>({id:'p'+i,name:'Pessoa fictícia '+i,phone:'',department:'D'+i%6,role:'Membro' as const,status:'Ativo' as const,startDate:'2026-01-01',createdAt:'2026-11-25'}));
  const attendances=departments.flatMap(d=>['2026-11-26','2026-11-29'].map((date,i)=>({id:d.id+i,date,type:(i?'Domingo':'Quinta') as 'Domingo'|'Quinta',department:d.name,presentIds:people.filter(p=>p.department===d.name).map(p=>p.id)})));
  const db:import('../src/services/db').AppDatabase={departments,people,attendances,goals:[],pastoralLogs:[]};
  const before=JSON.stringify(db);
  expect(executiveWeek(db,'2026-11-29','2026-11-30').completed).toBe(12);
  expect(executiveWeek(db,'2026-11-29','2026-11-30').newRecords).toBe(600);
  expect(inspectDemoIntegrity(db).find(x=>x.id==='contact')?.items.length).toBe(600);
  expect(JSON.stringify(db)).toBe(before);
 });
});


describe('8.5 load laboratory and demonstrative access',()=>{
 it('generates 600 and 1200 fictitious people without altering the base or importing personal data',async()=>{
  const {createPreviewDemoDatabase}=await import('../src/preview/PreviewDemoApp');
  const {expandDemoDatabase}=await import('../src/preview/PreviewLoadScenario');
  const base=createPreviewDemoDatabase(),snapshot=JSON.stringify(base);
  for(const size of [600,1200] as const){
   const data=expandDemoDatabase(base,size);
   expect(data.people.length).toBe(size);
   expect(new Set(data.people.map(p=>p.id)).size).toBe(size);
   expect(data.people.every(p=>p.id.startsWith('demo-')&&!p.phone&&!p.password)).toBe(true);
   const byId=new Map(data.people.map(p=>[p.id,p]));
   expect(data.attendances.every(a=>a.presentIds.every(id=>byId.get(id)?.department===a.department))).toBe(true);
  }
  expect(JSON.stringify(base)).toBe(snapshot);
 });
 it('restricts management routes and keeps care available to departmental profiles',async()=>{
  const {canOpenDemoView}=await import('../src/preview/PreviewLoadScenario');
  for(const route of ['administracao','controle-chamadas','ranking-departamentos']){
   expect(canOpenDemoView('pastor',route)).toBe(true);
   expect(canOpenDemoView('secretaria',route)).toBe(true);
   expect(canOpenDemoView('lider',route)).toBe(false);
   expect(canOpenDemoView('secretario-dep',route)).toBe(false);
  }
  expect(canOpenDemoView('secretario-dep','central-cuidados')).toBe(true);
  expect(canOpenDemoView('secretario-dep','configuracoes')).toBe(false);
  expect(canOpenDemoView('lider','configuracoes')).toBe(true);
  const shell=source('src/preview/PreviewDemoApp.tsx');
  expect(shell).toContain("if(profile!=='pastor')return;");
  expect(shell).toContain('canOpenDemoView(profile,item.id)');
 });
});


describe('8.5 rendering optimization guardrails',()=>{
 it('keeps attendance ordering independent from each presence toggle and search independent from presence updates',()=>{
  const code=source('src/views/AttendanceView.tsx');
  expect(code).toContain('const activeDeptPeople = useMemo');
  expect(code).toContain('const sortedMembers = useMemo');
  expect(code).toContain('[isAtalaias, currentGroupList, subgroupFiltered]');
  expect(code).toContain('[activeList, searchKey]');
  expect(code).toContain('[searchedList, attendanceFilter, presentSet]');
  expect(code).toContain('const deptHistory = useMemo');
  expect(code).toContain('saveAttendance(nextIds)');
  expect(code).toContain('saveAttendance(presentIds, true)');
 });
 it('does not run the integrity scan on unrelated administrative tabs',()=>{
  const code=source('src/preview/PreviewAdminCare.tsx');
  expect(code).toContain("authorized&&tab==='integrity'?inspectDemoIntegrity(db):[]");
  expect(code).toContain('[db,authorized,tab]');
  expect(code).toContain('[db,month,asOf,authorized]');
  expect(code).toContain('[db,weekDate,asOf]');
 });
});


describe('8.5 processing benchmark',()=>{
 it('reports measured calculation time, preserves the sample and makes no sync changes',async()=>{
  const {createPreviewDemoDatabase}=await import('../src/preview/PreviewDemoApp');
  const {expandDemoDatabase}=await import('../src/preview/PreviewLoadScenario');
  const {measureDemoProcessing}=await import('../src/preview/PreviewBenchmark');
  const db=expandDemoDatabase(createPreviewDemoDatabase(),600),before=JSON.stringify(db);
  let ticks=0;
  const results=measureDemoProcessing(db,'2026-12-04',()=>++ticks);
  expect(results.length).toBe(3);
  expect(results.every(r=>r.ms===1&&Number.isFinite(r.result))).toBe(true);
  expect(JSON.stringify(db)).toBe(before);
  const code=source('src/preview/PreviewBenchmark.ts');
  expect(code).not.toMatch(/\b(?:localStorage|sessionStorage|indexedDB|fetch)\b/);
 });
});


describe('8.5 isolated synchronization laboratory',()=>{
 it('keeps pending changes offline and after timeout, acknowledges only the confirmed operation and merges distinct additions',async()=>{
  const {createDemoSyncState,stepDemoSync}=await import('../src/preview/PreviewSyncModel');
  const initial=createDemoSyncState(),before=JSON.stringify(initial);
  let state=stepDemoSync(initial,'offline');
  state=stepDemoSync(state,'ack');
  expect(state.queue.length).toBe(2);expect(state.version).toBe(1);
  state=stepDemoSync(state,'online');state=stepDemoSync(state,'timeout');
  expect(state.queue.length).toBe(2);
  state=stepDemoSync(state,'ack-lost');
  expect(state.present).toEqual(['demo-a','demo-b']);expect(state.queue.length).toBe(2);
  state=stepDemoSync(state,'ack');
  expect(state.queue.length).toBe(1);expect(state.version).toBe(2);
  state=stepDemoSync(state,'ack');
  expect(state.queue.length).toBe(0);expect(state.present).toEqual(['demo-a','demo-b','demo-c']);
  expect(state.acknowledged.length).toBe(2);expect(JSON.stringify(initial)).toBe(before);
 });
 it('does not revive deleted records or discard unresolved stale removals',async()=>{
  const {createDemoSyncState,stepDemoSync}=await import('../src/preview/PreviewSyncModel');
  const deleted=stepDemoSync(stepDemoSync(createDemoSyncState(),'remote-delete'),'ack');
  expect(deleted.deleted).toBe(true);expect(deleted.queue.length).toBe(2);expect(deleted.conflicts).toEqual(['demo-op-a']);
  const state=createDemoSyncState();
  const stale={...state,version:2,queue:[{...state.queue[0],add:[],remove:['demo-a']}]};
  const conflict=stepDemoSync(stale,'ack');
  expect(conflict.present).toEqual(['demo-a']);expect(conflict.queue.length).toBe(1);expect(conflict.conflicts.length).toBe(1);
 });
 it('exports only departmental allowed fields, with unknown real queue and no credentials',async()=>{
  const {buildDemoDeviceAudit}=await import('../src/preview/PreviewDeviceAuditModel');
  const {createPreviewDemoDatabase}=await import('../src/preview/PreviewDemoApp');
  const db=createPreviewDemoDatabase(),department=db.departments[0].name;
  const sample={...db,people:db.people.map(p=>({...p,password:'secret-test',username:'credential-test'}))};
  const session={role:'Líder' as const,department,code:'leader-demo',sessionToken:'token-test',name:'Demo'};
  const before=JSON.stringify(sample);
  const report=buildDemoDeviceAudit(sample,session)!;
  expect(report.sources.memory.people.every(p=>p.department===department)).toBe(true);
  expect(report.sources.memory.attendances.every(a=>a.department===department)).toBe(true);
  expect(report.queue.pending).toBeNull();
  expect(JSON.stringify(report)).not.toMatch(/secret-test|credential-test|token-test/);
  expect(buildDemoDeviceAudit(sample,{...session,role:'Pastor'})).toBeNull();
  expect(buildDemoDeviceAudit(sample,{...session,role:'Secretaria Geral'})).toBeNull();
  expect(JSON.stringify(sample)).toBe(before);
 });
});


describe('8.5 local integration laboratory',()=>{
 it('allows only an explicit preview host or localhost, never the production aliases',async()=>{
  const {allowsLabOrigin,LAB_DB}=await import('../src/preview/PreviewLabPersistence');
  expect(allowsLabOrigin('multiplicaplus.com.br','https:')).toBe(false);
  expect(allowsLabOrigin('www.multiplicaplus.com.br','https:')).toBe(false);
  expect(allowsLabOrigin('ieadjota-multiplicaplus.vercel.app','https:')).toBe(false);
  expect(allowsLabOrigin('ieadjota-multiplicaplus-preview.vercel.app.evil.test','https:')).toBe(false);
  expect(allowsLabOrigin('ieadjota-multiplicaplus-preview.vercel.app','http:')).toBe(false);
  expect(allowsLabOrigin('ieadjota-multiplicaplus-preview.vercel.app','https:')).toBe(true);
  expect(allowsLabOrigin('localhost','http:')).toBe(true);
  expect(LAB_DB).toBe('mp85_homologacao_eventos_ficticios_v1');
 });
 it('replays serialized events after reload and preserves unconfirmed operations',async()=>{
  const {appendLabEvent,replayLabEvents,validateLabEvents}=await import('../src/preview/PreviewLabPersistence');
  let history=appendLabEvent(undefined,'offline');
  history=appendLabEvent(history,'ack');
  expect(replayLabEvents(JSON.parse(JSON.stringify(history))).queue.length).toBe(2);
  history=appendLabEvent(history,'online');
  history=appendLabEvent(history,'ack-lost');
  const recovered=replayLabEvents(JSON.parse(JSON.stringify(history)));
  expect(recovered.queue.length).toBe(2);
  expect(recovered.present).toEqual(['demo-a','demo-b']);
  const retry=replayLabEvents(appendLabEvent(history,'ack'));
  expect(retry.queue.length).toBe(1);
  expect(retry.version).toBe(recovered.version);
  expect(()=>validateLabEvents([{name:'not-an-event'}])).toThrow();
  expect(()=>validateLabEvents(['unknown'])).toThrow();
  expect(()=>appendLabEvent(Array(200).fill('timeout'),'ack')).toThrow();
 });
 it('uses a dedicated transaction without production storage or remote access',()=>{
  const code=source('src/preview/PreviewLabPersistence.ts');
  expect(code).toContain("indexedDB.open(LAB_DB,1)");
  expect(code).toContain("command==='read'?'readonly':'readwrite'");
  expect(code).toContain('tx.oncomplete=()=>resolve(result)');
  expect(code).not.toMatch(/\b(?:localStorage|sessionStorage|fetch|deleteDatabase)\b/);
  expect(code).not.toContain('multiplica_plus_cache');
  expect(code).not.toContain('pm_sync_queue');
 });
});


describe('8.5 future homologation guard',()=>{
 it('requires explicit enablement and matching new project and preview origin',async()=>{
  const {validateHomologationConfig}=await import('../src/preview/PreviewHomologationGuard');
  const origin='https://ieadjota-multiplicaplus-preview.vercel.app';
  const ref='abcdefghijklmnopqrst';
  const cfg={enabled:true,expectedProjectRef:ref,supabaseUrl:'https://'+ref+'.supabase.co',expectedPreviewOrigin:origin,currentOrigin:origin};
  expect(validateHomologationConfig(cfg).ok).toBe(true);
  expect(validateHomologationConfig({...cfg,enabled:false}).ok).toBe(false);
  expect(validateHomologationConfig({...cfg,currentOrigin:'https://multiplicaplus.com.br',expectedPreviewOrigin:'https://multiplicaplus.com.br'}).ok).toBe(false);
  expect(validateHomologationConfig({...cfg,currentOrigin:'https://ieadjota-multiplicaplus-other.vercel.app'}).ok).toBe(false);
  expect(validateHomologationConfig({...cfg,supabaseUrl:'https://'+ref+'.supabase.co.evil.test'}).ok).toBe(false);
  expect(validateHomologationConfig({...cfg,supabaseUrl:'https://'+ref+'.supabase.co/rest/v1'}).ok).toBe(false);
  for(const existing of ['qaaijdopbuhcfsuvtaew','nknntdcdhofkimzfkmbf','wcyipjruotfgqowqqvhv']){
   expect(validateHomologationConfig({...cfg,expectedProjectRef:existing,supabaseUrl:'https://'+existing+'.supabase.co'}).ok).toBe(false);
  }
 });
 it('draft SQL enables RLS on all proposed tables, denies direct client writes and remains unapplied',()=>{
  const sql=source('docs/homologacao-v85/schema-proposta.sql');
  const tables=[...sql.matchAll(/create table mp85_lab\.(\w+)/g)].map(m=>m[1]);
  expect(tables.length).toBe(8);
  for(const table of tables)expect(sql).toContain('alter table mp85_lab.'+table+' enable row level security;');
  expect(sql).toContain("current_setting('mp85.confirm_new_lab', true)");
  expect(sql).toContain("table_schema = 'public'");
  expect(sql).not.toMatch(/grant\s+(?:insert|update|delete|all)\b/i);
  expect(sql).toContain('create policy diagnostics_pastor_only');
  expect(sql).not.toMatch(/create\s+(?:or replace\s+)?function/i);
  expect(source('src/main.tsx')).toContain('<PreviewDemoApp />');
  expect(source('src/services/supabase.ts')).toContain('PREVIEW_DEMO_NETWORK_DISABLED');
 });
});


describe('8.5 browser recovery demonstration',()=>{
 it('retries lost confirmation without applying the same operation twice',async()=>{
  const {createDemoSyncState,stepDemoSync}=await import('../src/preview/PreviewSyncModel');
  const {recoverDemoQueue}=await import('../src/preview/PreviewRecovery');
  let state=createDemoSyncState();const waits:number[]=[];
  const report=await recoverDemoQueue({initial:state,loseFirstAck:true,attempt:async event=>state=stepDemoSync(state,event),wait:async ms=>{waits.push(ms);}});
  expect(report.status).toBe('complete');expect(report.attempts).toBe(3);expect(report.confirmed).toBe(2);
  expect(waits).toEqual([1000]);expect(state.version).toBe(3);expect(state.present).toEqual(['demo-a','demo-b','demo-c']);
 });
 it('preserves all pending operations after four unsuccessful attempts',async()=>{
  const {createDemoSyncState,stepDemoSync}=await import('../src/preview/PreviewSyncModel');
  const {recoverDemoQueue}=await import('../src/preview/PreviewRecovery');
  let state=stepDemoSync(createDemoSyncState(),'offline');const waits:number[]=[];
  const report=await recoverDemoQueue({initial:state,attempt:async event=>state=stepDemoSync(state,event),wait:async ms=>{waits.push(ms);}});
  expect(report.status).toBe('pending');expect(report.attempts).toBe(4);expect(report.remaining).toBe(2);
  expect(waits).toEqual([1000,2000,4000]);expect(state.version).toBe(1);
 });
 it('stops on conflict, cancellation and failure without inventing confirmation',async()=>{
  const {createDemoSyncState,stepDemoSync}=await import('../src/preview/PreviewSyncModel');
  const {recoverDemoQueue}=await import('../src/preview/PreviewRecovery');
  let state=stepDemoSync(createDemoSyncState(),'remote-delete');
  const conflict=await recoverDemoQueue({initial:state,attempt:async e=>state=stepDemoSync(state,e),wait:async()=>{}});
  expect(conflict.status).toBe('conflict');expect(conflict.attempts).toBe(1);expect(conflict.remaining).toBe(2);
  state=stepDemoSync(createDemoSyncState(),'offline');let stopped=false;
  const cancel=await recoverDemoQueue({initial:state,attempt:async e=>state=stepDemoSync(state,e),wait:async()=>{stopped=true;},cancelled:()=>stopped});
  expect(cancel.status).toBe('cancelled');expect(cancel.attempts).toBe(1);
  const error=await recoverDemoQueue({initial:state,attempt:async()=>{throw Error('storage');},wait:async()=>{}});
  expect(error.status).toBe('error');expect(error.confirmed).toBe(0);
 });
 it('keeps browser recovery simulated and independent of production storage and APIs',()=>{
  const code=source('src/preview/PreviewRecovery.ts');
  expect(code).not.toMatch(/\b(?:fetch|localStorage|sessionStorage|indexedDB)\b/);
  const panel=source('src/preview/PreviewSyncLab.tsx');
  expect(panel).toContain('recoverDemoQueue({initial:current');
  expect(panel).toContain("persist?replayLabEvents(await accessLab(event)):stepDemoSync(current,event)");
  expect(panel).toContain("session.role==='Pastor'||session.role==='Pastor Admin'");
  expect(panel).toContain('if(result.status===\'error\'&&persist)setUncertain(true)');
 });
});


describe('8.5 dashboard compact cards',()=>{
 it('keeps recent people collapsed by default, expands in small batches and resets on profile change',()=>{
  const dashboard=source('src/views/DashboardView.tsx');
  expect(dashboard).toContain('const [recentPeopleLimit, setRecentPeopleLimit] = useState(0)');
  expect(dashboard).toContain('recentPeople.slice(0, recentPeopleLimit)');
  expect(dashboard).toContain('hidden={recentPeopleLimit === 0}');
  expect(dashboard).toContain('setRecentPeopleLimit(n => n > 0 ? 0 : 5)');
  expect(dashboard).toContain('setRecentPeopleLimit(n => n + 10)');
  expect(dashboard).toContain('[session.role, session.department, session.personId]');
  expect(dashboard).toContain('isAdmin || (!!recentPeopleDepartmentFilter && personInDepartment(p, recentPeopleDepartmentFilter))');
  expect(dashboard).not.toContain('Guerreiro(a) do Reino! ð');
 });
 it('distinguishes unregistered weeks from zero participation and avoids fixed chart height',()=>{
  const dashboard=source('src/views/DashboardView.tsx');
  const section=dashboard.split('aria-labelledby="mp85-week-title"')[1].split('Gráfico de Presença semanal')[0];
  expect(dashboard).toContain('hasRecords: records.length > 0');
  expect(section).toContain('Sem registro');
  expect(section).toContain('Semana em andamento');
  expect(section).toContain('aria-valuenow={w.pct}');
  expect(section).not.toContain('420px');
  const css=source('src/styles/preview-sandbox-v85.css');
  expect(css).toContain('.mp85-recent-list[hidden]{display:none!important}');
  expect(css).toContain('.mp85-week-track>span{display:block;height:100%!important');
 });
});


describe('8.5 welcome contact',()=>{
 it('normalizes Brazilian phone numbers and rejects absent or malformed contacts',async()=>{
  const {welcomeContact,welcomeWhatsApp}=await import('../src/utils/welcomeContact');
  expect(welcomeContact('(69) 99999-0000')).toEqual({number:'5569999990000',display:'(69) 99999-0000'});
  expect(welcomeContact('+55 (69) 99999-0000')?.number).toBe('5569999990000');
  expect(welcomeContact('69 3333-0000')?.number).toBe('556933330000');
  expect(welcomeContact('')).toBeNull();
  expect(welcomeContact('12345')).toBeNull();
  expect(welcomeWhatsApp(undefined,'Pessoa Fictícia')).toBeNull();
 });
 it('creates a personalized encoded message without duplicate country code',async()=>{
  const {welcomeMessage,welcomeWhatsApp}=await import('../src/utils/welcomeContact');
  const message=welcomeMessage('João de Exemplo');
  expect(message).toContain('A paz do Senhor, João!');
  expect(message).toContain('Congregação JK');
  expect(welcomeWhatsApp('+55 (69) 99999-0000','João de Exemplo')).toBe('https://wa.me/5569999990000?text='+encodeURIComponent(message));
 });
 it('uses only first name and the registered gender, with neutral fallback',async()=>{
  const {welcomeMessage,welcomeWhatsApp}=await import('../src/utils/welcomeContact');
  const male=welcomeMessage('  João   da Silva  ','M');
  const female=welcomeMessage('Maria de Souza','F');
  expect(male).toContain('A paz do Senhor, João!');
  expect(male).toContain('Seja muito bem-vindo!');
  expect(male).not.toContain('da Silva');
  expect(female).toContain('A paz do Senhor, Maria!');
  expect(female).toContain('Seja muito bem-vinda!');
  expect(female).not.toContain('de Souza');
  expect(welcomeMessage('Alex de Exemplo','U')).toContain('Receba as nossas boas-vindas!');
  expect(welcomeMessage('Alex de Exemplo')).toContain('Receba as nossas boas-vindas!');
  expect(welcomeMessage('')).toMatch(/^A paz do Senhor!/);
  expect(welcomeWhatsApp('(69) 99999-0000','Maria de Souza','F')).toBe('https://wa.me/5569999990000?text='+encodeURIComponent(female));
 });
 it('keeps welcome contact local and simulated in the 8.5 preview',()=>{
  const dashboard=source('src/views/DashboardView.tsx');
  expect(dashboard).toContain('!demoMode ? welcomeWhatsApp(person.phone, person.name, person.gender) : null');
  expect(dashboard).toContain('demoMode && welcomePreviewId === person.id');
  expect(dashboard).toContain('Nenhuma mensagem será enviada nesta versão de teste.');
  expect(dashboard).toContain('rel="noopener noreferrer"');
  expect(source('src/preview/PreviewDemoApp.tsx')).toContain('<DashboardView demoMode ');
 });
});


describe('8.5 professional audit presentation',()=>{
 it('filters by period, accent-insensitive search and action category without changing logs',async()=>{
  const {filterAuditLogs,auditCategory,makeAuditExamples}=await import('../src/utils/auditPresentation');
  const now=Date.parse('2026-12-04T12:00:00Z');
  const logs=makeAuditExamples(now);
  const old={...logs[0],id:'old',timestamp:'2026-11-20T12:00:00Z'};
  const data=[...logs,old,logs[0]];
  const before=JSON.stringify(data);
  expect(filterAuditLogs(data,{now,period:'3'})).toHaveLength(4);
  expect(filterAuditLogs(data,{now,period:'30'})).toHaveLength(5);
  expect(filterAuditLogs(data,{now,query:'lider'})).toHaveLength(2);
  expect(filterAuditLogs(data,{now,category:'chamada'})).toHaveLength(1);
  expect(auditCategory('Excluiu cadastro')).toBe('exclusao');
  expect(JSON.stringify(data)).toBe(before);
 });
 it('groups dates in Rondônia and handles missing dates',async()=>{
  const {auditDay,auditHour,groupAuditLogs,makeAuditExamples}=await import('../src/utils/auditPresentation');
  expect(auditDay('2026-12-04T02:30:00Z')).toBe('03/12/2026');
  expect(auditHour('invalid')).toBe('Horário indisponível');
  const logs=makeAuditExamples(Date.parse('2026-12-04T12:00:00Z'));
  expect(groupAuditLogs(logs)).toHaveLength(1);
 });
 it('preserves administrative scope, demo isolation and compact pagination',()=>{
  const dashboard=source('src/views/DashboardView.tsx');
  const component=source('src/components/AuditPresentation.tsx');
  expect(dashboard).toContain('{isAdmin && <AuditPresentation');
  expect(dashboard).toContain('if (loadingLogs || demoMode || !isAdmin) return;');
  expect(component).toContain('const source=examples&&demoMode?samples:logs');
  expect(component).toContain('const remoteMore=!demoMode&&!examples');
  expect(component).toContain('filtered.slice(0,limit)');
  expect(component).not.toMatch(/\b(?:fetch|localStorage|sessionStorage|indexedDB)\b/);
  expect(component).toContain('Consulta somente leitura.');
 });
});


describe('8.5 attendance period selector',()=>{
 it('preserves all four periods and displays accessible selected state with equal-width controls',()=>{
  const dashboard=source('src/views/DashboardView.tsx');
  const css=source('src/styles/preview-sandbox-v85.css');
  const block=dashboard.split('className="mp85-attendance-period"')[1].split('className="flex-1 relative"')[0];
  expect(block).toContain('[1, 2, 3, 4].map');
  expect(block).toContain('aria-pressed={attendanceWeeks === n}');
  expect(block).toContain('setAttendanceWeeks(n)');
  expect(block).toContain('Últimos {attendanceWeeks * 7} dias');
  expect(css).toContain('grid-template-columns:repeat(4,minmax(0,1fr))');
  expect(css).toContain('.mp85-attendance-period-options button[aria-pressed=true]');
  expect(dashboard).toContain('periodStart.setDate(periodStart.getDate() - (attendanceWeeks * 7 - 1))');
 });
});


describe('8.5 final mobile-first visual polish',()=>{
 it('loads the final visual layer after the existing styles, only in preview',()=>{
  const entry=source('src/main.tsx');
  expect(entry.indexOf("import './styles/preview-polish-v85.css'")).toBeGreaterThan(entry.indexOf("import './styles/preview-complementary-v85.css'"));
  expect(entry).toContain('<PreviewDemoApp />');
  const css=source('src/styles/preview-polish-v85.css');
  expect(css).toContain('.preview-demo-shell .mp85-engagement-list');
  expect(css).toContain('flex-wrap:nowrap!important');
  expect(css).toContain('repeat(auto-fit,minmax(min(100%,185px),1fr))');
  expect(css).toContain('prefers-reduced-motion:reduce');
  expect(css).toContain(':focus-visible');
  expect(css).toContain('safe-area-inset-bottom');
  expect(css).not.toMatch(/@import|url\s*\(/);
 });
 it('keeps activation and leadership lists vertically aligned and removes obsolete quick access cards',()=>{
  const dashboard=source('src/views/DashboardView.tsx');
  expect(dashboard).toContain('mp85-dashboard-stats');
  expect(dashboard.match(/className="mp85-engagement-list"/g)).toHaveLength(2);
  expect(dashboard.match(/className="glass-card mp85-engagement-card"/g)).toHaveLength(2);
  expect(dashboard).not.toContain('Acesso Rápido');
  expect(dashboard).not.toContain('Card 1: Fazer Chamada');
  expect(dashboard).not.toContain('Card 2: Cadastrar Membro');
  expect(dashboard).toContain('getLeaderScore(p)');
  expect(dashboard).toContain('activatedCount');
 });
});
