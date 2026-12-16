import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AppDatabase, UserSession } from '../src/services/db';
import { getDemoBirthdays } from '../src/preview/PreviewBirthdaysPortal';
import { createPreviewDemoDatabase } from '../src/preview/PreviewDemoApp';

const source=(path:string)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const pastor:UserSession={code:'DEMO',name:'Pastor de demonstração',role:'Pastor'};
const leader:UserSession={code:'LIDER',name:'Líder de demonstração',role:'Líder',department:'Novo Alvorecer (Jovens)'};

describe('8.5 complementary screens - isolated from official database',()=>{
  it('mounts the five new pages in the sandbox shell',()=>{
    const shell=source('src/preview/PreviewDemoApp.tsx');
    for(const component of ['PreviewSettingsPortal','PreviewAgendaPortal','PreviewBirthdaysPortal','PreviewMissionsPortal','PreviewTutorialPortal']){
      expect(shell).toContain('import { '+component);
      expect(shell).toContain('<'+component);
    }
    expect(shell).not.toContain('<SettingsView ');
    expect(shell).not.toContain('<AgendaView ');
    expect(shell).not.toContain('<SpecialMissionsView ');
    expect(shell).not.toContain('<BirthdaysView ');
    expect(shell).not.toContain('<TutorialView ');
  });
  it('keeps new pages free of network and local persistence entry points',()=>{
    for(const module of [
      'PreviewSettingsPortal','PreviewAgendaPortal','PreviewBirthdaysPortal','PreviewMissionsPortal','PreviewTutorialPortal',
    ]){
      const code=source('src/preview/'+module+'.tsx');
      expect(code).not.toMatch(/from ['"].*services\/(api|supabase|syncEngine)['"]/);
      expect(code).not.toMatch(/\blocalStorage\s*\./);
      expect(code).not.toMatch(/\bsessionStorage\s*\./);
      expect(code).not.toMatch(/\bfetch\s*\(/);
      expect(code).not.toContain('apiPushPatches');
    }
  });
  it('contains synthetic missions and separate demo routes',()=>{
    const db=createPreviewDemoDatabase();
    expect(db.specialMissions?.length).toBeGreaterThan(0);
    expect(db.specialMissions?.every(m=>m.id.startsWith('demo-'))).toBe(true);
    expect(db.people.every(p=>p.id.startsWith('demo-'))).toBe(true);
  });
  it('shows only department birthdays for leaders and excludes inactive people',()=>{
    const db:AppDatabase={
      people:[
        {id:'p1',name:'Exemplo 1',phone:'',department:'Novo Alvorecer (Jovens)',role:'Membro',status:'Ativo',startDate:'2025-01-01',createdAt:'2025-01-01',birthDate:'2000-12-03'},
        {id:'p2',name:'Exemplo 2',phone:'',department:'Outros',role:'Membro',status:'Ativo',startDate:'2025-01-01',createdAt:'2025-01-01',birthDate:'2000-12-06'},
        {id:'p3',name:'Exemplo 3',phone:'',department:'Novo Alvorecer (Jovens)',role:'Membro',status:'Arquivado',startDate:'2025-01-01',createdAt:'2025-01-01',birthDate:'2000-12-05'},
      ],
      departments:[],attendances:[],goals:[],pastoralLogs:[],
    };
    const asPastor=getDemoBirthdays(db,pastor,new Date(2026,11,3,12));
    expect(asPastor.map(row=>row.person.id)).toEqual(['p1','p2']);
    expect(asPastor[0].isToday).toBe(true);
    expect(asPastor[1].inNextWeek).toBe(true);
    const asLeader=getDemoBirthdays(db,leader,new Date(2026,11,3,12));
    expect(asLeader.map(row=>row.person.id)).toEqual(['p1']);
  });
});
