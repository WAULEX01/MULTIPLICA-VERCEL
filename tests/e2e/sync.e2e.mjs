// Dois "celulares" (contextos isolados do Chromium) contra RPCs locais, com pessoas fictícias.
// Uso: PGHOST/PGPORT/PGUSER de um Postgres descartável, PLAYWRIGHT_PATH, e as duas versões
// compiladas em /tmp/dist-antes (main) e /tmp/dist-depois com VITE_SUPABASE_URL=http://127.0.0.1:4611.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { sql, start, DB } from './server.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const PORT = 4611, LOCAL = `http://127.0.0.1:${PORT}/`, URL_ = LOCAL;
const A = 'Atalaias de Cristo (Irmãs)', I = 'Integração / Discipulado (Geral IEAD-JK)';
const file = p => readFileSync(p, 'utf8');
const j = v => `$j$${JSON.stringify(v)}$j$::jsonb`;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Porto_Velho' }).format(new Date());
const day = n => new Date(Date.parse(today + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const lastSunday = -new Date(today + 'T12:00:00Z').getUTCDay();

function seed({ indicators = true, revision = true } = {}) {
  sql(`drop database if exists ${DB} with (force)`, 'postgres'); sql(`create database ${DB}`, 'postgres');
  sql(file('tests/sql/stub.sql').replace(/create role \w+;/g, ''));
  sql(file('supabase/migrations/0001_multiplica_v8_core.sql'));
  // Permissões e filtros reais de produção.
  sql(file('tests/sql/funcoes_producao.sql'));
  if (indicators) sql(file('supabase/propostas/02_indicador_oficial.sql'));
  if (revision) sql(file('supabase/propostas/01_ordem_de_revisao.sql'));
  const person = (id, name, department, role = 'Membro', extra = {}) => ({ id, name, phone: '69900000000', department, role, status: 'Ativo', startDate: day(-120), createdAt: day(-120),
    departments: [{ department, role }, ...(extra.also ? [{ department: extra.also, role }] : [])], ...(role !== 'Membro' ? { username: id.toUpperCase(), password: 'teste', passwordChanged: true } : {}) });
  const people = [person('sec', 'Secretaria Teste', I, 'Secretaria Geral'), person('lider', 'Lider Teste', A, 'Líder', { also: I }), person('lider2', 'Lider Dois', I, 'Líder'),
    person('dupla', 'Pessoa Dupla Ficticia', A, 'Membro', { also: I }), person('so-a', 'Pessoa Atalaia Ficticia', A), person('so-i', 'Pessoa Integracao Ficticia', I)];
  const calls = [];
  for (let w = 0; w < 5; w++) {
    calls.push({ id: `a${w}`, date: day(lastSunday - 7 * w), type: 'Domingo', department: A, presentIds: ['so-a'] });
    // Pessoa Dupla só tem presença na Integração, duas semanas atrás.
    calls.push({ id: `i${w}`, date: day(lastSunday - 7 * w), type: 'Domingo', department: I, presentIds: w === 2 ? ['so-i', 'dupla'] : ['so-i'] });
  }
  const depts = [A, I].map((name, n) => ({ id: 'd' + n, name, description: '' }));
  for (const [entity, rows] of [['departments', depts], ['people', people], ['attendances', calls]])
    sql(`insert into mp_entities(entity,entity_id,data) select '${entity}',x->>'id',x from jsonb_array_elements(${j(rows)}) x`);
}
const row = (entity, id) => JSON.parse(sql(`select data||jsonb_build_object('version',version) from mp_entities where entity='${entity}' and entity_id='${id}'`) || 'null');
const write = (entity, id, patch) => sql(`update mp_entities set data=data||${j(patch)}, version=version+1 where entity='${entity}' and entity_id='${id}'`);

let plain, secure;
async function device(version = 'depois', { sw = false } = {}) {
  const browser = sw ? secure : plain;
  // O app não registra service worker em localhost; o teste de PWA usa um nome próprio.
  const URL_ = sw ? `http://app.teste:${PORT}/` : LOCAL;
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, serviceWorkers: sw ? 'allow' : 'block', timezoneId: 'America/Porto_Velho', locale: 'pt-BR' });
  await ctx.addCookies([{ name: 'v', value: version, url: URL_ }]);
  // Nada sai desta máquina.
  await ctx.route(u => !['127.0.0.1', 'app.teste'].includes(u.hostname), r => r.abort());
  const page = await ctx.newPage();
  page.on('dialog', d => { (page.alerts ||= []).push(d.message()); d.accept().catch(() => {}); });
  page.on('pageerror', e => (page.errors ||= []).push(e.message));
  const click = sel => page.locator(sel).first().evaluate(el => el.click());
  const d = { ctx, page, click,
    async login(user) {
      await page.goto(URL_); await page.waitForSelector('#login-username', { timeout: 20000, state: 'attached' });
      await page.fill('#login-username', user, { force: true }); await page.fill('#login-password', 'teste', { force: true });
      await click('button[type=submit]'); await page.waitForSelector('.mp95-version', { timeout: 20000, state: 'attached' }); await d.idle();
    },
    async idle(timeout = 15000) { await page.waitForFunction(() => !JSON.parse(localStorage.getItem('pm_sync_queue') || '[]').some(q => !q.conflict && !q.refusedAt && q.type !== 'activityLogs' && !(q.type === 'people' && q.itemId === JSON.parse(localStorage.multiplica_plus_session || '{}').personId)) && /Online|Banco respondeu|Pendente/.test(document.querySelector('.mp95-version')?.textContent || ''), null, { timeout }); await page.waitForTimeout(700); },
    async go(label) { await page.evaluate(l => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === l || b.textContent.trim().startsWith(l))?.click(), label); await page.waitForTimeout(600); },
    async badge(name) { await d.go('Membros'); return page.evaluate(n => { const c = [...document.querySelectorAll('.people-card')].find(x => x.textContent.includes(n)); return c ? (c.textContent.match(/(Frequente|Sem faltas registradas|Sem dados suficientes|Atenção \(1 Falta\)|Importante \(2 Faltas\)|Crítico \(\d+ Faltas\))( · [a-záú ]+)?/) || [c.textContent])[0].trim() : 'não listada'; }, name); },
    foreground: () => page.evaluate(() => window.dispatchEvent(new Event('focus'))),
    status: () => page.locator('.mp95-version').textContent(),
    queue: () => page.evaluate(() => JSON.parse(localStorage.getItem('pm_sync_queue') || '[]')),
    replica: () => page.evaluate(() => new Promise(r => { const o = indexedDB.open('multiplica_plus_cache', 1); o.onsuccess = () => { const g = o.result.transaction('snapshots').objectStore('snapshots').get('app_database'); g.onsuccess = () => { o.result.close(); r(g.result); }; }; })),
    // Edição feita no app: enfileira como a tela faria e reabre o app.
    async inject(op) { await page.evaluate(op => { const q = JSON.parse(localStorage.getItem('pm_sync_queue') || '[]'); q.push({ id: crypto.randomUUID(), retryCount: 0, timestamp: new Date().toISOString(), generation: 'supabase-master-v800-20260822', clientVersion: 'v9.5.3', deviceId: 'teste', operation: 'UPDATE', ...op }); localStorage.setItem('pm_sync_queue', JSON.stringify(q)); }, op); },
    // Abre a chamada de hoje e marca a pessoa pelo próprio cartão da tela.
    async mark(n) {
      const card = page.locator('[role=checkbox].attendance-card', { hasText: n });
      for (const tab of ['Grupo A', 'Grupo B', 'Outros Perfis']) { if (await card.count()) break; await d.go(tab); }
      await card.first().evaluate(el => el.click());
    },
    async switchDepartment(dept) { await page.locator('.mp95-tools-panel select').first().evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('change', { bubbles: true })); }, dept); await page.waitForTimeout(2500); },
  };
  return d;
}

const results = [];
const only = process.env.ONLY;
async function scenario(name, fn) {
  if (only && !name.includes(only)) return;
  try { const note = await fn(); results.push(['OK', name, note || '']); }
  catch (e) { results.push(['FALHOU', name, String(e.message).split('\n')[0]]); if (process.env.DEBUG) console.error(e); }
  for (const c of [...plain.contexts(), ...secure.contexts()]) await c.close();
  console.log(results.at(-1).join(' | '));
}
const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: obtido ${JSON.stringify(got)}, esperado ${JSON.stringify(want)}`); };
const ok = (v, what) => { if (!v) throw new Error(what); };

const server = await start(PORT, { antes: process.env.DIST_ANTES || '/tmp/dist-antes', depois: process.env.DIST_DEPOIS || '/tmp/dist-depois' });
plain = await chromium.launch();
// Chromium completo: só ele trata a origem de teste como segura e registra o service worker.
secure = await chromium.launch({ channel: 'chromium', args: ['--host-resolver-rules=MAP app.teste 127.0.0.1', `--unsafely-treat-insecure-origin-as-secure=http://app.teste:${PORT}`, '--no-proxy-server'] });
try {
  for (const v of ['antes', 'depois']) await scenario(`[${v}] secretaria e líder veem a mesma pessoa de dois departamentos`, async () => {
    seed(); const s = await device(v), l = await device(v); await s.login('SEC'); await l.login('LIDER');
    const got = [await s.badge('Pessoa Dupla'), await l.badge('Pessoa Dupla')];
    if (v === 'antes') ok(got[0] !== got[1], 'defeito não reproduzido: ' + got); else { eq(got, ['Importante (2 Faltas)', 'Importante (2 Faltas)'], 'indicadores');
      const rep = JSON.stringify((await l.replica()).database.attendances); ok(!rep.includes(I), 'líder recebeu chamada de outro departamento'); }
    return got.join(' × ');
  });

  for (const v of ['antes', 'depois']) await scenario(`[${v}] recusa do banco a registro automático da secretaria`, async () => {
    seed(); const s = await device(v); let pushes = 0; await s.page.route('**/rpc/mp_sync_push', async r => { pushes++; await r.continue(); });
    await s.login('SEC');
    // Tempo de uso acumulado, gravado quando o app vai para segundo plano.
    await s.page.evaluate(() => { localStorage.setItem('pm_activity_heartbeat_v1', JSON.stringify({ personId: 'sec', accumulatedSeconds: 60, lastActive: new Date().toISOString(), lastFlushAt: 0 })); window.dispatchEvent(new Event('pagehide')); });
    pushes = 0; await s.page.waitForTimeout(12000); const st = await s.status(), q = await s.queue();
    ok(q.some(x => x.type === 'people' && x.itemId === 'sec'), 'operação deveria continuar guardada');
    if (v === 'antes') ok(/Pendente/.test(st) && pushes >= 3, `defeito não reproduzido: ${st} ${pushes}`); else ok(/Banco respondeu/.test(st) && pushes <= 2, `${st} ${pushes}`);
    return `${st}; ${pushes} envios em 12 s`;
  });

  await scenario('[depois] sem a função no banco, o app avisa que o cálculo é do aparelho', async () => {
    seed({ indicators: false }); const l = await device(); await l.login('LIDER'); const b = await l.badge('Pessoa Dupla');
    eq(b, 'Crítico (5 Faltas) · cálculo deste aparelho', 'selo'); return b;
  });

  for (const v of ['antes', 'depois']) await scenario(`[${v}] líder troca de departamento e recebe as chamadas antigas`, async () => {
    seed(); const l = await device(v); await l.login('LIDER');
    await l.switchDepartment(I);
    const n = (await l.replica()).database.attendances.filter(a => a.department === I).length;
    if (v === 'antes') eq(n, 0, 'defeito não reproduzido'); else eq(n, 5, 'chamadas da Integração');
    return `${n} de 5 chamadas; selo: ${await l.badge('Pessoa Integracao')}`;
  });

  // Caminho possível (não comprovado) para o caso real: pessoa com faltas aparecer como "Frequente".
  for (const v of ['antes', 'depois']) await scenario(`[${v}] líder vai a outro departamento, reabre o app e volta`, async () => {
    seed(); const l = await device(v); await l.login('LIDER'); await l.switchDepartment(I);
    await l.page.reload(); await l.page.waitForSelector('.mp95-version', { state: 'attached' }); await l.idle();
    await l.switchDepartment(A); const b = await l.badge('Pessoa Dupla'), n = (await l.replica()).database.attendances.filter(a => a.department === A).length;
    if (v === 'antes') eq([b, n], ['Frequente', 0], 'defeito não reproduzido'); else eq([b, n], ['Importante (2 Faltas)', 5], 'selo e chamadas');
    return `${b}; ${n} de 5 chamadas do departamento no aparelho; ${await l.status()}`;
  });

  for (const v of ['antes', 'depois']) await scenario(`[${v}] outra conta entra no mesmo aparelho`, async () => {
    seed(); const d = await device(v); await d.login('SEC');
    await d.inject({ type: 'people', itemId: 'so-a', data: { ...row('people', 'so-a'), phone: '111' }, patch: { phone: '111' }, baseVersion: 1, ...(v === 'depois' ? { ownerId: 'sec', baseValues: { phone: '69900000000' } } : {}) });
    await d.page.evaluate(() => localStorage.removeItem('multiplica_plus_session')); await d.login('LIDER').catch(e => { if (v === 'antes') throw e; }); // na nova, a pendência alheia permanece na fila
    await d.page.waitForTimeout(1500);
    const seen = (await d.replica()).database.attendances.some(a => a.department === I), by = sql("select updated_by from mp_entities where entity_id='so-a'");
    if (v === 'antes') ok(seen && by === 'lider', `defeito não reproduzido: ${seen} ${by}`);
    else { ok(!seen, 'dados da conta anterior continuam na cópia'); eq(by, '', 'alteração enviada por outra conta'); eq((await d.queue()).filter(q => q.ownerId === 'sec').length, 1, 'pendência preservada');
      await d.page.evaluate(() => localStorage.removeItem('multiplica_plus_session')); await d.login('SEC'); eq(row('people', 'so-a').phone, '111', 'envio quando a autora volta'); }
    return v === 'antes' ? 'dados da secretaria visíveis e alteração enviada em nome do líder' : 'isolado; pendência enviada quando a autora voltou';
  });

  await scenario('[depois] troca de conta interrompida não deixa cópia vazia para a conta anterior', async () => {
    seed(); const d = await device(); await d.login('SEC');
    await d.page.route('**/rpc/mp_get_snapshot', r => r.abort()); await d.page.route('**/rpc/mp_pull_changes', r => r.abort());
    // Sai e entra pela própria tela, sem recarregar: a cópia em memória continua a mesma.
    await d.page.evaluate(() => [...document.querySelectorAll('.mp95-tools-panel button')].find(b => b.textContent.includes('Sair')).click());
    await d.page.waitForSelector('#login-username', { state: 'attached' }); await d.page.fill('#login-username', 'LIDER2', { force: true }); await d.page.fill('#login-password', 'teste', { force: true }); await d.click('button[type=submit]');
    await d.page.waitForSelector('.mp95-version', { state: 'attached' }); await d.page.waitForTimeout(1200);
    const mid = await d.replica(); eq([mid.meta, mid.database.attendances.length], [null, 0], 'cópia intermediária');
    await d.page.unroute('**/rpc/mp_get_snapshot'); await d.page.unroute('**/rpc/mp_pull_changes');
    await d.page.evaluate(() => localStorage.removeItem('multiplica_plus_session')); await d.login('SEC');
    const r = (await d.replica()).database; eq([r.people.length, r.attendances.length], [6, 10], 'cópia da secretaria'); return 'cópia completa restaurada';
  });

  for (const v of ['antes', 'depois']) await scenario(`[${v}] cursor adiantado sem os dados (app encerrado durante a gravação)`, async () => {
    seed(); const d = await device(v); await d.login('SEC'); await d.page.goto('about:blank');
    write('attendances', 'a0', { presentIds: ['so-a', 'dupla'] });
    const rev = sql('select max(revision) from mp_entities');
    await d.page.goto(URL_ + 'version.json'); await d.page.evaluate(r => localStorage.setItem('pm_server_revision', r), rev);
    // Reabre sem sinal (caso comum no celular) e a conexão volta em seguida.
    await d.page.addInitScript(() => { let on = false; Object.defineProperty(navigator, 'onLine', { get: () => on }); window.__voltar = () => { on = true; window.dispatchEvent(new Event('online')); }; });
    await d.page.goto(URL_); await d.page.waitForSelector('.mp95-version', { state: 'attached' }); await d.page.waitForTimeout(1200);
    await d.page.evaluate(() => window.__voltar()); await d.page.waitForTimeout(1500); await d.foreground(); await d.page.waitForTimeout(1500);
    const has = (await d.replica()).database.attendances.find(a => a.id === 'a0').presentIds.includes('dupla');
    if (v === 'antes') ok(!has, 'defeito não reproduzido'); else ok(has, 'presença não recebida');
    return has ? 'presença recebida' : 'presença nunca chega; ' + await d.status();
  });

  await scenario('[atualização] aparelho divergente da versão atual se corrige ao receber a nova', async () => {
    seed(); const d = await device('antes'); await d.login('SEC'); await d.page.goto('about:blank');
    write('attendances', 'a0', { presentIds: ['so-a', 'dupla'] }); write('people', 'so-a', { phone: '222' });
    const rev = sql('select max(revision) from mp_entities');
    await d.page.goto(URL_ + 'version.json'); await d.page.evaluate(r => localStorage.setItem('pm_server_revision', r), rev);
    await d.inject({ type: 'people', itemId: 'dupla', data: { ...row('people', 'dupla'), phone: '333' }, patch: { phone: '333' }, baseVersion: 1 });
    await d.ctx.addCookies([{ name: 'v', value: 'depois', url: URL_ }]);
    await d.page.goto(URL_); await d.page.waitForSelector('.mp95-version', { state: 'attached' }); await d.idle();
    const r = (await d.replica()).database; ok(r.attendances.find(a => a.id === 'a0').presentIds.includes('dupla'), 'chamada'); eq(r.people.find(p => p.id === 'so-a').phone, '222', 'telefone');
    eq(row('people', 'dupla').phone, '333', 'pendência antiga enviada');
    const rep = await d.page.evaluate(() => JSON.parse(localStorage.getItem('pm_reconcile_report')));
    eq(rep.entities.attendances.antigos, 1, 'relatório registra a divergência'); return JSON.stringify(rep.entities.attendances) + ' registrado antes da correção';
  });

  await scenario('[depois] edição offline, reconexão, envio e confirmação nos dois aparelhos', async () => {
    seed(); const l = await device(), s = await device(); await l.login('LIDER'); await s.login('SEC');
    await l.ctx.setOffline(true);
    await l.go('Chamadas'); await l.page.waitForTimeout(500);
    await l.mark('Pessoa Dupla');
    await l.page.waitForTimeout(800);
    const q = await l.queue(); ok(q.some(x => x.type === 'attendances' && JSON.stringify(x.patch).includes('dupla')), 'marcação não entrou na fila: ' + q.map(x => x.type));
    const off = await l.status(); ok(/Offline/.test(off), off);
    await l.ctx.setOffline(false); await l.idle(); await s.foreground(); await s.page.waitForTimeout(2500);
    const id = q.find(x => x.type === 'attendances').itemId; ok(row('attendances', id).presentIds.includes('dupla'), 'servidor não recebeu');
    ok((await s.replica()).database.attendances.find(a => a.id === id)?.presentIds.includes('dupla'), 'outro aparelho não recebeu');
    const b = [await s.badge('Pessoa Dupla'), await l.badge('Pessoa Dupla')]; eq(b[0], b[1], 'indicadores após a marcação'); return `${off} → ${await l.status()}; ${b.join(' × ')}`;
  });

  for (const v of ['antes', 'depois']) await scenario(`[${v}] sinal cai após o envio e a pessoa continua marcando`, async () => {
    seed(); const d = await device(v); await d.login('LIDER'); let lost = false, signal = true;
    await d.page.route('**/rpc/mp_sync_push', async r => { if (!lost && r.request().postData().includes('presentIds')) { lost = true; signal = false; await r.fetch(); await r.abort(); } else if (!signal) await r.abort(); else await r.continue(); });
    await d.go('Chamadas'); await d.page.waitForTimeout(500);
    await d.mark('Pessoa Dupla'); await d.page.waitForFunction(() => true); for (let i = 0; i < 40 && !lost; i++) await d.page.waitForTimeout(50);
    await d.page.waitForTimeout(500); await d.mark('Lider Teste'); await d.page.waitForTimeout(600); signal = true; await d.foreground();
    await d.idle(30000); await d.page.waitForTimeout(1000);
    const all = JSON.stringify(JSON.parse(sql("select jsonb_agg(data->'presentIds') from mp_entities where entity='attendances' and updated_by='lider'")));
    ok(all.includes('dupla'), 'primeira marcação'); const second = all.includes('"lider"');
    if (v === 'antes') ok(!second, 'defeito não reproduzido'); else ok(second, 'segunda marcação perdida');
    return second ? 'as duas marcações confirmadas' : 'segunda marcação perdida sem aviso, fila vazia';
  });

  for (const v of ['antes', 'depois']) await scenario(`[${v}] duas pessoas mudam o mesmo telefone; a offline é mais antiga`, async () => {
    seed(); const d = await device(v); await d.login('SEC');
    await d.inject({ type: 'people', itemId: 'so-a', data: { ...row('people', 'so-a'), phone: 'OFFLINE' }, patch: { phone: 'OFFLINE' }, baseVersion: 1, baseValues: { phone: '69900000000' }, ownerId: 'sec' });
    write('people', 'so-a', { phone: 'NOVO', address: 'Rua Nova' });
    await d.page.reload(); await d.page.waitForSelector('.mp95-version', { state: 'attached' }); await d.idle(); await d.page.waitForTimeout(3000);
    const phone = row('people', 'so-a').phone;
    if (v === 'antes') { eq(phone, 'OFFLINE', 'defeito não reproduzido'); return 'alteração antiga sobrescreveu a mais recente sem aviso'; }
    eq(phone, 'NOVO', 'banco preservado'); ok(/Pendente/.test(await d.status()), 'conflito visível no estado');
    await d.go('Configurações'); const text = await d.page.locator('[aria-label="Alteração em conflito"]').first().textContent(); ok(text.includes('OFFLINE') && text.includes('NOVO'), text);
    if (process.env.SHOTS) await d.page.locator('.mp95-panel').nth(1).screenshot({ path: process.env.SHOTS + '/conflito.png' });
    await d.page.getByRole('button', { name: 'Enviar o deste aparelho' }).first().evaluate(b => b.click()); await d.idle(); await d.page.waitForTimeout(1500);
    eq([row('people', 'so-a').phone, row('people', 'so-a').address], ['OFFLINE', 'Rua Nova'], 'após escolha'); return 'retida, mostrada e resolvida por escolha; endereço do outro aparelho preservado';
  });

  await scenario('[depois] banco falha com internet ativa', async () => {
    seed(); const d = await device(); await d.login('SEC'); await d.page.route('**/rest/v1/rpc/**', r => r.fulfill({ status: 500, body: '{"message":"x"}' }));
    await d.foreground(); await d.page.waitForTimeout(1800); const st = await d.status(); ok(/Sem confirmação/.test(st), st); const b = await d.badge('Pessoa Dupla'); eq(b, 'Importante (2 Faltas)', 'mantém último oficial'); return st;
  });

  await scenario('[depois] resposta completa vazia ou quebrada não apaga a cópia', async () => {
    seed(); const d = await device(); await d.login('SEC');
    await d.page.route('**/rpc/mp_get_snapshot', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ people: [], attendances: [], server_revision: 999 }) }));
    await d.go('Configurações'); await d.page.getByRole('button', { name: 'Conferir com o banco' }).evaluate(b => b.click()); await d.page.waitForTimeout(1500);
    const r = (await d.replica()).database; eq([r.people.length, r.attendances.length], [6, 10], 'cópia local'); return 'cópia mantida; ' + await d.status();
  });

  await scenario('[depois] exclusão lógica chega ao outro aparelho', async () => {
    seed(); const d = await device(); await d.login('SEC'); sql("update mp_entities set deleted=true, version=version+1 where entity_id='so-a'");
    await d.foreground(); await d.page.waitForTimeout(2000); eq(await d.badge('Pessoa Atalaia'), 'não listada', 'lista'); return 'removida da lista sem apagar o registro';
  });

  await scenario('[depois] PWA: reabre offline e atualiza ao voltar ao primeiro plano', async () => {
    seed(); const d = await device('depois', { sw: true }); await d.login('SEC'); await d.page.evaluate(() => navigator.serviceWorker.ready); await d.page.reload(); await d.page.waitForSelector('.mp95-version', { state: 'attached' }); await d.idle(); await d.go('Membros'); await d.page.waitForTimeout(800);
    await d.ctx.setOffline(true); await d.page.reload(); await d.page.waitForSelector('.mp95-version', { state: 'attached', timeout: 15000 }); await d.page.waitForTimeout(800);
    const off = await d.badge('Pessoa Dupla'); eq(off, 'Importante (2 Faltas) · último valor oficial', 'offline');
    write('attendances', 'a0', { presentIds: ['so-a', 'dupla'] }); await d.ctx.setOffline(false); await d.page.waitForTimeout(1800); await d.foreground(); await d.page.waitForTimeout(3000);
    const on = await d.badge('Pessoa Dupla'); eq(on, 'Sem faltas registradas', 'online'); return `${off} → ${on}`;
  });

  for (const v of ['antes', 'depois']) await scenario(`[${v}] secretaria edita o cadastro de um líder`, async () => {
    seed(); const d = await device(v); await d.login('SEC'); await d.go('Membros');
    const pass = () => sql("select data->>'password' from mp_entities where entity='people' and entity_id='lider'"); const before = pass();
    await d.page.evaluate(() => [...document.querySelectorAll('.people-card-summary')].find(x => /Lider Teste/i.test(x.textContent)).click()); await d.page.waitForTimeout(400);
    await d.page.evaluate(() => [...document.querySelectorAll('.people-card')].find(x => /Lider Teste/i.test(x.textContent)).querySelectorAll('button').forEach(b => { if (b.textContent.trim() === 'Editar') b.click(); })); await d.page.waitForTimeout(500);
    await d.page.locator('.modal-content form').first().evaluate(f => { const phone = [...f.querySelectorAll('input')].find(i => i.value.replace(/\D/g, '') === '69900000000'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(phone, '69911110000'); phone.dispatchEvent(new Event('input', { bubbles: true })); f.requestSubmit(); });
    await d.page.waitForTimeout(3000); eq(row('people', 'lider').phone, '69911110000', 'telefone editado');
    const kept = pass() === before; if (v === 'antes') ok(!kept, 'defeito não reproduzido'); else ok(kept, 'senha foi trocada');
    return kept ? 'telefone salvo e senha preservada' : 'telefone salvo e senha do líder trocada sem aviso';
  });

  await scenario('[depois] diagnóstico não contém dados pessoais', async () => {
    seed(); const d = await device(); await d.login('LIDER'); await d.go('Configurações'); await d.page.getByRole('button', { name: 'Copiar diagnóstico' }).evaluate(b => b.click()); await d.page.waitForTimeout(600);
    const t = await d.page.locator('textarea[aria-label^="Diagnóstico"]').inputValue(); const token = await d.page.evaluate(() => JSON.parse(localStorage.multiplica_plus_session).sessionToken);
    for (const x of ['Ficticia', 'Lider Teste', '699000', token, 'so-a']) ok(!t.includes(x), 'vazou ' + x.slice(0, 8)); JSON.parse(t);
    if (process.env.SHOTS) await d.page.locator('.mp95-panel').nth(1).screenshot({ path: process.env.SHOTS + '/painel.png' });
    return Object.keys(JSON.parse(t)).length + ' campos técnicos';
  });
} finally { await plain.close(); await secure.close(); server.close(); }
const failed = results.filter(r => r[0] !== 'OK').length;
console.log(`\n${results.length - failed}/${results.length} cenários`);
process.exit(failed ? 1 : 0);
