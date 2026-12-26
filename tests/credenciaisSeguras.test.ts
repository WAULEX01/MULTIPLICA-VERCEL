import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateTemporaryPassword, needsNewCredentials, rememberTemporaryPassword, temporaryPasswordLine } from '../src/utils/temporaryPassword';
import { CENSUS_DATA } from '../src/services/census_data';

describe('credenciais e dados pessoais', () => {
  it('editar um líder não troca a senha dele', () => {
    // O servidor nunca envia `password`; antes isso era lido como "sem senha".
    expect(needsNewCredentials({ username: 'LIDER_TESTE' }, 'Líder')).toBe(false);
    expect(needsNewCredentials({}, 'Líder')).toBe(true);
    expect(needsNewCredentials({}, 'Membro')).toBe(false);
    const people = readFileSync('src/views/PeopleListView.tsx', 'utf8');
    expect(people).toContain('needsNewCredentials(editingPerson, formRole)');
    expect(people).not.toContain('editingPerson.password');
  });
  it('a otimização do banco não redefine senhas', () => {
    expect(readFileSync('src/views/SettingsView.tsx', 'utf8')).not.toMatch(/updated\.password/);
  });
  it('senhas temporárias são individuais e sem caracteres ambíguos', () => {
    const all = Array.from({ length: 500 }, () => generateTemporaryPassword());
    expect(new Set(all).size).toBe(500);
    for (const p of all) expect(p).toMatch(/^[a-hjkmnp-z2-9]{10}$/);
  });
  it('mensagem só mostra a senha recém-criada', () => {
    expect(temporaryPasswordLine('x')).not.toContain('Temporária');
    rememberTemporaryPassword('x', 'abc');
    expect(temporaryPasswordLine('x')).toContain('abc');
  });
  it('o código não traz cadastros nem senha padrão', () => {
    expect(CENSUS_DATA).toEqual([]);
    let found = '';
    // git grep sai com código 1 quando não encontra nada, que é o esperado.
    try { found = execFileSync('git', ['grep', '-lE', 'mudar[0-9]{3}|initial_people', '--', 'src', 'public', 'supabase'], { encoding: 'utf8' }).trim(); } catch (e: any) { if (e.status !== 1) throw e; }
    expect(found).toBe('');
  });
});
