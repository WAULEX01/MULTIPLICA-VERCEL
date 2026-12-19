import { describe, expect, it, vi } from 'vitest';
import { calculateConsecutiveAbsences, createMissionRecipients, getPersonGender, personInDepartment, type AppDatabase, type Person } from '../src/services/db';

describe('seleção de destinatários das missões', () => {
  it('mantém a ordem anterior e atualiza quando o cadastro muda', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 19, 12));
    const sender = {id:'l',name:'Líder',department:'Jovens',role:'Líder',status:'Ativo',gender:'M'} as Person;
    const people = Array.from({length:50},(_,i)=>({id:'p'+i,name:'Pessoa '+i,department:i%2?'Jovens':'Outro',role:'Membro',status:'Ativo',gender:i%3?'M':'F',startDate:'2026-01-01'} as Person));
    const db = {people:[sender,...people],weeklyMissions:[{assignedTo:'l',sentIds:['p1','p1','p5']}],attendances:[
      {id:'a',department:'Jovens',date:'2026-12-13',type:'Domingo',presentIds:['p3']},
      {id:'b',department:'Jovens',date:'2026-12-06',type:'Domingo',presentIds:['p5']},
      {id:'c',department:'Outro',date:'2026-12-13',type:'Domingo',presentIds:['p7']},
    ]} as unknown as AppDatabase;
    const excluded=['p9'];
    const legacy = (data:AppDatabase) => {
      const senderGender=getPersonGender(sender);
      const candidates=data.people.filter(p=>p.role==='Membro' && p.status!=='Arquivado' && p.status!=='Inativo' && p.status!=='Visitante' && !p.deleted && personInDepartment(p,'Jovens') && p.id!==sender.id && !excluded.includes(p.id) && (senderGender==='unknown'||getPersonGender(p)===senderGender||getPersonGender(p)==='unknown'));
      const freq:Record<string,number>={};candidates.forEach(p=>freq[p.id]=0);
      (data.weeklyMissions||[]).filter(m=>m.assignedTo===sender.id).forEach(m=>(m.sentIds||[]).forEach(id=>{if(freq[id]!==undefined)freq[id]++}));
      return candidates.sort((a,b)=>freq[a.id]-freq[b.id]||calculateConsecutiveAbsences(b.id,b.department,b.startDate||'2026-01-01',data.attendances)-calculateConsecutiveAbsences(a.id,a.department,a.startDate||'2026-01-01',data.attendances)).slice(0,12).map(p=>p.id);
    };
    expect(createMissionRecipients(sender,db,12,0,'Jovens',excluded)).toEqual(legacy(db));
    const next={...db,people:db.people.map(p=>p.id==='p3'?{...p,status:'Inativo' as const}:p)};
    expect(createMissionRecipients(sender,next,12,0,'Jovens',excluded)).toEqual(legacy(next));
    vi.useRealTimers();
  });
});
