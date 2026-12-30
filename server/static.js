// File statici: client/ su /, shared/ su /shared/. Nient'altro esce da qui.
import { readFile, stat, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, extname, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};
const SAFE = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'SAMEORIGIN' }; // mai dentro la pagina di un altro sito: un clic rubato aggiornerebbe il gioco

export function createStatic(root) {
  const bases = { client: join(root, 'client'), shared: join(root, 'shared') };
  const real = {};
  const cache = new Map(); // percorso → {key, body, etag}

  function fail(res, code, text) {
    res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...SAFE });
    res.end(text);
  }

  /** Percorso richiesto → file dentro una delle due cartelle, o null. */
  async function locate(url) {
    let path;
    try { path = decodeURIComponent(url.split(/[?#]/, 1)[0]); } catch { return null; }
    // Niente barre rovesciate, byte nulli, segmenti che salgono o file nascosti: si rifiuta invece di normalizzare.
    if (!path.startsWith('/') || /[\\\0:]/.test(path)) return null;
    const parts = path.split('/').slice(1);
    if (parts.some((p, i) => p.startsWith('.') || (p === '' && i < parts.length - 1))) return null;
    const base = parts[0] === 'shared' ? 'shared' : 'client';
    if (base === 'shared') parts.shift();
    if (parts.at(-1) === '' || !parts.length) parts.splice(-1, 1, 'index.html');
    const file = join(bases[base], ...parts);
    if (!TYPES[extname(file)]) return null;
    try {
      real[base] ||= await realpath(bases[base]);
      const r = await realpath(file); // un collegamento simbolico non deve portare fuori
      return r.startsWith(real[base] + sep) ? r : null;
    } catch { return null; }
  }

  return async function serve(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('allow', 'GET, HEAD'); return fail(res, 405, 'Metodo non ammesso'); }
    const file = await locate(req.url);
    if (!file) return fail(res, 404, 'Non trovato');
    try {
      const st = await stat(file);
      if (!st.isFile()) return fail(res, 404, 'Non trovato');
      const key = `${st.mtimeMs}:${st.size}`;
      let c = cache.get(file);
      if (!c || c.key !== key) {
        const body = await readFile(file);
        c = { key, body, etag: `"${createHash('sha1').update(body).digest('base64url').slice(0, 20)}"` };
        cache.set(file, c);
      }
      // no-cache: il browser tiene la copia ma chiede ogni volta se è ancora buona, così un aggiornamento arriva subito.
      const head = { 'content-type': TYPES[extname(file)], etag: c.etag, 'cache-control': 'no-cache', ...SAFE };
      if (req.headers['if-none-match']?.split(/\s*,\s*/).includes(c.etag)) { res.writeHead(304, head); return res.end(); }
      res.writeHead(200, { ...head, 'content-length': c.body.length });
      res.end(req.method === 'HEAD' ? undefined : c.body);
    } catch { if (!res.headersSent) fail(res, 500, 'Errore di lettura'); else res.destroy(); }
  };
}
