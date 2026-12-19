import { describe, it, expect } from 'vitest';
import type { AppDatabase, UserSession } from '../src/services/db';
import { buildCareReport } from '../src/portal/CareReport';
import { canReviewCalls, departmentCallSummary, monthlyDepartmentRanking } from '../src/portal/DepartmentFollowup';
import { getBirthdays } from '../src/views/BirthdaysView';
import { welcomeContact } from '../src/utils/welcomeContact';
import { weeklyBadge } from '../src/portal/RadarSummary';

const day = '2025-01-05';
const sunday = { department:'A', date:day, type:'Domingo', presentIds:['1','2'] };
function fixture(...calls:unknown[]) {
  return {
    departments:[{id:'a',name:'A'},{id:'b',name:'B'}],
    people:['1','2','3','4'].map(id=>({id,name:id,status:'Ativo',department:'A',
      startDate:id==='4'?'2025-01-06':'2024-01-01',birthDate:id==='1'?'2000-01-02':'2000-01-15'})),
    attendances:calls,
  } as unknown as AppDatabase;
}

describe('Portal em produção',()=>{
  it('não infere faltas sem registro do departamento nem com registros divergentes',()=>{
    const db = fixture(sunday,{...sunday,presentIds:['1']});
    expect(buildCareReport(db,'B',day,'Domingo').ready).toBe(false);
    expect(buildCareReport(db,'A',day,'Domingo')).toMatchObject({conflicting:true,ready:false,absent:[]});
  });
  it('aceita ordem diferente, desconsidera exclusões e respeita a data de ingresso',()=>{
    const db=fixture(sunday,{...sunday,presentIds:['2','1']},{...sunday,deleted:true,presentIds:['3']});
    const report=buildCareReport(db,'A',day,'Domingo');
    expect(report.ready).toBe(true);
    expect(report.absent.map(p=>p.id)).toEqual(['3']);
  });
  it('não conta EBD como culto de domingo, nem cobra chamadas antes do encerramento',()=>{
    const db=fixture({...sunday,type:'EBD'});
    expect(departmentCallSummary(db,day,'Domingo',day).pending).toBe(0);
    expect(departmentCallSummary(db,day,'Domingo','2025-01-06').pending).toBe(2);
  });
  it('não duplica extras nem inclui datas futuras',()=>{
    const extra={...sunday,type:'EBD'};
    const db=fixture(sunday,extra,extra,{...sunday,date:'2025-01-09',type:'Quinta'});
    expect(monthlyDepartmentRanking(db,'2025-01','2025-01-06')[0]).toMatchObject({completed:1,expected:2,extras:1,score:2});
  });
  it('exclui registros apagados e futuros do selo semanal',()=>{
    const db=fixture(sunday,{...sunday,date:'2025-01-12',deleted:true,presentIds:['3']},{...sunday,date:'2025-02-02',presentIds:['3']});
    expect(weeklyBadge(db,{role:'Líder',department:'A'} as UserSession,'2025-01-13')).toBe(1);
  });
  it('restringe a gestão aos perfis existentes',()=>{
    for(const role of ['Líder','Membro','Multiplicador']) expect(canReviewCalls({role} as UserSession)).toBe(false);
    expect(canReviewCalls({role:'Secretaria Geral'} as UserSession)).toBe(true);
  });
  it('não duplica o DDI e rejeita telefones incompletos',()=>{
    expect(welcomeContact('+55 (69) 90000-0000')?.number).toBe('5569900000000');
    expect(welcomeContact('123')).toBeNull();
    expect(welcomeContact()).toBeNull();
  });
  it('inclui janeiro nos próximos sete dias em dezembro e respeita o departamento',()=>{
    const date=new Date(2025,11,30);
    const entries=(department:string)=>getBirthdays(fixture(),{role:'Líder',department} as UserSession,date);
    expect(entries('A').filter(x=>x.inNextWeek)).toHaveLength(1);
    expect(entries('B')).toHaveLength(0);
  });
});
