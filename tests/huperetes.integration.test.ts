import { describe, it, expect } from 'vitest';
import { isHuperete, setHuperete, isGideones } from '../src/portal/Huperetes';
import { buildEntityPatch } from '../src/services/syncEngine';
import type { Person } from '../src/services/db';

const dept='GIDEÕES (VARÕES IEADJOTA)';
const member={id:'p1',name:'Teste',phone:'',department:dept,role:'Membro',status:'Ativo',startDate:'2025-01-01',createdAt:'2025-01-01',version:7} as Person;
describe('Huperetes — classificação por vínculo',()=>{
  it('reconhece Gideões e não confunde outros departamentos',()=>{
    expect(isGideones(dept)).toBe(true);expect(isGideones('Jovens')).toBe(false);
  });
  it('inclui e retira do grupo sem alterar papel, identidade ou outros vínculos',()=>{
    const original={...member,departments:[{department:dept,role:'Membro',subGroup:'Gideões'},{department:'Jovens',role:'Líder'}]} as Person;
    const added=setHuperete(original,dept,true);
    expect(isHuperete(added,dept)).toBe(true);
    expect(added.role).toBe('Membro');expect(added.id).toBe(original.id);
    expect(added.departments?.[1]).toEqual(original.departments?.[1]);
    expect(isHuperete(setHuperete(added,dept,false),dept)).toBe(false);
    expect(original.departments?.[0].subGroup).toBe('Gideões');
  });
  it('usa a fila existente com patch exclusivo do vínculo e preserva a versão base',()=>{
    const changed=setHuperete(member,dept,true);
    expect(buildEntityPatch('people',member,changed)).toEqual({departments:[{department:dept,role:'Membro',subGroup:'Huperetes'}]});
    expect(changed.version).toBe(7);
  });
  it('não adiciona pessoa de outro departamento',()=>{
    const other={...member,department:'Jovens'};
    expect(setHuperete(other,dept,true)).toBe(other);
  });
});
