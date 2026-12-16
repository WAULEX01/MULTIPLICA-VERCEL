import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createPreviewDemoDatabase} from '../src/preview/PreviewDemoApp';
import {newDemoPortalData,reduceDemoPortalData} from '../src/preview/DemoPortalSource';
import {ORIGINAL_PORTAL_VIEWS,allowedOperationalViews} from '../src/integration/portalAccess';
import type {PortalIdentity} from '../src/integration/portalAccess';
const pastor:PortalIdentity={personId:'synthetic-pastor',name:'Pastor teste',role:'Pastor'};
const leader:PortalIdentity={personId:'synthetic-leader',name:'Líder teste',role:'Líder',department:'Teste'};
describe('8.5 original portal source and future access boundary',()=>{
 it('preserves the original 17 routes, with no default operational grants',()=>{
  expect(ORIGINAL_PORTAL_VIEWS).toHaveLength(17);
  expect(allowedOperationalViews(pastor,[])).toEqual([]);
  expect(allowedOperationalViews(pastor,['inicio','ranking-departamentos','invalid'])).toEqual(['inicio','ranking-departamentos']);
 });
 it('denies missing identity, missing scope and unvalidated roles',()=>{
  expect(allowedOperationalViews(null,ORIGINAL_PORTAL_VIEWS)).toEqual([]);
  expect(allowedOperationalViews({...pastor,personId:undefined},ORIGINAL_PORTAL_VIEWS)).toEqual([]);
  expect(allowedOperationalViews({...leader,department:undefined},ORIGINAL_PORTAL_VIEWS)).toEqual([]);
  expect(allowedOperationalViews({...leader,role:'Membro'},ORIGINAL_PORTAL_VIEWS)).toEqual([]);
 });
 it('does not elevate scoped roles even with broad grants',()=>{
  const routes=allowedOperationalViews(leader,ORIGINAL_PORTAL_VIEWS);
  expect(routes).toContain('central-cuidados');
  for(const x of ['administracao','controle-chamadas','ranking-departamentos','departamentos','configuracoes'])expect(routes).not.toContain(x);
  const multiplier=allowedOperationalViews({...leader,role:'Multiplicador'},ORIGINAL_PORTAL_VIEWS);
  expect(multiplier).toContain('presenca');
  for(const x of ['radar','relatorios','missoes-especiais','central-cuidados','relatorio-cuidado'])expect(multiplier).not.toContain(x);
 });
 it('separates demo replacement and reset from any remote source',()=>{
  const db=createPreviewDemoDatabase(), before=JSON.stringify(db);
  const state=newDemoPortalData(db);
  const edited={...db,people:db.people.slice(1)};
  const changed=reduceDemoPortalData(state,{type:'replace-demo',db:edited});
  expect(changed.db.people).toHaveLength(23);
  const assigned=reduceDemoPortalData(changed,{type:'responsibilities-demo',assignments:{'demo-dept-1':{'Líder principal':'demo-person-1'}}});
  const reset=reduceDemoPortalData(assigned,{type:'reset-demo',db:createPreviewDemoDatabase(),size:24});
  expect(reset.db.people).toHaveLength(24);
  expect(reset.responsibilities).toEqual({});
  expect(reset.followups).toEqual([]);
  expect(JSON.stringify(db)).toBe(before);
  expect(reset.mode).toBe('demo');
 });
 it('keeps the demo adapter free of remote and persistent storage dependencies',()=>{
  const source=readFileSync(new URL('../src/preview/DemoPortalSource.ts',import.meta.url),'utf8');
  expect(source).not.toMatch(/\b(?:fetch|localStorage|sessionStorage|indexedDB|saveDB|apiPushPatches)\s*\(/);
  expect(source).not.toMatch(/from ['"].*services\/(api|supabase|syncEngine|localPersistence|release)['"]/);
  const demo=readFileSync(new URL('../src/preview/PreviewDemoApp.tsx',import.meta.url),'utf8');
  expect(demo).toContain('useDemoPortalSource(createPreviewDemoDatabase)');
  expect(demo).not.toContain('allowedOperationalViews(');
 });
});
