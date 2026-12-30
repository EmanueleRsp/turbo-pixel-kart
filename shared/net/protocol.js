// Il linguaggio tra client e server: tipi di messaggio, limiti e convalida. Il server non si fida di nulla che arriva;
// il client usa le stesse funzioni per mostrare subito ciò che il server accetterà.
import { CHARACTERS, KARTS, TRACKS, ARENAS, CUPS, MAX_KARTS, packInput, unpackInput } from '../constants.js';
import { NIGHT_NAME } from '../night.js';
import { ByteWriter, ByteReader } from './bytes.js';

export const PROTOCOL = 3;
export const WS_PATH = '/ws';

/** Messaggi binari (primo byte). Tutto il resto è JSON con un campo `t`. */
export const BIN = Object.freeze({ INPUT: 1, PING: 2, PONG: 3, FRAME: 4 });
export const FRAME_FLAG = Object.freeze({ OWN: 1 });

export const LIMITS = Object.freeze({
  name: 12, json: 1024, binary: 64, clients: 24, inputs: 12,
  rate: 160, burst: 320,          // messaggi al secondo per connessione, e riserva
  strikes: 25,                    // messaggi incomprensibili tollerati prima di chiudere
  signal: 16384,                  // misura massima di un messaggio 'rtc', e maxPayload del WebSocket e del ponte
  signals: 120,                   // offerte 'rtc' al minuto per ciascuno: anche in 24, cinque giri di collegamenti
});
/** Codici di chiusura del WebSocket decisi dal gioco. */
export const CLOSE = Object.freeze({ KICKED: 4001, FULL: 4002, VERSION: 4003, REPLACED: 4004, ABUSE: 4005, SHUTDOWN: 4006, GAME: 4007, INVITE_ONLY: 4008, DENIED: 4009, NO_ANSWER: 4010, CLOSED: 4011, RESTART: 4012, UNREACHED: 4013, HOME: 4014 });
/** `who`: chi ha deciso, se il server l'ha detto. */
export const closeText = (code, who = '') => ({
  4001: who ? `${who} ti ha espulso dalla lobby.` : 'L\'host ti ha espulso dalla lobby.', 4002: 'La lobby è al completo.',
  4003: 'La versione del gioco non è la stessa: aggiornatelo tutti e due, riavviatelo e ricaricate la pagina.', 4004: 'La lobby è aperta in un\'altra scheda.',
  4005: 'Il server ha interrotto la connessione.', 4006: who ? `${who} ha chiuso il gioco.` : 'Il computer che ospitava la lobby ha chiuso il gioco.',
  4007: 'A questo indirizzo c\'è un altro gioco: apri quello giusto.', 4008: 'In questa lobby si entra solo su invito.',
  4009: 'L\'host ha rifiutato la richiesta. Puoi mandarne un\'altra tra un minuto.', 4010: 'L\'host non ha risposto alla richiesta.',
  4011: who ? `${who} ha chiuso la lobby.` : 'L\'host ha chiuso la lobby.', 4012: 'Il gioco dell\'host si sta aggiornando. Rientrerai nella lobby appena riparte.',
  4014: 'Il gioco sul tuo computer si è chiuso.',
})[code] ?? '';

export const STAGE = Object.freeze({ LOBBY: 'lobby', LOADING: 'caricamento', RACE: 'gara', RESULTS: 'risultati' });
export const NET_MODES = Object.freeze([
  { id: 'gara', name: 'Gara singola' }, { id: 'coppa', name: 'Coppa' }, { id: 'eliminazione', name: 'Eliminazione' }, { id: 'battaglia', name: 'Battaglia' },
  { id: 'squadre', name: 'Battaglia a squadre' }, { id: 'serata', name: NIGHT_NAME },
]);
export const NET_CC = Object.freeze([50, 100, 150, 200]);
export const NET_SKILLS = Object.freeze([
  { id: 'facile', name: 'Facile', value: 0.25 }, { id: 'normale', name: 'Normale', value: 0.6 }, { id: 'difficile', name: 'Difficile', value: 0.88 },
]);
export const VOICE_RULES = Object.freeze(['prossimita', 'tutti', 'no']);
export const DEFAULT_SETTINGS = Object.freeze({
  mode: 'gara', track: TRACKS[0].id, arena: ARENAS[0].id, cup: CUPS[0].id, cc: 100, fill: 8, skill: 'normale', items: true, power: true, mirror: false, lend: true, voice: 'prossimita',
});

const has = (list, id) => list.some((e) => e.id === id);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Impostazioni valide a partire da quelle correnti: i campi assenti o sbagliati restano com'erano. */
export function mergeSettings(cur, patch) {
  const s = { ...cur };
  if (!isObj(patch)) return s;
  if (has(NET_MODES, patch.mode)) s.mode = patch.mode;
  if (has(TRACKS, patch.track)) s.track = patch.track;
  if (has(ARENAS, patch.arena)) s.arena = patch.arena;
  if (has(CUPS, patch.cup)) s.cup = patch.cup;
  if (NET_CC.includes(patch.cc)) s.cc = patch.cc;
  if (Number.isInteger(patch.fill) && patch.fill >= 0 && patch.fill <= MAX_KARTS) s.fill = patch.fill;
  if (has(NET_SKILLS, patch.skill)) s.skill = patch.skill;
  if (typeof patch.items === 'boolean') s.items = patch.items;
  if (typeof patch.power === 'boolean') s.power = patch.power;
  if (typeof patch.mirror === 'boolean') s.mirror = patch.mirror;
  if (typeof patch.lend === 'boolean') s.lend = patch.lend;
  if (VOICE_RULES.includes(patch.voice)) s.voice = patch.voice;
  return s;
}

/** Solo i caratteri che il carattere bitmap del gioco sa disegnare (degli altri accenti resta la lettera), senza spazi doppi, al massimo 12. */
export function cleanName(v) {
  if (typeof v !== 'string') return '';
  return v.slice(0, 200).normalize('NFC').replace(/[^A-Za-z0-9àèéìòùÀÈÉÌÒÙ .,!?'_\-+]/g, (c) => c.normalize('NFD').replace(/[^A-Za-z]/g, '')).replace(/ +/g, ' ').trim().slice(0, LIMITS.name).trim();
}
export const cleanChar = (v, def = CHARACTERS[0].id) => (has(CHARACTERS, v) ? v : def);
export const cleanBody = (v, def = KARTS[0].id) => (has(KARTS, v) ? v : def);

/** Kart da vincere che uno dichiara di avere: solo quelli che esistono, ognuno una volta. */
export const cleanKarts = (v) => (Array.isArray(v) ? KARTS.filter((k) => k.unlock && v.includes(k.id)).map((k) => k.id) : []);
/** Con che kart si corre: uno da vincere lo guida chi ce l'ha, o tutti se chi ospita lo presta. */
export function lentBody(body, owned, lend) {
  const kart = KARTS.find((k) => k.id === body);
  return kart && (!kart.unlock || lend || owned.includes(body)) ? body : KARTS[0].id;
}

/** Squadra chiesta da una persona: 0, 1, o null se decide il gioco. */
export const cleanTeam = (v) => (v === 0 || v === 1 ? v : null);

/** Codice di un account, o null. Serve solo a intestargli l'esito: agli altri non si manda mai. */
export const cleanCode = (v) => (typeof v === 'string' && /^[a-z0-9]{16}$/.test(v) ? v : null);

/** Testo JSON → messaggio, o null se non è un oggetto con `t`. */
export function parseMessage(text) {
  if (typeof text !== 'string' || text.length > LIMITS.json) return null;
  try {
    const m = JSON.parse(text);
    return isObj(m) && typeof m.t === 'string' ? m : null;
  } catch { return null; }
}

/** Come `parseMessage` ma accetta fino a `LIMITS.signal` byte: solo per i messaggi 'rtc'. */
export function parseSignal(text) {
  if (typeof text !== 'string' || text.length > LIMITS.signal) return null;
  try {
    const m = JSON.parse(text);
    return isObj(m) && m.t === 'rtc' ? m : null;
  } catch { return null; }
}

// --- comandi di gioco -------------------------------------------------------------------------------------------
// Ogni pacchetto porta gli ultimi comandi, non solo il nuovo: se uno si perde o arriva tardi, il successivo lo ripete.

/** `inputs`: comandi impacchettati ([bit, sterzo]) dei tick `lastTick-n+1 .. lastTick`. */
export function encodeInputs(lastTick, inputs) {
  const w = new ByteWriter(8 + inputs.length * 2);
  w.u8(BIN.INPUT);
  w.varu(lastTick);
  w.u8(inputs.length);
  for (const [b, s] of inputs) { w.u8(b & 127); w.u8((s + 256) & 255); }
  return w.done();
}
/** → {lastTick, inputs:[input]} oppure null se il messaggio non è valido. */
export function decodeInputs(bytes) {
  try {
    const r = new ByteReader(bytes);
    if (r.u8() !== BIN.INPUT) return null;
    const lastTick = r.varu(), n = r.u8();
    if (n < 1 || n > LIMITS.inputs || r.left !== n * 2) return null;
    const inputs = [];
    for (let i = 0; i < n; i++) { const b = r.u8(), s = r.u8(); inputs.push(unpackInput([b, s > 127 ? s - 256 : s])); }
    return { lastTick, inputs };
  } catch { return null; }
}
/** Il comando come lo vedrà il server: la previsione usa questo, altrimenti lo sterzo arrotondato la farebbe divergere. */
export const wireInput = (input) => { const p = packInput(input); return { packed: p, input: unpackInput(p) }; };

export function encodePing(n) { const w = new ByteWriter(8); w.u8(BIN.PING); w.varu(n); return w.done(); }

/** Intestazione dell'istantanea: margine dei comandi (quanti tick d'anticipo ha l'ultimo ricevuto), kart proprio, stato comune. */
export function encodeFrame(margin, own, shared) {
  const w = new ByteWriter(8 + (own ? own.length : 0) + shared.length);
  w.u8(BIN.FRAME);
  w.u8(own ? FRAME_FLAG.OWN : 0);
  w.vari(margin);
  if (own) { w.varu(own.length); w.bytes(own); }
  w.bytes(shared);
  return w.done();
}
export function decodeFrame(bytes) {
  const r = new ByteReader(bytes);
  r.u8();
  const flags = r.u8(), margin = r.vari();
  const own = flags & FRAME_FLAG.OWN ? r.bytes(r.varu()) : null;
  return { margin, own, shared: r.bytes(r.left) };
}
