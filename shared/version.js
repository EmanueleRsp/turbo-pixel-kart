// Numeri di versione e schede delle novità: confronti e pulizia. Le schede possono arrivare dal repository in rete: qui si tiene
// solo testo breve, e ciò che non torna si scarta. Contratto: docs/CONTRATTI.md, sezione «Extra».

const NUMBER = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;
export const isVersion = (v) => typeof v === 'string' && NUMBER.test(v);

/** Negativo se `a` viene prima di `b`, 0 se sono la stessa. Un numero illeggibile viene prima di tutti. */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => (isVersion(v) ? NUMBER.exec(v).slice(1).map(Number) : [-1, -1, -1]));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/** Quante schede ha una versione, e quanto può essere lungo ciò che c'è scritto. */
export const CARDS = Object.freeze({ min: 4, max: 14, title: 32, text: 150, versions: 12 });

/** Una riga di testo semplice: niente caratteri di controllo, lunghezza limitata. */
const line = (s, max) => (typeof s === 'string' ? [...s.replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, max).join('') : '');

/** Novità ricevute da fuori → stessa forma di NEWS, dalla più recente. Non lancia mai. */
export function cleanNews(raw) {
  const out = [];
  for (const v of Array.isArray(raw) ? raw.slice(0, 40) : []) {
    if (!isVersion(v?.version) || out.some((o) => o.version === v.version) || !Array.isArray(v.cards)) continue;
    const cards = v.cards.slice(0, CARDS.max).map((c) => ({ figure: line(c?.figure, 80), title: line(c?.title, CARDS.title), text: line(c?.text, CARDS.text) })).filter((c) => c.title && c.text);
    if (cards.length) out.push({ version: v.version, date: /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? v.date : '', title: line(v.title, 40), cards });
  }
  return out.sort((a, b) => compareVersions(b.version, a.version)).slice(0, CARDS.versions);
}

/** Le versioni uscite dopo `seen`, dalla più recente. */
export const newsSince = (news, seen) => news.filter((n) => compareVersions(n.version, seen) > 0);

const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
/** '2026-12-25' → '25 dicembre 2026'; '' se non è una data. */
export function dateWords(date) {
  const [, y, m, d] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '') || [];
  return MONTHS[m - 1] && +d ? `${d === '01' ? '1º' : +d} ${MONTHS[m - 1]} ${y}` : '';
}
