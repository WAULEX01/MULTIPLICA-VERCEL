// Restricted 8.5 test project only. No production endpoint, no persistent credentials.
const base = 'https://bbhqzjghgcvxftfhdvdy.supabase.co';
const key = "sb_publishable_GnPEA1Ox4HqVlSmOER-zFw_miBnr6AH";
const el = id => document.getElementById(id);
let token = null, expiryTimer, generation = 0, busy = false;
const number = new Intl.NumberFormat('pt-BR');
function status(message) { el('status').textContent = message; }
function clear() {
  generation++; token = null; clearTimeout(expiryTimer);
  el('metrics').replaceChildren(); el('duration').textContent = '';
  el('password').value = ''; el('panel').hidden = true; el('login').hidden = false;
}
async function request(path, body, session) {
  const response = await fetch(base + path, {
    method: 'POST', cache: 'no-store', redirect: 'error', credentials: 'omit',
    signal: AbortSignal.timeout(20000),
    headers: { apikey: key, 'Content-Type': 'application/json', ...(session ? { Authorization: 'Bearer ' + session } : {}) },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.status === 204 ? null : response.json();
}
function card(label, value) {
  const article = document.createElement('article');
  const small = document.createElement('span'); small.textContent = label;
  const strong = document.createElement('strong'); strong.textContent = Number.isFinite(value) ? number.format(value) : '—';
  article.append(small, strong); el('metrics').append(article);
}
async function load() {
  if (!token) return;
  const current = generation, start = performance.now();
  const data = await request('/rest/v1/rpc/mp85_resumo_historico', {}, token);
  if (generation !== current) return;
  const e = data?.entidades ?? {};
  el('metrics').replaceChildren();
  card('Pessoas — registros não excluídos', e.people?.ativos);
  card('Departamentos', e.departments?.ativos);
  card('Chamadas registradas', e.attendances?.ativos);
  card('Registros de auditoria', e.activityLogs?.ativos);
  card('Registros pastorais', e.pastoralLogs?.ativos);
  card('Missões semanais', e.weeklyMissions?.ativos);
  card('Eventos', e.events?.ativos);
  card('Operações no histórico', data?.operacoes);
  el('duration').textContent = 'Consulta + apresentação: ' + Math.round(performance.now() - start) + ' ms';
  el('panel').hidden = false; el('login').hidden = true;
  status('Consulta autorizada — cópia do banco real, somente indicadores.');
}
el('login').addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return; busy = true; el('enter').disabled = true;
  const current = generation;
  status('Validando acesso privado...');
  try {
    const auth = await request('/auth/v1/token?grant_type=password', {email:el('email').value.trim(), password:el('password').value});
    el('password').value = '';
    if (generation !== current) return;
    if (!auth?.access_token || !Number.isFinite(auth.expires_in) || auth.expires_in <= 0) throw new Error('invalid');
    token = auth.access_token;
    expiryTimer = setTimeout(() => { clear(); status('Sessão expirada. Entre novamente.'); }, Math.min(auth.expires_in, 3600)*1000);
    await load();
  } catch { clear(); status('Acesso não autorizado ou indisponível. Confira o login e a autorização de teste.'); }
  finally { busy = false; el('enter').disabled = false; }
});
el('refresh').addEventListener('click', async () => {
  if (busy || !token) return; busy = true; el('refresh').disabled = true;
  try { await load(); } catch { clear(); status('Consulta indisponível ou autorização expirada. Entre novamente.'); }
  finally { busy = false; el('refresh').disabled = false; }
});
el('exit').addEventListener('click', async () => {
  const old = token; clear(); status('Sessão local encerrada.');
  if (old) { try { await request('/auth/v1/logout?scope=local', {}, old); } catch {} }
});
window.addEventListener('pagehide', clear);
window.addEventListener('pageshow', event => { if (event.persisted) clear(); });
