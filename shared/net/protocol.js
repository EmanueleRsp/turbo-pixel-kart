// Il linguaggio tra client e server: tipi di messaggio, limiti e convalida. Il server non si fida di nulla che arriva;
// il client usa le stesse funzioni per mostrare subito ciò che il server accetterà.
import { CHARACTERS, KARTS, TRACKS, ARENAS, CUPS, MAX_KARTS, packInput, unpackInput } from '../constants.js';
import { ByteWriter, ByteReader } from './bytes.js';

export const PROTOCOL = 2;
export const WS_PATH = '/ws';

/** Messaggi binari (primo byte). Tutto il resto è JSON con un campo `t`. */
export const BIN = Object.freeze({ INPUT: 1, PING: 2, PONG: 3, FRAME: 4 });
export const FRAME_FLAG = Object.freeze({ OWN: 1 });

export const LIMITS = Object.freeze({
  name: 12, json: 1024, binary: 64, clients: 24, inputs: 12,
  rate: 160, burst: 320,          // messaggi al secondo per connessione, e riserva
  strikes: 25,                    // messaggi incomprensibili tollerati prima di chiudere
});
/** Codici di chiusura del WebSocket decisi dal gioco. */
export const CLOSE = Object.freeze({ KICKED: 4001, FULL: 4002, VERSION: 4003, REPLACED: 4004, ABUSE: 4005, SHUTDOWN: 4006 });
export const CLOSE_TEXT = Object.freeze({
  4001: "L'ospite ti ha tolto dalla stanza.", 4002: 'La stanza è piena.',
  4003: 'Versione diversa dal server: ricarica la pagina.', 4004: 'Sei entrato da un\'altra scheda.',
  4005: 'Il server ha chiuso il collegamento.', 4006: 'Il server è stato spento.',
});

export const STAGE = Object.freeze({ LOBBY: 'lobby', LOADING: 'caricamento', RACE: 'gara', RESULTS: 'risultati' });
export const NET_MODES = Object.freeze([
  { id: 'gara', name: 'Gara singola' }, { id: 'coppa', name: 'Coppa' }, { id: 'battaglia', name: 'Battaglia' },
]);
export const NET_CC = Object.freeze([50, 100, 150, 200]);
export const NET_SKILLS = Object.freeze([
  { id: 'facile', name: 'Facili', value: 0.3 }, { id: 'normale', name: 'Normali', value: 0.6 }, { id: 'difficile', name: 'Difficili', value: 0.88 },
]);
export const DEFAULT_SETTINGS = Object.freeze({
  mode: 'gara', track: TRACKS[0].id, arena: ARENAS[0].id, cup: CUPS[0].id, cc: 100, fill: 8, skill: 'normale', items: true, mirror: false,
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
  if (typeof patch.mirror === 'boolean') s.mirror = patch.mirror;
  return s;
}

/** Solo i caratteri che il carattere bitmap del gioco sa disegnare (degli altri accenti resta la lettera), senza spazi doppi, al massimo 12. */
export function cleanName(v) {
  if (typeof v !== 'string') return '';
  return v.slice(0, 200).normalize('NFC').replace(/[^A-Za-z0-9àèéìòùÀÈÉÌÒÙ .,!?'_\-+]/g, (c) => c.normalize('NFD').replace(/[^A-Za-z]/g, '')).replace(/ +/g, ' ').trim().slice(0, LIMITS.name).trim();
}
export const cleanChar = (v, def = CHARACTERS[0].id) => (has(CHARACTERS, v) ? v : def);
export const cleanBody = (v, def = KARTS[0].id) => (has(KARTS, v) ? v : def);

/** Testo JSON → messaggio, o null se non è un oggetto con `t`. */
export function parseMessage(text) {
  if (typeof text !== 'string' || text.length > LIMITS.json) return null;
  try {
    const m = JSON.parse(text);
    return isObj(m) && typeof m.t === 'string' ? m : null;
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
