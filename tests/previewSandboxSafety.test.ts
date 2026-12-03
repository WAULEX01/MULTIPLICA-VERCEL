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
    expect(demo).not.toMatch(/\\blocalStorage\\s*\\./);
    expect(demo).not.toMatch(/\\bsessionStorage\\s*\\./);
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
