// Un account: chi gioca e tutto ciò che ha conquistato. Qui la sua forma, la lettura tollerante e il file con cui lo si porta
// su un altro computer. Contratto: docs/CONTRATTI.md, sezione 12.
import { CHARACTERS, KARTS, TRACKS, ARENAS, CUPS, GAME, MEDALS, RARITIES } from '/shared/constants.js';
import { cleanName } from '/shared/net/protocol.js';
import { hashCode } from '/shared/hash.js';
import { isPlainName } from '/shared/net/lan.js';
import { newStats, cleanStats } from '/shared/progress/stats.js';
import { settle } from '/shared/progress/coins.js';
import { titlesOf } from '/shared/progress/feats.js';
import { DEFAULT_PICKS, lookFor, adoptLooks, cleanGiro } from './own.js';

const VERSION = 1;
const FILE_MAX = 200_000;         // caratteri: un account pieno ne occupa una decina di migliaia
export const SEEN_MAX = 32;
/** Segno in `seen`: l'invito alle lezioni c'è già stato, accettato o no. */
export const INVITED = 'invito-scuola';
/** Va invitato alle lezioni? Solo chi non ha mai giocato né vinto nulla, e una volta sola. `ticks` cresce con ogni prova finita, `races` solo con le gare: non con battaglie e prove a tempo. */
export const toInvite = (a) => !a.stats.ticks && !a.stats.races && !Object.keys(a.trophies).length && !a.seen.includes(INVITED);

export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const pickOf = (list, v, def) => (list.some((e) => e.id === v) ? v : def);
export const num = (v, a, b, def) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def);
export const oneOf = (list, v, def) => (list.includes(v) ? v : def);
const int = (v, a, b, def = a) => Math.round(num(v, a, b, def));

const CODE = /^[a-z0-9]{16}$/;
const ID = /^[a-z0-9][\w:.-]{0,59}$/i;
const okId = (v) => typeof v === 'string' && ID.test(v);
const ids = (v, max) => (Array.isArray(v) ? [...new Set(v.filter(okId))].slice(0, max) : []);
/** Tabella id → valore letto con `read`; le voci che `read` rifiuta (null) si perdono da sole, senza trascinare le altre. */
const table = (v, max, read) => Object.fromEntries(isObj(v)
  ? Object.entries(v).filter(([k]) => okId(k)).map(([k, e]) => [k, read(e)]).filter(([, e]) => e !== null).slice(0, max) : []);

/** Copia di soli dati semplici, con un limite a profondità e quantità: per le parti che ha già la sua pulizia chi le usa. */
function plain(v, depth = 5) {
  if (typeof v === 'boolean' || Number.isFinite(v)) return v;
  if (typeof v === 'string') return v.slice(0, 80);
  if (depth <= 0 || v === null || typeof v !== 'object') return null;
  if (Array.isArray(v)) return v.slice(0, 200).map((e) => plain(e, depth - 1));
  return Object.fromEntries(Object.entries(v).filter(([k]) => okId(k)).slice(0, 200).map(([k, e]) => [k, plain(e, depth - 1)]));
}

/** `clean` più i campi di `raw` che questa versione non conosce: li ha scritti una più nuova, e riaprendo il salvataggio qui non si devono perdere. */
const keep = (raw, clean) => ({ ...plain(Object.fromEntries(Object.entries(isObj(raw) ? raw : {}).filter(([k]) => !(k in clean))), 6), ...clean });

/** 16 caratteri a caso. In LAN la pagina non è un contesto sicuro: `randomUUID` manca, `getRandomValues` no. */
export function newCode() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes); else for (let i = 0; i < 16; i++) bytes[i] = Math.random() * 256;
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

/** Il nome che un account ha finché nessuno gliene dà uno. Il numero viene dal codice: così in rete due computer appena accesi non si chiamano uguale. */
export const defaultName = (code, skip = 0) => `Giocatore ${10 + ((parseInt(hashCode(code).slice(-6), 36) + skip) % 90)}`;
export const isNamed = (account) => !!account && !isPlainName(account.name);

export function cleanProfile(p) {
  if (!isObj(p)) p = {};
  const picks = Array.isArray(p.picks) ? p.picks : [];
  return keep(p, {
    // I salvataggi di prima hanno due soli piloti: gli altri partono dai predefiniti.
    picks: DEFAULT_PICKS.map((d, i) => ({ char: pickOf(CHARACTERS, picks[i]?.char, d.char), body: pickOf(KARTS, picks[i]?.body, d.body) })),
    cc: oneOf(['50', '100', '150', '200', 'specchio'], p.cc, '100'),
    cup: pickOf(CUPS, p.cup, CUPS[0].id), trackId: pickOf(TRACKS, p.trackId, TRACKS[0].id), arenaId: pickOf(ARENAS, p.arenaId, ARENAS[0].id),
    bots: int(p.bots, 0, 11, 11), skill: oneOf(['facile', 'normale', 'difficile'], p.skill, 'normale'),
    items: p.items !== false, laps: int(p.laps, 1, 7, 3), battleBots: int(p.battleBots, 0, 11, 5), teamSize: int(p.teamSize, 2, 6, 4),
    chase: oneOf(['mio', 'maestro'], p.chase, 'mio'),   // quale fantasma si insegue nella prova a tempo
  });
}

export const cleanTrophies = (t) => table(t, 200, (v) => (isObj(v) && [1, 2, 3].includes(v.rank)
  ? { rank: v.rank, stars: int(v.stars, 0, 3), points: num(v.points, 0, 999, 0) } : null));

/** Un account da qualunque cosa: non lancia mai, scarta ciò che non torna e tiene il resto, anche i campi che non conosce (`keep`). Senza un codice valido ne riceve uno. */
export function cleanAccount(v) {
  const a = isObj(v) ? v : {}, wallet = isObj(a.wallet) ? a.wallet : {}, garage = isObj(a.garage) ? a.garage : {};
  const profile = cleanProfile(a.profile), coins = int(wallet.coins, 0, 1e7), giro = isObj(a.giro) ? cleanGiro(plain(a.giro)) : null;
  const code = typeof a.code === 'string' && CODE.test(a.code) ? a.code : newCode();
  return keep(a, {
    v: VERSION, code,
    name: cleanName(a.name) || defaultName(code), char: pickOf(CHARACTERS, a.char, profile.picks[0].char),
    profile, trophies: cleanTrophies(a.trophies),
    medals: table(a.medals, 60, (n) => (Number.isInteger(n) && n >= 1 && n <= MEDALS.length ? n : null)),
    wallet: keep(wallet, { coins, earned: Math.max(coins, int(wallet.earned, 0, 1e9)), paid: table(wallet.paid, 500, (n) => (Number.isFinite(n) ? int(n, 0, 1e6) : null)) }),
    garage: adoptLooks(keep(garage, {
      owned: ids(garage.owned, 500), rarity: table(garage.rarity, 60, (n) => (Number.isInteger(n) && n >= 0 && n < RARITIES.length ? n : null)),
      looks: table(garage.looks, 60, (l) => (isObj(l) ? plain(l, 1) : null)),
    }), a.profile?.picks),
    shiny: table(a.shiny, 60, (l) => (Array.isArray(l) ? ids(l, 60) : null)),
    feats: table(a.feats, 60, (f) => (f === true ? true : null)), title: okId(a.title) && (a.feats?.[a.title] === true || titlesOf({ feats: {}, giro }).some((t) => t.id === a.title)) ? a.title : '',   // un titolo si porta solo se lo si è preso
    stats: a.stats ? cleanStats(a.stats) : newStats(), giro,
    seen: (Array.isArray(a.seen) ? a.seen.filter(okId) : []).slice(-SEEN_MAX),
  });
}

/** Un account appena nato, col pilota scelto e tutto il resto da conquistare. */
export function newAccount({ name = '', char = null } = {}) {
  const picks = DEFAULT_PICKS.map((p) => ({ ...p }));
  if (char) picks[0].char = char;
  return cleanAccount({ name, char: picks[0].char, profile: { picks } });
}

/** Il primo account, dal salvataggio di quando gli account non c'erano: eredita tutto. */
export function accountFromV1(raw) {
  // Chi aveva un salvataggio di allora ha già giocato: alle lezioni non lo si invita.
  return cleanAccount({ name: raw.extra?.nomeLan, profile: raw.profile, trophies: raw.trophies, ...(raw.v === 1 ? { seen: [INVITED] } : {}) });
}

/** Una scelta {char, body} di un account col vestito che quel pilota indossa. `account` null: un ospite. */
export const dressed = (account, pick = account.profile.picks[0]) => ({ ...pick, ...lookFor(account, pick.char) });

/** Paga ciò che l'account ha già vinto e non ha ancora incassato; ritorna quante monete sono arrivate. */
export function payArrears(account) {
  const { wallet, paid } = settle(account);
  account.wallet = wallet;
  return paid.reduce((sum, p) => sum + p.n, 0);
}

// --- «Porta con te» ----------------------------------------------------------------------------------------------

export const packAccount = (account) => JSON.stringify({ app: GAME, v: VERSION, account, sum: hashCode(JSON.stringify(account)) });

/** → {account} oppure {error: frase per il giocatore}. La somma scopre un file rovinato, non chi lo modifica apposta. */
export function unpackAccount(text) {
  const no = (error) => ({ error });
  if (typeof text !== 'string' || text.length > FILE_MAX) return no('Il file è troppo grande per essere un account.');
  let raw = null;
  try { raw = JSON.parse(text); } catch { /* si risponde qui sotto */ }
  if (!isObj(raw) || typeof raw.app !== 'string') return no('Questo file non contiene un account.');
  if (raw.app !== GAME) return no('Questo account è di un altro gioco.');
  if (!(raw.v <= VERSION)) return no('Questo account viene da una versione più nuova: aggiorna il gioco e riprova.');
  if (!isObj(raw.account) || !CODE.test(raw.account.code) || raw.sum !== hashCode(JSON.stringify(raw.account))) return no('Il file è danneggiato: esportalo di nuovo dall\'altro computer.');
  return { account: cleanAccount(raw.account) };
}

/** Nome del file: solo lettere, cifre e trattini, così va bene ovunque. */
export const fileName = (account) => `turbo-${GAME}-kart-${account.name.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'account'}.json`;
