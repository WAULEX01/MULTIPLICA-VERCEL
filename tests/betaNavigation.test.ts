import { describe, expect, it } from 'vitest';
import { groupBetaNavigation } from '../src/utils/betaNavigation';
describe('Beta menu presentation',()=>{
  const all=['inicio','dashboard','tutorial','agenda','membros','presenca','aniversariantes','radar','departamentos','missoes-especiais','relatorios','configuracoes'].map(id=>({id,label:id}));
  it('preserves all original authorized items and their references exactly once',()=>{
    const items=groupBetaNavigation(all).flatMap(g=>g.items);
    expect(items.map(i=>i.id).sort()).toEqual(all.map(i=>i.id).sort());
    expect(items.every(i=>all.includes(i))).toBe(true);
  });
  it('does not add unauthorized items or mutate input',()=>{
    const allowed=all.filter(i=>!['radar','departamentos','configuracoes','relatorios','missoes-especiais'].includes(i.id));
    const before=JSON.stringify(allowed);
    const result=groupBetaNavigation(allowed).flatMap(g=>g.items);
    expect(result.map(i=>i.id).sort()).toEqual(allowed.map(i=>i.id).sort());
    expect(JSON.stringify(allowed)).toBe(before);
  });
  it('keeps new authorized routes and handles empty menus',()=>{
    expect(groupBetaNavigation([{id:'future'}]).flatMap(g=>g.items)).toEqual([{id:'future'}]);
    expect(groupBetaNavigation([])).toEqual([]);
  });
});
