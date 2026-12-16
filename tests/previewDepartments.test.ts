import { describe, expect, it } from 'vitest';
import type { AppDatabase, Person, UserSession } from '../src/services/db';
import { getPortalDepartments } from '../src/preview/PreviewDepartmentsPortal';

const person = (id:string, department:string, role:Person['role']='Membro'):Person=>({
  id,name:`Pessoa Exemplo ${id}`,phone:'',department,role,
  status:'Ativo',startDate:'2026-05-01',createdAt:'2026-05-01'
});
const db:AppDatabase={
  people:[
    person('p1','Teste Norte','Líder'),
    person('p2','Teste Norte'),
    {...person('p3','Teste Norte'),status:'Visitante'},
    person('p4','Teste Sul'),
    {...person('p5','Teste Sul'),deleted:true},
  ],
  departments:[
    {id:'d1',name:'Teste Norte',description:'Departamento fictício'},
    {id:'d2',name:'Teste Sul',description:'Departamento fictício'},
    {id:'d3',name:'Teste Arquivado',description:'',deleted:true},
  ],
  attendances:[
    {id:'call1',date:'2026-12-01',type:'Domingo',department:'Teste Norte',presentIds:['p1','p2','p2','ghost']},
    {id:'old',date:'2026-11-18',type:'Domingo',department:'Teste Sul',presentIds:['p4']},
    {id:'deleted',date:'2026-12-02',type:'Domingo',department:'Teste Norte',presentIds:[],deleted:true},
  ],
  goals:[],pastoralLogs:[],events:[],
};
const pastor:UserSession={code:'EXEMPLO',name:'Pastor Demonstração',role:'Pastor'};
const leader:UserSession={code:'LIDER',name:'Líder Demonstração',role:'Líder',department:'Teste Norte'};

describe('8.5 isolated department portal projection',()=>{
  it('shows only active, non-deleted departments and counts each present person once',()=>{
    const rows=getPortalDepartments(db,pastor,new Date(2026,11,3,12));
    expect(rows).toHaveLength(2);
    const north=rows.find(r=>r.id==='d1')!;
    expect(north.peopleCount).toBe(2);
    expect(north.leaders).toHaveLength(1);
    expect(north.multipliers).toHaveLength(0);
    expect(north.lastDate).toBe('2026-12-01');
    expect(north.lastPresent).toBe(2);
    expect(north.lastRate).toBe(100);
    expect(north.hasRecent).toBe(true);
    expect(north.history.map(h=>h.id)).toEqual(['call1']);
  });
  it('labels old calls as not recent without claiming that the service never happened',()=>{
    const south=getPortalDepartments(db,pastor,new Date(2026,11,3,12)).find(r=>r.id==='d2')!;
    expect(south.lastDate).toBe('2026-11-18');
    expect(south.hasRecent).toBe(false);
    expect(south.peopleCount).toBe(1);
  });
  it('restricts a leader to their own department regardless of other departments',()=>{
    const rows=getPortalDepartments(db,leader,new Date(2026,11,3,12));
    expect(rows.map(r=>r.id)).toEqual(['d1']);
    expect(getPortalDepartments(db,{...leader,department:undefined},new Date(2026,11,3,12))).toEqual([]);
  });
  it('never mutates Supabase-shaped snapshots while computing the view',()=>{
    const snapshot=JSON.stringify(db);
    getPortalDepartments(db,pastor,new Date(2026,11,3,12));
    expect(JSON.stringify(db)).toBe(snapshot);
  });
});
