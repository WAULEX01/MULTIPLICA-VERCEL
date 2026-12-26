import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: vi.fn() }) }));
import { calculateConsecutiveAbsences, hasUsableAttendance, isSameDepartment, personInDepartment } from '../../src/services/db';

// Só roda com MP_TEST_PG apontando para um Postgres DESCARTÁVEL (diretório de socket local).
// Precisa de tests/sql/funcoes_producao.sql, exportado com supabase/propostas/00_exportar_antes.sql
// e mantido fora do Git.
const host = process.env.MP_TEST_PG || '';
const DB = 'mp_teste_indicadores';
const psql = (sql: string, db = DB) => execFileSync('psql', ['-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, '-f', '-'],
  { input: sql, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const file = (path: string) => readFileSync(path, 'utf8');
const lit = (v: unknown) => `$j$${JSON.stringify(v)}$j$::jsonb`;

const D = ['Atalaias de Cristo (Irmãs)', 'Integração / Discipulado (Geral IEAD-JK)', 'Novo Alvorecer (Jovens)',
  'Geração de Davi (Adolescentes)', 'GIDEÕES (VARÕES IEADJOTA)', 'REDENÇÃO DA CRIANÇA E DO ADOLESCENTE'];
const today = () => psql("select to_char(now() at time zone 'America/Porto_Velho','YYYY-MM-DD')");
const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

describe.skipIf(!host.startsWith('/'))('SQL em Postgres descartável', () => {
  let people: any[] = [];
  let calls: any[] = [];
  let now = '';

  beforeAll(() => {
    process.env.PGHOST = host;
    psql(`drop database if exists ${DB}`, 'postgres');
    psql(`create database ${DB}`, 'postgres');
    psql(file('tests/sql/stub.sql').replace(/create role \w+;/g, ''));
    psql(file('supabase/migrations/0001_multiplica_v8_core.sql'));
    psql(file('tests/sql/funcoes_producao.sql'));
    psql(file('supabase/propostas/02_indicador_oficial.sql'));
    now = today();
    people = Array.from({ length: 300 }, (_, i) => {
      const department = pick(D);
      const extra = rnd() < 0.4 ? [{ department: pick(D), role: 'Membro' }] : [];
      return { id: `p${i}`, name: `Pessoa Fictícia ${i}`, department, departments: [{ department, role: 'Membro' }, ...extra],
        role: 'Membro', status: 'Ativo', startDate: rnd() < 0.1 ? '' : addDays(now, -Math.floor(rnd() * 200)) };
    });
    calls = Array.from({ length: 220 }, (_, i) => {
      const department = pick(D);
      const mine = people.filter(p => personInDepartment(p, department));
      return { id: `c${i}`, department, date: addDays(now, 5 - Math.floor(rnd() * 200)), type: 'Domingo',
        presentIds: rnd() < 0.08 ? [] : mine.filter(() => rnd() < 0.25).map(p => p.id), deleted: rnd() < 0.05 };
    });
    const staff = [
      { id: 'sec', role: 'Secretaria Geral', department: D[1] }, { id: 'lider', role: 'Líder', department: D[0] },
      { id: 'mult', role: 'Multiplicador', department: D[0] }, { id: 'exlider', role: 'Membro', department: D[0] },
    ].map(p => ({ ...p, name: p.id, status: 'Ativo', startDate: '2026-01-01' }));
    psql(`insert into mp_entities(entity,entity_id,data) select 'people',x->>'id',x from jsonb_array_elements(${lit([...people, ...staff])}) x;
      insert into mp_entities(entity,entity_id,data,deleted) select 'attendances',x->>'id',x,(x->>'deleted')::boolean from jsonb_array_elements(${lit(calls)}) x;
      insert into mp_sessions(token_hash,person_id,role,department) values
        (mp_hash_token('sec'),'sec','Secretaria Geral',null),(mp_hash_token('aparelho-b'),'sec','Secretaria Geral',null),(mp_hash_token('aparelho-c'),'sec','Secretaria Geral',null),(mp_hash_token('lider'),'lider','Líder',${`$d$${D[0]}$d$`}),
        (mp_hash_token('mult'),'mult','Multiplicador',${`$d$${D[0]}$d$`}),(mp_hash_token('exlider'),'exlider','Líder',${`$d$${D[0]}$d$`});`);
  }, 60000);

  const indicators = (token: string) => JSON.parse(psql(`select mp_get_attendance_indicators('${token}')`));

  it('mp_same_department é idêntica a isSameDepartment', () => {
    const names = [...D, 'Jovens', 'JOVENS JK', 'Irmas', 'Homens', 'Gideões', 'Huperetes', 'Obreiros', 'Discipulado', 'Redencao', 'geracao de davi (adolescentes)', 'Todos', ''];
    const rows = JSON.parse(psql(`select jsonb_agg(jsonb_build_array(a,b,mp_same_department(a,b))) from jsonb_array_elements_text(${lit(names)}) a, jsonb_array_elements_text(${lit(names)}) b`));
    for (const [a, b, sql] of rows) expect([a, b, sql]).toEqual([a, b, isSameDepartment(a, b)]);
    expect(rows).toHaveLength(names.length ** 2);
  });

  it('reproduz a regra atual do aplicativo para 300 pessoas fictícias', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(`${now}T15:00:00`));
    try {
      const byId = new Map<string, any>(indicators('sec').items.map((i: any) => [i.id, i]));
      let withAbsence = 0, withoutData = 0;
      for (const p of people) {
        const start = p.startDate || '2026-01-01';
        const got = byId.get(p.id);
        expect([p.id, got.weeks]).toEqual([p.id, calculateConsecutiveAbsences(p.id, p.department, start, calls)]);
        expect([p.id, got.eligible_weeks > 0]).toEqual([p.id, hasUsableAttendance(p.department, start, calls, now)]);
        if (got.weeks > 0) withAbsence++;
        if (got.eligible_weeks === 0) withoutData++;
      }
      expect(withAbsence).toBeGreaterThan(50);
      expect(withoutData).toBeGreaterThan(0);
    } finally { vi.useRealTimers(); }
  });

  it('líder e secretaria recebem o mesmo número, e o líder só as pessoas do seu escopo', () => {
    const all = new Map<string, any>(indicators('sec').items.map((i: any) => [i.id, i]));
    const leader = indicators('lider').items;
    expect(leader.length).toBeGreaterThan(10);
    for (const item of leader) expect(item).toEqual(all.get(item.id));
    const allowed = new Set([...people.filter(p => personInDepartment(p, D[0])).map(p => p.id), 'lider', 'mult', 'exlider']);
    expect(new Set(leader.map((i: any) => i.id))).toEqual(allowed);
    expect(Object.keys(leader[0]).sort()).toEqual(['department', 'eligible_weeks', 'id', 'weeks']);
  });

  it('recusa sessão inválida e função alterada; multiplicador segue o departamento', () => {
    expect(indicators('nao-existe')).toEqual({ error: 'SESSION_INVALID' });
    expect(indicators('exlider')).toEqual({ error: 'ACCESS_CHANGED' });
    expect(indicators('mult').items).toEqual(indicators('lider').items);
    expect(psql("select has_function_privilege('anon','mp_same_department(text,text)','execute')")).toBe('f');
  });

  it('não altera nenhum dado', () => {
    const digest = () => psql("select md5(string_agg(entity||entity_id||version||revision||data::text,'' order by entity,entity_id)) from mp_entities");
    const before = digest(); indicators('sec'); indicators('lider');
    expect(digest()).toBe(before);
  });

  // Aparelhos diferentes têm sessões diferentes (a mesma sessão se serializa sozinha).
  const op = (id: string, token: string) => `mp_sync_push('${token}', ${lit([{ operation_id: 'op-' + id, entity: 'events', entity_id: id, operation: 'CREATE', patch: { title: id }, base_version: 0 }])})`;
  const session = (sql: string) => {
    const child = spawn('psql', ['-qAt', '-d', DB, '-f', '-'], { env: process.env });
    child.stdin.end(sql);
    return new Promise<void>((resolve, reject) => child.on('exit', code => code ? reject(new Error(`psql ${code}`)) : resolve()));
  };
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
  /** B reserva a revisão e demora a confirmar; A grava depois. Um aparelho consulta no meio. */
  const race = async (tag: string) => {
    const start = Number(psql('select coalesce(max(revision),0) from mp_entities'));
    // B: insere e só dispara o sinal (linha única) ao fim. O atraso fica entre a reserva e o sinal.
    psql(`create or replace function atraso() returns trigger language plpgsql as $f$ begin if new.entity_id like 'lento%' then perform pg_sleep(1.2); end if; return new; end $f$;
          drop trigger if exists mp_entities_c_atraso on mp_entities;
          create trigger mp_entities_c_atraso after insert on mp_entities for each row execute function atraso();`);
    const slow = session(`select ${op('lento-' + tag, 'sec')};`);
    await wait(400);
    const fast = session(`select ${op('rapido-' + tag, 'aparelho-b')};`);
    await wait(400);
    const pull = (since: number) => JSON.parse(psql(`select mp_pull_changes('aparelho-c', ${since})`));
    const seen = new Set<string>();
    const first = pull(start);
    (first.changes.events || []).forEach((e: any) => seen.add(e.title));
    await Promise.all([slow, fast]);
    const second = pull(first.server_revision);
    (second.changes.events || []).forEach((e: any) => seen.add(e.title));
    return seen;
  };

  it('DEFEITO ATUAL: envio simultâneo faz um aparelho perder uma alteração para sempre', async () => {
    const seen = await race('antes');
    expect(seen.has('rapido-antes')).toBe(true);
    expect(seen.has('lento-antes')).toBe(false);
  }, 20000);

  it('com a proposta 01, as duas alterações chegam', async () => {
    psql(file('supabase/propostas/01_ordem_de_revisao.sql'));
    const seen = await race('depois');
    expect([...seen].sort()).toEqual(['lento-depois', 'rapido-depois']);
  }, 20000);

  it('responde rápido com 1.500 pessoas e 1.200 chamadas', () => {
    psql(`insert into mp_entities(entity,entity_id,data) select 'people','g'||i,jsonb_build_object('name','x','department',(array[${D.map(d => `$d$${d}$d$`).join(',')}])[1+i%6],'status','Ativo','role','Membro','startDate','2026-01-01') from generate_series(1,1200) i;
      insert into mp_entities(entity,entity_id,data) select 'attendances','gc'||i,jsonb_build_object('department',(array[${D.map(d => `$d$${d}$d$`).join(',')}])[1+i%6],'date',to_char(date '${now}'-(i%350),'YYYY-MM-DD'),'presentIds',(select jsonb_agg('g'||(6*k+i%6)) from generate_series(1,80) k)) from generate_series(1,1000) i; analyze mp_entities;`);
    const t = performance.now();
    const result = indicators('sec');
    const ms = performance.now() - t;
    console.log(`indicadores: ${result.items.length} pessoas em ${Math.round(ms)} ms, ${Math.round(JSON.stringify(result).length / 1024)} KB`);
    expect(ms).toBeLessThan(2000);
  }, 30000);

  it('as reversões restauram o estado anterior', () => {
    psql(file('supabase/propostas/02_reverter.sql').replace(/drop function if exists public.mp_same_department.*/, ''));
    expect(psql("select to_regprocedure('mp_get_attendance_indicators(text)') is null")).toBe('t');
    psql(file('supabase/propostas/01_reverter.sql'));
    expect(psql("select pg_get_functiondef('mp_entity_before_write()'::regprocedure) not like '%advisory%'")).toBe('t');
  });
});
