// Le quattro chiamate tra la pagina e il server. Versione e novità le legge chiunque giochi; controllare e aggiornare solo il computer che ospita.
import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { VIA } from '../lan/bridge.js';

const TOKENS = 64, TOKEN_MS = 10 * 60 * 1000, BODY = 1024;
const HEAD = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin' };

export const bare = (ip = '') => ip.replace(/^::ffff:/i, '');
const loopback = (ip) => ip === '::1' || /^127\.\d+\.\d+\.\d+$/.test(ip);
export const ownAddress = (ip) => Object.values(networkInterfaces()).some((list) => list?.some((a) => a.address === ip));

/**
 * Chi chiede: 'host' solo se il collegamento parte da questo computer, l'indirizzo nella barra è localhost su questa porta e la pagina è la nostra.
 * Un sito aperto nel browser di chi ospita arriva da questo computer, ma con un altro Origin; un nome che punta qui ha un altro Host; ciò che passa
 * da un intermediario porta le sue intestazioni.
 */
export function whoAsks(req) {
  const ip = bare(req.socket.remoteAddress), h = req.headers, { localPort } = req.socket;
  if (h.forwarded || h.via || h['x-forwarded-for'] || h['x-real-ip'] || h['x-forwarded-host'] || h[VIA]) return 'guest';
  if (!loopback(ip)) return ownAddress(ip) ? 'address' : 'guest';
  const host = (h.host ?? '').toLowerCase();
  if (![`localhost:${localPort}`, `127.0.0.1:${localPort}`, `[::1]:${localPort}`, ...(localPort === 80 ? ['localhost', '127.0.0.1', '[::1]'] : [])].includes(host)) return 'address';
  if (h.origin !== undefined && h.origin !== `${req.socket.encrypted ? 'https' : 'http'}://${host}`) return 'guest';
  const site = h['sec-fetch-site'];
  return site === undefined || site === 'same-origin' || site === 'none' ? 'host' : 'guest';
}

/** Legge un corpo JSON piccolo; null se non va bene. */
async function readBody(req) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return null;   // un modulo di un altro sito non può mandarlo
  const parts = [];
  let size = 0;
  for await (const d of req) { size += d.length; if (size > BODY) return null; parts.push(d); }
  try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

/** → handle(req, res): true se la richiesta era sua. */
export function createApi(updater, { now = () => performance.now() } = {}) {
  const tokens = new Map(); // gettone → scadenza, dal più vecchio
  function issue() {
    const t = randomBytes(24).toString('base64url');
    tokens.set(t, now() + TOKEN_MS);
    while (tokens.size > TOKENS) tokens.delete(tokens.keys().next().value);
    return t;
  }
  function spend(t) {
    const until = typeof t === 'string' ? tokens.get(t) : undefined;
    return tokens.delete(t) && until > now();
  }
  const send = (res, code, body, head = {}) => { res.writeHead(code, { ...HEAD, ...head }); res.end(JSON.stringify(body)); };

  async function answer(req, res, path) {
    const who = whoAsks(req), post = req.method === 'POST';
    if (path === '/api/version' && req.method === 'GET') {
      const v = await updater.view(who);
      return send(res, 200, who === 'host' ? { ...v, token: issue() } : v);
    }
    if (path === '/api/update' && req.method === 'GET') return who === 'host' ? send(res, 200, updater.progress()) : send(res, 403, { error: 'Solo dal computer che ospita.' });
    if (post && (path === '/api/check' || path === '/api/update')) {
      // Il browser scrive sempre Origin su una POST: se manca, non è la nostra pagina.
      if (who !== 'host' || !req.headers.origin) return send(res, 403, { error: 'Solo dal computer che ospita.' }, { connection: 'close' });
      const body = await readBody(req);
      if (!body) return send(res, 400, { error: 'Richiesta non valida.' }, { connection: 'close' });
      if (!spend(body.token)) return send(res, 403, { error: 'Richiesta scaduta: riprova.' });
      if (path === '/api/check') {
        if (typeof body.auto === 'boolean') updater.setAuto(body.auto);
        if (body.auto !== false) updater.check();
        return send(res, 202, { checking: body.auto !== false });
      }
      const no = await updater.update();
      return no ? send(res, 409, { error: no.reason, code: no.code }) : send(res, 202, { step: updater.progress().step, error: '' });
    }
    const known = path === '/api/version' ? 'GET' : path === '/api/update' ? 'GET, POST' : path === '/api/check' ? 'POST' : '';
    return known ? send(res, 405, { error: 'Metodo non ammesso.' }, { allow: known, connection: 'close' }) : send(res, 404, { error: 'Non trovato.' });
  }

  return function handle(req, res) {
    const path = req.url.split('?', 1)[0];
    if (!path.startsWith('/api/')) return false;
    answer(req, res, path).catch(() => { if (!res.headersSent) send(res, 500, { error: 'Errore del server.' }); else res.destroy(); });
    return true;
  };
}
