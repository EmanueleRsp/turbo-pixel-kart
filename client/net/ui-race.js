// «La gara»: tutte le regole della prossima gara in una pagina sua. Chi ospita le cambia, gli altri le leggono.
import { TRACKS, ARENAS, CUPS, KARTS, MAX_KARTS, MAX_COINS } from '/shared/constants.js';
import { NET_MODES, NET_CC, NET_SKILLS, VOICE_RULES } from '/shared/net/protocol.js';
import { NIGHT, NIGHT_ID, NIGHT_NAME, nightKarts } from '/shared/night.js';
import { C, rect, chip, board, wrapText, fitText } from '../ui/kit.js';
import { drawMap, themeOf, nameOf } from '../ui/track-art.js';

const step = (list, cur, d, id = (e) => e) => id(list[(list.findIndex((e) => id(e) === cur) + d + list.length) % list.length]);
const byId = (e) => e.id;
const PRIZES = KARTS.some((k) => k.unlock);
const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });
export const cupOf = (id) => CUPS.find((c) => c.id === id) || CUPS[0];
export const nameOfCup = (id) => (id === NIGHT_ID ? NIGHT_NAME : cupOf(id).name);
/** La coppa o il torneo in corso, col suo nome. */
export const eventName = (s) => (s.mode === 'serata' ? NIGHT_NAME : cupOf(s.cup).name);
export const inArena = (s) => s.mode === 'battaglia' || s.mode === 'squadre';
export const tracksOf = (s) => (s.mode === 'coppa' ? cupOf(s.cup).tracks : [inArena(s) ? s.arena : s.track]);

/** Squadre e serata vogliono un numero pari di kart: [valori possibili]. */
const PAIRS = { squadre: [0, 2, 4, 6, 8, 10, 12], serata: [4, 6, 8, 10, 12] };
const evenFill = (s) => (s.mode === 'serata' ? nightKarts(s.fill) : s.fill < 2 ? 0 : Math.ceil(s.fill / 2) * 2);
const fillOf = (s) => (PAIRS[s.mode] ? evenFill(s) : s.fill);

/** Oggetti in una voce sola: senza, normali, potenziati con dieci monete. In battaglia e nella serata non si possono togliere. */
const ITEM_RULES = [{ id: 'no', name: 'No', items: false, power: true }, { id: 'si', name: 'Normali', items: true, power: false }, { id: 'potenziati', name: 'Potenziati', items: true, power: true }];
const itemChoices = (s) => (inArena(s) || s.mode === 'serata' ? ITEM_RULES.slice(1) : ITEM_RULES);
const itemsOf = (s) => ITEM_RULES[itemChoices(s).length === 3 && !s.items ? 0 : s.power ? 2 : 1];

/** Come si vince, per ogni gioco. */
const GOALS = {
  gara: 'Tre giri: vince chi arriva primo.',
  coppa: 'Quattro gare di fila: vince chi fa più punti.',
  battaglia: 'Ogni colpo a segno scoppia un palloncino. Dopo tre minuti vince chi ha più punti.',
  squadre: 'Sole contro Luna: i punti dei compagni si sommano, e tra compagni non ci si colpisce.',
  eliminazione: 'A ogni giro escono gli ultimi due a tagliare il traguardo. Vince chi resta.',
  serata: 'Quattro prove su piste a sorpresa: vince chi fa più punti.',
};
/** Che cosa cambia la riga su cui ci si trova; dove manca si legge come si vince. */
const HINTS = {
  cc: 'Più è alta, più i kart sono veloci.',
  fill: 'Il numero minimo di kart: i posti senza giocatore vanno alla CPU.',
  skill: 'La difficoltà degli avversari guidati dalla CPU.',
  items: `Potenziati: con ${MAX_COINS} monete il tuo oggetto diventa più forte.`,
  mirror: 'La pista è rovesciata: le curve a destra diventano curve a sinistra.',
  lend: 'Per tutti: in questa lobby si può scegliere anche un kart non ancora sbloccato.',
  voice: 'Chi sente chi: di prossimità solo chi ti sta vicino, tutti sempre, no nessuno.',
};

const VOICE_NAMES = { prossimita: 'Di prossimità', tutti: 'Tutti', no: 'No' };
const modeName = (s) => NET_MODES.find((m) => m.id === s.mode).name;
export const placeName = (s) => (s.mode === 'serata' ? NIGHT_NAME : s.mode === 'coppa' ? cupOf(s.cup).name : nameOf(tracksOf(s)[0]));
/** La gara in due righe, per la stanza. `karts`: quanti partirebbero adesso, computer compreso; `sides`: quanti per squadra. */
export function summary(s, { karts, sides = null }) {
  const foes = karts < 2 ? 'Solo giocatori' : sides ? `${sides[0]} contro ${sides[1]}` : `${karts} kart`;
  return [[s.mode === 'serata' ? 'Quattro prove' : modeName(s), `${s.cc}cc`, ...(s.mirror && !inArena(s) ? ['specchio'] : [])].join(', '), `${foes}, ${{ no: 'niente oggetti', si: 'oggetti normali', potenziati: 'oggetti potenziati' }[itemsOf(s).id]}`];
}

/** Le righe: [id, etichetta, valore, spenta], divise tra che cosa si corre e come. */
export function ruleRows(s) {
  const battle = inArena(s), n = fillOf(s), alone = n < 2;
  return [
    ['mode', 'Modalità', modeName(s)],
    s.mode === 'serata' ? ['where', 'Piste', 'A sorpresa', true] : ['where', battle ? 'Arena' : s.mode === 'coppa' ? 'Coppa' : 'Pista', placeName(s)],
    ['cc', 'Cilindrata', `${s.cc}cc`],
    ['fill', s.mode === 'squadre' ? 'Squadre' : 'Kart in gara', alone ? 'Solo giocatori' : s.mode === 'squadre' ? `Almeno ${n / 2} contro ${n / 2}` : `Almeno ${n}`],
    ['skill', 'Livello CPU', NET_SKILLS.find((k) => k.id === s.skill).name, alone],
    ['items', 'Oggetti', itemsOf(s).name],
    ...(battle ? [] : [['mirror', 'Specchio', s.mirror ? 'Sì' : 'No']]),
    ...(PRIZES ? [['lend', 'Kart da sbloccare', s.lend ? 'Per tutti' : 'Solo chi li ha']] : []),
    ['voice', 'Chat vocale', VOICE_NAMES[s.voice] || 'Di prossimità'],
  ];
}

/** Ciò che cambia spostando di `d` la riga `id`. */
export function changed(s, id, d) {
  if (id === 'mode') return { mode: step(NET_MODES, s.mode, d, byId) };
  if (id === 'where') return s.mode === 'coppa' ? { cup: step(CUPS, s.cup, d, byId) } : inArena(s) ? { arena: step(ARENAS, s.arena, d, byId) } : { track: step(TRACKS, s.track, d, byId) };
  if (id === 'cc') return { cc: step(NET_CC, s.cc, d) };
  if (id === 'fill') return { fill: PAIRS[s.mode] ? step(PAIRS[s.mode], evenFill(s), d) : (s.fill + d + MAX_KARTS + 1) % (MAX_KARTS + 1) };
  if (id === 'skill') return { skill: step(NET_SKILLS, s.skill, d, byId) };
  if (id === 'items') { const { items, power } = ITEM_RULES.find((r) => r.id === step(itemChoices(s), itemsOf(s).id, d, byId)); return { items, power }; }
  if (id === 'voice') return { voice: step(VOICE_RULES, s.voice, d) };
  return id === 'mirror' ? { mirror: !s.mirror } : id === 'lend' ? { lend: !s.lend } : null;
}

/** La pista, le quattro della coppa, o le prove della serata, che le piste le scopre una per volta. */
export function drawPlaces(ctx, art, s, x, y, w, h, t) {
  if (s.mode === 'serata') {
    const ph = Math.floor(h / NIGHT.length);
    chip(ctx, x, y, w, h, C.ink, 2);
    NIGHT.forEach((e, i) => {
      const cy = y + i * ph + Math.floor((ph - 11) / 2);
      chip(ctx, x + 5, cy, 11, 11, C.yellow, 1); art.text(ctx, String(i + 1), x + 11, cy + 2, small(C.ink, 'center'));
      art.text(ctx, fitText(art, e.name, w - 24, { font: 'small' }), x + 20, cy + 2, small(C.cream));
    });
    return;
  }
  const ids = tracksOf(s), many = ids.length > 1, mw = many ? (w - 2) / 2 : w, mh = many ? (h - 2) / 2 : h;
  ids.forEach((id, i) => {
    const mx = x + (i % 2) * (mw + 2), my = y + (i >> 1) * (mh + 2);
    rect(ctx, mx, my, mw, mh, C.ink); drawMap(ctx, id, mx + 1, my + 1, mw - 2, mh - 2, { mirror: s.mirror && !inArena(s), t });
    rect(ctx, mx + 1, my + mh - 2, mw - 2, 1, themeOf(id).accent);
  });
}

const L = { x: 8, y: 34, w: 176, h: 214 }, R = { x: 192, w: 280, h: 210 }, PITCH = 18;
/** La pagina. `host`: chi ospita ha le frecce, gli altri solo i valori. */
export function drawRacePage(ctx, art, chrome, nav, s, host, t) {
  const rows = ruleRows(s), first = 3, y0 = 52, gap = 17;
  board(ctx, L.x, L.y, L.w, L.h, { accent: C.yellow });
  drawPlaces(ctx, art, s, L.x + 6, L.y + 8, L.w - 12, 96, t);
  art.text(ctx, fitText(art, placeName(s), L.w - 16, { font: 'big' }), L.x + L.w / 2, L.y + 112, { color: C.yellow, shadow: null, align: 'center', font: 'big' });
  wrapText(art, (host && HINTS[nav.sel]) || GOALS[s.mode], L.w - 24, { font: 'small' }).forEach((l, i) => art.text(ctx, l, L.x + L.w / 2, L.y + 134 + i * 12, small(C.cream, 'center')));
  const at = (i) => y0 + i * PITCH + (i >= first ? gap : 0), last = rows.findLast(([, , , off]) => !off)[0];
  board(ctx, R.x, L.y, R.w, R.h, { accent: C.pink });
  art.text(ctx, 'Gara', R.x + 9, y0 - 12, small(C.pink)); art.text(ctx, 'Impostazioni', R.x + 9, at(first) - 12, small(C.pink));
  rows.forEach(([id, label, value, off], i) => {
    const y = at(i);
    if (host) { chrome.row(ctx, nav, id, label, value, R.x + 6, y, R.w - 14, { off, h: PITCH - 3, valueW: 136, to: { ...(i ? {} : { up: 'done' }), ...(id === last ? { down: 'done' } : {}) } }); return; }
    art.text(ctx, label, R.x + 14, y + 4, small(C.sand)); art.text(ctx, value, R.x + R.w - 14, y + 4, small(off ? C.grey : C.cream, 'right'));
    if (i !== first - 1 && i !== rows.length - 1) rect(ctx, R.x + 10, y + PITCH - 3, R.w - 20, 1, C.plum);
  });
  chrome.button(ctx, nav, 'done', host ? 'Fatto' : 'Torna alla lobby', R.x + R.w - 122, 231, 120, 20, { color: C.orange, to: { up: host ? last : null, down: host ? 'mode' : null } });
}
