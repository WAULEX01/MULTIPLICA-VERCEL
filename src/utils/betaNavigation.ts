// Presentation only: group items AFTER the original permission filter.
const groups = [
  { label:'Acompanhamento', ids:['inicio','dashboard','membros','presenca','radar'] },
  { label:'Gestão', ids:['departamentos','relatorios'] },
  { label:'Programação e serviços', ids:['agenda','aniversariantes','missoes-especiais'] },
  { label:'Aplicativo', ids:['tutorial','configuracoes'] },
];
export function groupBetaNavigation<T extends { id: string }>(allowed: readonly T[]) {
  const seen = new Set<string>();
  const result = groups.map(group => ({
    label:group.label,
    items:group.ids.flatMap(id=>{
      const item=allowed.find(item=>item.id===id);
      if(!item||seen.has(id))return [];
      seen.add(id);
      return [item];
    })
  })).filter(group=>group.items.length>0);
  const remaining=allowed.filter(item=>!seen.has(item.id));
  if(remaining.length)result.push({label:'Outras áreas',items:[...remaining]});
  return result;
}
