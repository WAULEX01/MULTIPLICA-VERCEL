// Phase 4 design: route grants are supplied by a verified server session.
 // This is a UI restriction only; server-side data and mutations still require authorization.
import type { UserSession } from '../services/db';
export const ORIGINAL_PORTAL_VIEWS = ['inicio','dashboard','membros','presenca','radar','departamentos','relatorios','agenda','aniversariantes','missoes-especiais','tutorial','administracao','central-cuidados','controle-chamadas','ranking-departamentos','relatorio-cuidado','configuracoes'] as const;
export type OriginalPortalView=typeof ORIGINAL_PORTAL_VIEWS[number];
export type PortalIdentity=Pick<UserSession,'personId'|'role'|'department'|'name'>;
const globalRoles=new Set(['Pastor Admin','Pastor','Secretaria Geral']);
const scopedRoles=new Set(['Líder','Multiplicador']);
const managementViews=new Set<OriginalPortalView>(['administracao','controle-chamadas','ranking-departamentos','departamentos','configuracoes']);
const multiplierDenied=new Set<OriginalPortalView>(['radar','relatorios','missoes-especiais','central-cuidados','relatorio-cuidado']);
export function allowedOperationalViews(identity:PortalIdentity|null,verifiedServerGrants:readonly string[]):OriginalPortalView[]{
  if(!identity?.personId||!identity.name?.trim())return [];
  const global=globalRoles.has(identity.role);
  const scoped=scopedRoles.has(identity.role);
  // No authorization model yet for demo-only departmental secretary or Membro.
  if(!global&&(!scoped||!identity.department?.trim()))return [];
  const grants=new Set(verifiedServerGrants);
  return ORIGINAL_PORTAL_VIEWS.filter(view=>{
    if(!grants.has(view))return false;
    if(!global&&managementViews.has(view))return false;
    if(identity.role==='Multiplicador'&&multiplierDenied.has(view))return false;
    return true;
  });
}
