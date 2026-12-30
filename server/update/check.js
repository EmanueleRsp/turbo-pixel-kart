// Il controllo: due file di testo letti dal ramo pubblico. Non si esegue nulla, non si manda nulla di chi gioca, e se qualcosa non torna si tace.
import { cleanNews, isVersion } from '../../shared/version.js';

export const LIMIT = Object.freeze({ package: 64 * 1024, news: 256 * 1024, ms: 8000 });

/** Testo a un indirizzo, al massimo `max` byte già decompressi. Lancia se non risponde bene. */
async function readText(url, max, ms, fetcher) {
  const res = await fetcher(url, { redirect: 'error', cache: 'no-store', credentials: 'omit', headers: { 'user-agent': 'turbo-kart' }, signal: AbortSignal.timeout(ms) });
  if (!res.ok || !res.body) { await res.body?.cancel(); throw new Error(`risposta ${res.status}`); }
  const parts = [];
  let size = 0;
  for await (const chunk of res.body) {   // uscire dal ciclo chiude il collegamento
    size += chunk.length;
    if (size > max) throw new Error('risposta troppo grande');
    parts.push(chunk);
  }
  return Buffer.concat(parts).toString('utf8');
}

/** shared/news-own.js letto come testo: dopo `export const NEWS =` c'è JSON puro. Se non lo è, nessuna novità. */
export function parseNews(text) {
  const m = /^export const NEWS = (\[[\s\S]*\]);\s*$/m.exec(text);
  try { return m ? cleanNews(JSON.parse(m[1])) : []; } catch { return []; }
}

/** → {version, news, pkg} della versione pubblicata. Lancia se non si riesce a sapere. */
export async function checkRemote(source, { fetcher = fetch, ms = LIMIT.ms } = {}) {
  if (!/^https?:\/\//.test(source.raw)) throw new Error('nessun indirizzo da controllare');
  const base = source.raw.replace(/\/+$/, '');
  const pkg = JSON.parse(await readText(`${base}/package.json`, LIMIT.package, ms, fetcher));
  if (pkg?.name !== source.name || !isVersion(pkg.version)) throw new Error('package.json non è quello del gioco');
  let news = [];
  try { news = parseNews(await readText(`${base}/shared/news-own.js`, LIMIT.news, ms, fetcher)); } catch { /* il numero basta */ }
  return { version: pkg.version, news, pkg };
}
