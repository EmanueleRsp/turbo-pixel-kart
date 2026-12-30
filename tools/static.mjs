// Server statico per provare i moduli prima del server vero: node tools/static.mjs [porta]
// Serve client/ su /, shared/ su /shared/, tools/ su /tools/, test/ su /test/ (solo 127.0.0.1).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
http.createServer(async (q, r) => {
  // Il gioco chiede sempre la sua versione: qui gli aggiornamenti non ci sono, e si risponde come un server che non ha ancora controllato.
  if (q.url === '/api/version') { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ version, host: false, latest: null, news: [], canUpdate: false, reason: '', code: 'guest', commands: [], checkedAt: null, checking: false, failed: false, auto: false })); return; }
  let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (p.endsWith('/')) p += 'index.html';
  const f = /^\/(shared|tools|test)\//.test(p) ? join(root, p) : join(root, 'client', p);
  try { const b = await readFile(f); r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); }
  catch { r.writeHead(404); r.end(); }
}).listen(+process.argv[2] || 4300, '127.0.0.1', function () { console.log('http://127.0.0.1:' + this.address().port); });
