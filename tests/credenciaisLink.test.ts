import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Endereço oficial nas mensagens de credenciais', () => {
  it('usa o domínio oficial em todos os modelos de mensagem', () => {
    const dashboard = readFileSync('src/views/DashboardView.tsx', 'utf8');
    const people = readFileSync('src/views/PeopleListView.tsx', 'utf8');
    const sources = dashboard + '\n' + people;
    expect(sources).not.toContain('multiplica-plus-ieadjota.vercel.app');
    const messages = sources.match(/Acesse o app:\* https:\/\/multiplicaplus\.com\.br/g) || [];
    expect(messages).toHaveLength(4);
  });
});
