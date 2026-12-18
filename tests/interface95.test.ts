import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PortalHome95 } from '../src/views/PortalHome95';
import { LoginView } from '../src/views/LoginView';
import type { AppDatabase, UserSession } from '../src/services/db';

vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: vi.fn() }) }));
const db: AppDatabase = {
  people: [], departments: [], attendances: [], goals: [], pastoralLogs: [],
  activityLogs: [], weeklyMissions: [], specialMissions: [], messageHistory: [], events: [],
};

describe('renderização inicial da interface 9.5', () => {
  it('exibe formulário de acesso e versão', () => {
    const html = renderToStaticMarkup(createElement(LoginView, { db, onLogin: vi.fn() }));
    expect(html).toContain('Nome de Usuário');
    expect(html).toContain('type="password"');
    expect(html).toContain('VERSÃO 9.5');
  });
  it('exibe áreas administrativas para o pastor', () => {
    const session = { name: 'Teste', role: 'Pastor Admin', personId: 'p1', code: 'T' } as UserSession;
    const html = renderToStaticMarkup(createElement(PortalHome95, { db, session, allowed: ['presenca', 'membros', 'dashboard', 'relatorios', 'configuracoes'], onNavigate: vi.fn() }));
    expect(html).toContain('O que vamos fazer hoje?');
    expect(html).toContain('Configurações');
    expect(html).toContain('Relatórios');
  });
  it('omite opções administrativas da página inicial do líder', () => {
    const session = { name: 'Teste', role: 'Líder', department: 'Teste', personId: 'p1', code: 'T' } as UserSession;
    const html = renderToStaticMarkup(createElement(PortalHome95, { db, session, allowed: ['presenca', 'membros'], onNavigate: vi.fn() }));
    expect(html).toContain('Membros');
    expect(html).not.toContain('Configurações');
    expect(html).not.toContain('Departamentos');
  });
});
