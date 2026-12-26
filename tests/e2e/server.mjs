// Servidor local de teste: arquivos do app + RPCs num Postgres DESCARTÁVEL. Nunca fala com o Supabase.
import http from 'node:http';
import { execFile, execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
export const DB = 'mp_teste_e2e';
if (!(process.env.PGHOST || '').startsWith('/')) throw new Error('PGHOST deve ser o socket de um Postgres descartável');
export const sql = (text, db = DB) => execFileSync('psql', ['-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, '-f', '-'], { input: text, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const q = v => v === null ? 'null' : `$q$${typeof v === 'object' ? JSON.stringify(v) : v}$q$` + (typeof v === 'object' ? '::jsonb' : typeof v === 'number' ? '::bigint' : '');
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
export function start(port, state) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-allow-headers', '*'); res.setHeader('access-control-allow-private-network', 'true');
    if (req.method === 'OPTIONS') { res.setHeader('access-control-allow-headers', req.headers['access-control-request-headers'] || '*'); res.writeHead(204).end(); return; }
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      let body = '';
      req.on('data', c => body += c).on('end', () => {
        const fn = url.pathname.split('/').pop();
        if (!/^mp_[a-z_]+$/.test(fn)) { res.writeHead(404).end(); return; }
        const args = Object.entries(JSON.parse(body || '{}')).map(([k, v]) => `${k} => ${q(v)}`).join(',');
        const child = execFile('psql', ['-qAt', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-f', '-'], { maxBuffer: 1 << 28 }, (err, out, stderr) => {
          const missing = /does not exist/.test(stderr || '');
          res.writeHead(err ? (missing ? 404 : 400) : 200, { 'content-type': 'application/json' });
          res.end(err ? JSON.stringify({ code: missing ? 'PGRST202' : 'P0001', message: stderr }) : out.trim() || 'null');
        });
        child.stdin.end(`select public.${fn}(${args});`);
      });
      return;
    }
    const dist = /v=antes/.test(req.headers.cookie || '') ? state.antes : state.depois;
    let path = join(dist, decodeURIComponent(url.pathname));
    if (!existsSync(path) || statSync(path).isDirectory()) path = join(dist, 'index.html');
    res.writeHead(200, { 'content-type': mime[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(path));
  });
  return new Promise(r => server.listen(port, '127.0.0.1', () => r(server)));
}
