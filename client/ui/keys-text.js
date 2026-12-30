// Il comando vero di chi legge dentro a una frase: «Tieni premuto {drift}» diventa Spazio, RB o SALTO secondo che cosa ha in mano.
// `fillKeys` dà la frase in chiaro (consigli del caricamento); `richLines` e `drawRich` la scrivono coi tastini disegnati (manuale, schede del «?»).
import { C } from './kit.js';
import { keyName } from '../game/keymap.js';
import { capWidth, keycap } from './chrome.js';
import { padCap, padInk, padWord } from './pad-art.js';

/** `STICK` e `DRAG`: il tastino di un gesto, come nella tabella dei comandi, e come si dice in una frase. */
const PAD = { accel: 'A', brake: 'B', drift: 'RB', item: 'LB', look: 'Y' };
/** `dive` e `climb`, il muso in planata, sono solo del gamepad: lo stick sinistro mira senza usare l'oggetto. */
const STICK = { dive: ['Stick ↑', 'stick in su'], climb: ['Stick ↓', 'stick in giù'], fwd: ['Stick dx ↑', 'stick destro in su'], back: ['Stick dx ↓', 'stick destro in giù'] };
const TOUCH = { brake: 'FRENO', drift: 'SALTO', item: 'OGG', look: '↓' };
const DRAG = { fwd: ['OGG ↑', 'OGG trascinato in su'], back: ['OGG ↓', 'OGG trascinato in giù'] };
/** Più persone sullo stesso schermo hanno tasti diversi: si nomina l'azione. */
const MANY = { accel: 'l\'acceleratore', brake: 'il freno', drift: 'il salto', item: 'il tasto oggetto', fwd: '«Lancia avanti»', back: '«Lancia indietro»', look: '«Guarda dietro»' };

/** Le metà della tastiera di chi gioca su questo schermo: 0 WASD, 1 frecce. Da soli vale quella con cui si guida, se lì l'azione ha un tasto. */
function halves(input, action) {
  const list = input.seated ? input.seats.list.filter((s) => s.dev[0] === 'k').map((s) => +s.dev[1]) : [];
  return list.length ? list.sort() : [input.keyHalf(action)];
}

/** {s: scritta, cap: si disegna come tastino, ink: colore del tastino, or: lo stesso comando di chi ha l'altra metà della tastiera}. */
function keyOf(input, action, many) {
  if (many) return { s: MANY[action] };
  if (input.device === 'touch') return TOUCH[action] ? { s: TOUCH[action], cap: true } : DRAG[action] ? { s: DRAG[action][0], word: DRAG[action][1], cap: true } : { s: 'il gas automatico' };
  if (input.device !== 'pad') { const [s, or] = halves(input, action).map((i) => keyName(input.keys[i][action]?.[0])); return { s, or, word: or && `${s} o ${or}`, cap: true }; }
  const k = PAD[action];
  return k ? { s: padCap(k, input.padKind), word: padWord(k, input.padKind), cap: true, ink: padInk(k, input.padKind) } : { s: STICK[action][0], word: STICK[action][1], cap: true };
}

const KEY = /\{(\w+)\}/g, upper = (s) => s[0].toUpperCase() + s.slice(1);
const starts = (text, at) => at === 0 || /[.!?] $/.test(text.slice(0, at));

/** La frase coi nomi dei comandi al loro posto. `many`: chi legge è più di uno. */
export const fillKeys = (input, text, { many = false } = {}) => text.replace(KEY, (_, action, at) => {
  const { s, word = s } = keyOf(input, action, many);
  return starts(text, at) ? upper(word) : word;
});

/** La frase spezzata in righe larghe al massimo `w`: [[{s, x, cap, ink}]], coi comandi già sostituiti. */
export function richLines(art, input, text, w) {
  const o = { font: 'small' }, wide = (s) => art.measure(s, o), space = wide('a a') - 2 * wide('a'), words = [];
  // Ogni parola è una fila di pezzi attaccati: «{item}:» è un tastino e i suoi due punti.
  for (const raw of text.split(' ')) {
    const parts = [];
    let from = 0;
    for (const m of raw.matchAll(KEY)) {
      if (m.index > from) parts.push({ s: raw.slice(from, m.index) });
      const k = keyOf(input, m[1], false), first = !words.length || /[.!?]$/.test(words.at(-1).at(-1).s);
      parts.push(k.cap ? { s: k.s, cap: true, ink: k.ink } : { s: first && !parts.length ? upper(k.s) : k.s, key: true });
      if (k.or) parts.push({ s: '/' }, { s: k.or, cap: true });
      from = m.index + m[0].length;
    }
    if (from < raw.length) parts.push({ s: raw.slice(from) });
    words.push(parts);
  }
  const lines = [[]];
  let x = 0;
  for (const parts of words) {
    const sizes = parts.map((p) => (p.cap ? capWidth(art, p.s) + 1 : wide(p.s))), full = sizes.reduce((a, b) => a + b, 0);
    if (x && x + space + full > w) { lines.push([]); x = 0; } else if (x) x += space;
    const line = lines.at(-1), before = line.at(-1), plain = (p) => p && !p.cap && !p.key;
    // Le parole di seguito fanno una scritta sola.
    if (x && plain(before) && plain(parts[0])) { before.s += ` ${parts.shift().s}`; x += sizes.shift(); }
    parts.forEach((p, i) => { line.push({ ...p, x }); x += sizes[i]; });
  }
  return lines;
}

/** Quanto è larga una riga di `richLines`. */
export const richWidth = (art, line) => { const last = line.at(-1); return last ? last.x + (last.cap ? capWidth(art, last.s) : art.measure(last.s, { font: 'small' })) : 0; };

/** Scrive le righe di `richLines` da (x, y), una ogni `pitch` pixel; `center`: la x è il centro. Restituisce la y dopo l'ultima. */
export function drawRich(ctx, art, lines, x, y, { pitch = 11, color = C.cream, center = false } = {}) {
  for (const line of lines) {
    const x0 = center ? Math.round(x - richWidth(art, line) / 2) : x;
    for (const p of line) {
      if (p.cap) keycap(ctx, art, p.s, x0 + p.x, y - 1, p.ink ? { color: p.ink } : {});
      else art.text(ctx, p.s, x0 + p.x, y, { color: p.key ? C.yellow : color, shadow: null, font: 'small' });
    }
    y += pitch;
  }
  return y;
}
