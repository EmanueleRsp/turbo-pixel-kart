// Due caratteri bitmap proporzionali. Piccolo: maiuscole 5×7. Grande: ricavato dal piccolo raddoppiando i tratti
// portanti (7×12), così i due sono la stessa famiglia. y = sommità delle maiuscole; accenti sopra, discendenti sotto.
import { hex, mix, bmp } from './pix.js';

const UP = 3, CAP = 7, DOWN = 2, ROWS = UP + CAP + DOWN; // celle del piccolo: 3 righe per gli accenti, 2 discendenti
/** Maiuscole. Ogni blocco: prima riga i segni, poi 7 righe in colonne da 6. */
const SHEET = [`
ABCDEFGH
.###..####...###..####..#####.#####..###..#...#.
#...#.#...#.#...#.#...#.#.....#.....#...#.#...#.
#...#.#...#.#.....#...#.#.....#.....#.....#...#.
#####.####..#.....#...#.####..####..#.###.#####.
#...#.#...#.#.....#...#.#.....#.....#...#.#...#.
#...#.#...#.#...#.#...#.#.....#.....#...#.#...#.
#...#.####...###..####..#####.#......####.#...#.
`, `
NOPQRSTUVWXYZ
#...#..###..####...###..####...####.#####.#...#.#...#.#...#.#...#.#...#.#####.
##..#.#...#.#...#.#...#.#...#.#.......#...#...#.#...#.#...#.#...#.#...#.....#.
##..#.#...#.#...#.#...#.#...#.#.......#...#...#.#...#.#...#..#.#..#...#....#..
#.#.#.#...#.####..#...#.####...###....#...#...#.#...#.#.#.#...#....#.#....#...
#..##.#...#.#.....#.#.#.#.#.......#...#...#...#.#...#.#.#.#..#.#....#....#....
#..##.#...#.#.....#..#..#..#......#...#...#...#..#.#..##.##.#...#...#...#.....
#...#..###..#......##.#.#...#.####....#....###....#...#...#.#...#...#...#####.
`];
// Tutto il resto, segno per segno: larghezze diverse e discendenti in colonne sarebbero illeggibili.
const G = {
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'], J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'], K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'], M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  a: ['', '', '.###.', '....#', '.####', '#...#', '.####'], b: ['#', '#', '####.', '#...#', '#...#', '#...#', '####.'], c: ['', '', '.###', '#...', '#...', '#...', '.###'],
  d: ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####'], e: ['', '', '.###.', '#...#', '#####', '#....', '.###.'], f: ['..##', '.#..', '####', '.#..', '.#..', '.#..', '.#..'],
  g: ['', '', '.####', '#...#', '#...#', '#...#', '.####', '....#', '.###.'], h: ['#', '#', '####.', '#...#', '#...#', '#...#', '#...#'], i: ['#', '', '#', '#', '#', '#', '#'],
  j: ['..#', '', '..#', '..#', '..#', '..#', '..#', '..#', '##.'], k: ['#', '#', '#..#', '#.#.', '##..', '#.#.', '#..#'], l: ['#.', '#.', '#.', '#.', '#.', '#.', '.#'],
  m: ['', '', '##.#.', '#.#.#', '#.#.#', '#.#.#', '#.#.#'], n: ['', '', '####.', '#...#', '#...#', '#...#', '#...#'], o: ['', '', '.###.', '#...#', '#...#', '#...#', '.###.'],
  p: ['', '', '####.', '#...#', '#...#', '#...#', '####.', '#', '#'], q: ['', '', '.####', '#...#', '#...#', '#...#', '.####', '....#', '....#'], r: ['', '', '#.##', '##..', '#...', '#...', '#...'],
  s: ['', '', '.####', '#....', '.###.', '....#', '####.'], t: ['.#.', '.#.', '###', '.#.', '.#.', '.#.', '..#'], u: ['', '', '#...#', '#...#', '#...#', '#...#', '.####'],
  v: ['', '', '#...#', '#...#', '#...#', '.#.#.', '..#..'], w: ['', '', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'], x: ['', '', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  y: ['', '', '#...#', '#...#', '#...#', '#...#', '.####', '....#', '.###.'], z: ['', '', '#####', '...#.', '..#..', '.#...', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'], 1: ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'], 2: ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  3: ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'], 4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'], 5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '####.', '#...#', '#...#', '#...#', '.###.'], 7: ['#####', '....#', '...#.', '...#.', '..#..', '..#..', '..#..'], 8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '.': ['', '', '', '', '', '', '#'], ',': ['', '', '', '', '', '.#', '.#', '#.'], ';': ['', '', '.#', '', '', '.#', '.#', '#.'], ':': ['', '', '#', '', '', '#'],
  '!': ['#', '#', '#', '#', '#', '', '#'], '?': ['.###.', '#...#', '....#', '...#.', '..#..', '', '..#..'], '¡': ['#', '', '#', '#', '#', '#', '#'], '¿': ['..#..', '', '..#..', '.#...', '#....', '#...#', '.###.'],
  "'": ['#', '#'], '’': ['.#', '.#', '#.'], '‘': ['.#', '#.', '#.'], '"': ['#.#', '#.#'], '“': ['.#.#', '#.#.', '#.#.'], '”': ['.#.#', '.#.#', '#.#.'], '′': ['.#', '#.', '#.'], '″': ['.#.#', '#.#.', '#.#.'], '`': ['#.', '.#'],
  '(': ['.#', '#.', '#.', '#.', '#.', '#.', '.#'], ')': ['#.', '.#', '.#', '.#', '.#', '.#', '#.'], '[': ['##', '#.', '#.', '#.', '#.', '#.', '##'], ']': ['##', '.#', '.#', '.#', '.#', '.#', '##'],
  '{': ['.##', '.#.', '.#.', '#..', '.#.', '.#.', '.##'], '}': ['##.', '.#.', '.#.', '..#', '.#.', '.#.', '##.'], '<': ['', '..#', '.#.', '#..', '.#.', '..#'], '>': ['', '#..', '.#.', '..#', '.#.', '#..'],
  '-': ['', '', '', '###'], '–': ['', '', '', '####'], '—': ['', '', '', '######'], '_': ['', '', '', '', '', '', '#####'], '+': ['', '..#..', '..#..', '#####', '..#..', '..#..'], '=': ['', '', '####', '', '####'],
  '*': ['', '#.#', '.#.', '#.#'], '×': ['', '', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'], '/': ['...#', '...#', '..#.', '..#.', '.#..', '.#..', '#...'], '\\': ['#...', '#...', '.#..', '.#..', '..#.', '..#.', '...#'], '|': ['#', '#', '#', '#', '#', '#', '#'],
  '%': ['##..#', '##..#', '...#.', '..#..', '.#...', '#..##', '#..##'], '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'], '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'], '@': ['.###.', '#...#', '#.###', '#.#.#', '#.###', '#....', '.###.'],
  '$': ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..'], '€': ['..###', '.#...', '####.', '.#...', '####.', '.#...', '..###'], '^': ['.#.', '#.#'], '~': ['', '', '', '.#..#', '#.##.'],
  '°': ['.#.', '#.#', '.#.'], 'º': ['.#.', '#.#', '.#.', '###'], 'ª': ['.##', '#.#', '.##', '###'], '·': ['', '', '', '#'], '•': ['', '', '##', '##'], '…': ['', '', '', '', '', '', '#.#.#'],
  '«': ['', '', '.#.#', '#.#.', '.#.#'], '»': ['', '', '#.#.', '.#.#', '#.#.'],
  '→': ['', '..#..', '...#.', '#####', '...#.', '..#..'], '←': ['', '..#..', '.#...', '#####', '.#...', '..#..'], '↑': ['..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..'], '↓': ['', '..#..', '..#..', '..#..', '#.#.#', '.###.', '..#..'],
  '↵': ['....#', '....#', '..#.#', '.#..#', '#####', '.#...', '..#..'], '✚': ['..#..', '..#..', '#####', '#####', '..#..', '..#..'], '✓': ['', '....#', '...##', '#..#.', '##.#.', '.##..', '..#..'], '✕': ['', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  '★': ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'], '☆': ['...#...', '..#.#..', '###.###', '.#...#.', '..#.#..', '.#.#.#.', '.#...#.'], '♥': ['', '.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
  '●': ['', '.###.', '#####', '#####', '#####', '.###.'], '■': ['', '#####', '#####', '#####', '#####', '#####'], '▲': ['', '..#..', '..#..', '.###.', '.###.', '#####'], '▼': ['', '#####', '.###.', '.###.', '..#..', '..#..'], '▶': ['#...', '##..', '###.', '####', '###.', '##..', '#...'], '◀': ['...#', '..##', '.###', '####', '.###', '..##', '...#'],
  '©': ['.#####.', '#.....#', '#..##.#', '#.#...#', '#..##.#', '#.....#', '.#####.'], '♪': ['..#..', '..##.', '..#.#', '..#..', '###..', '###..', '.#...'],
  Æ: ['.####', '#.#..', '#.#..', '#####', '#.#..', '#.#..', '#.###'], ß: ['.##.', '#..#', '#.#.', '#..#', '#..#', '#..#', '#.#.'], ø: ['', '', '.####', '#..##', '#.#.#', '##..#', '####.'],
};
SHEET.forEach((s) => { const [chars, ...rows] = s.trim().split('\n'); [...chars].forEach((c, i) => { G[c] = rows.map((r) => r.slice(i * 6, i * 6 + 5)); }); });
const MARK = { '\u0300': ['#.', '.#'], '\u0301': ['.#', '#.'], '\u0302': ['.#.', '#.#'], '\u0308': ['#.#'], '\u0303': ['.##', '##.'], '\u030a': ['.#.', '#.#', '.#.'] };

/** Griglia booleana {w, rows:[Uint8Array]} del segno, accenti compresi. */
function glyphGrid(ch) {
  let base = ch, mark = null;
  if (!G[ch]) { const d = ch.normalize('NFD'); if (d.length > 1 && G[d[0]]) { base = d[0]; mark = MARK[d[1]]; } else if (d[0] === 'ç' || d[1] === '\u0327') base = d[0]; }
  const src = G[base] || (ch === ' ' || ch === '\u00a0' || ch === '\t' ? [] : G['?']);
  let w = Math.max(1, ...src.map((r) => r.length));
  if (!src.length) w = 3;
  if (mark && base === 'i') w = Math.max(w, 2);
  const rows = Array.from({ length: ROWS }, () => new Uint8Array(w)), low = base === base.toLowerCase();
  src.forEach((r, y) => { if (mark && (base === 'i' || base === 'j') && y === 0) return; for (let x = 0; x < r.length; x++) if (r[x] === '#') rows[UP + y][x] = 1; });
  if (mark) { const y0 = low ? UP + 2 - 1 - mark.length : UP - 1 - mark.length, x0 = Math.max(0, Math.round((w - mark[0].length) / 2)); mark.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === '#') rows[Math.max(0, y0 + y)][x0 + x] = 1; }); }
  return { w, rows, low };
}
/** Righe del piccolo da ripetere: tratti orizzontali di maiuscole e minuscole. 12 righe di corpo. */
const R_CAP = [0, 1, 2, 3, 3, 4, 5, 5, 6, 7, 7, 8, 8, 9, 9, 10, 11], R_LOW = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 7, 8, 8, 9, 9, 10, 11];
const CENTER = new Set('ITYVXvxyt1!?/\\|:.;,\'’‘′`il'), KEEP = new Set('★☆♥©●■▲▼▶◀→←↑↓✚✓✕');
function bigGrid(ch) {
  const g = glyphGrid(ch), base = ch.normalize('NFD')[0];
  // Simboli: raddoppio pulito con angoli smussati. Lettere: si ispessiscono le colonne portanti.
  if (KEEP.has(ch)) {
    const w = g.w * 2, rows = Array.from({ length: 18 }, () => new Uint8Array(w)), at = (x, y) => (y >= 0 && y < ROWS && x >= 0 && x < g.w ? g.rows[y][x] : 0);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < g.w; x++) {
      const p = at(x, y), u = at(x, y - 1), d = at(x, y + 1), l = at(x - 1, y), r = at(x + 1, y), Y = y * 2 - 2;
      const put = (dx, dy, v) => { const q = Y + dy; if (v && q >= 0 && q < 18) rows[q][x * 2 + dx] = 1; };
      put(0, 0, l === u && l !== d && u !== r ? l : p); put(1, 0, u === r && u !== l && r !== d ? r : p); put(0, 1, d === l && d !== r && l !== u ? l : p); put(1, 1, r === d && r !== u && d !== l ? r : p);
    }
    return { w, rows };
  }
  const cols = [];
  const last = g.w - 1, mid = g.w >> 1;
  for (let x = 0; x < g.w; x++) { cols.push(x); if (g.w <= 2 ? g.rows.some((r) => r[x]) : CENTER.has(base) ? x === mid || (x === last && 'vVXxYy'.includes(base)) || (x === 0 && 'vVXxYy'.includes(base)) : x === 0 || x === last) cols.push(x); }
  const isLow = g.low && /[a-zß-ÿ]/.test(ch), map = (isLow ? R_LOW : R_CAP), rows = map.map((y) => Uint8Array.from(cols, (x) => g.rows[y][x]));
  while (rows.length < 18) rows.push(new Uint8Array(cols.length));
  const w = cols.length, src = rows.map((r) => r.slice()), at = (x, y) => (y >= 0 && y < rows.length && x >= 0 && x < w ? src[y][x] : 0);
  const cy = (rows.length - 1) / 2 + 0.6, cx = (w - 1) / 2;
  // Chiude i passaggi in diagonale riempiendo il pixel più esterno: curve tonde e tratti continui.
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < w; x++) for (const s of [-1, 1]) if (at(x, y) && at(x + s, y + 1) && !at(x + s, y) && !at(x, y + 1)) {
    const a = Math.abs(x + s - cx) + Math.abs(y - cy) * 0.6, b = Math.abs(x - cx) + Math.abs(y + 1 - cy) * 0.6;
    if (a > b) { if (x + s >= 0 && x + s < w) rows[y][x + s] = 1; } else rows[y + 1][x] = 1;
  }
  return { w, rows };
}
export const FONTS = {
  small: { grid: glyphGrid, top: UP, gap: 1, space: 3, h: CAP },
  big: { grid: bigGrid, top: 5, gap: 1, space: 5, h: 12 },
};
const grids = new Map();
export function glyph(font, ch) {
  const k = font + ch;
  let g = grids.get(k);
  if (!g) { g = FONTS[font].grid(ch); if (ch === ' ' || ch === '\u00a0') g = { w: FONTS[font].space, rows: [] }; grids.set(k, g); }
  return g;
}
export function measure(str, { scale = 1, font = 'small' } = {}) {
  const f = FONTS[font] ? font : 'small'; let w = 0;
  for (const ch of String(str)) w += glyph(f, ch).w + FONTS[f].gap;
  return Math.max(0, w - FONTS[f].gap) * scale;
}
/** Bitmap di un segno con ombra (piccolo) o contorno, sfumatura a due toni e spessore (grande). Margine 1 a sinistra, `top`+1 sopra. */
export function glyphBmp(font, ch, color, shadow) {
  const g = glyph(font, ch), b = bmp(g.w + 3, g.rows.length + 4), c = hex(color), s = shadow ? hex(shadow) : 0;
  const lo = font === 'big' && s ? mix(c, s, 0.2) : c, on = (x, y) => g.rows[y]?.[x], at = (x, y, v) => { if (!b.px[(y + 1) * b.w + x + 1]) b.px[(y + 1) * b.w + x + 1] = v; };
  g.rows.forEach((r, y) => r.forEach((v, x) => { if (v) at(x, y, font === 'big' && y >= FONTS.big.top + 7 ? lo : c); }));
  if (s) g.rows.forEach((r, y) => r.forEach((v, x) => {
    if (!v) return;
    if (font === 'small') at(x + 1, y + 1, s);
    else { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!on(x + i, y + j)) at(x + i, y + j, s); at(x, y + 2, s); at(x + 1, y + 2, s); at(x - 1, y + 2, s); }
  }));
  return b;
}

/** Disegna su ctx; i segni composti stanno in cache per colore e scala. makeCanvas(bitmap, scala) → canvas. */
export function createText(makeCanvas) {
  const sets = new Map();
  return (ctx, str, x, y, { color = '#fff', shadow = '#000', scale = 1, align = 'left', font = 'small' } = {}) => {
    if (!FONTS[font]) font = 'small';
    str = String(str);
    const total = measure(str, { scale, font }), F = FONTS[font], key = `${font}|${color}|${shadow}|${scale}`;
    let set = sets.get(key);
    // I colori animati creano serie nuove a ogni fotogramma: oltre il tetto si butta la più vecchia.
    if (!set) { sets.set(key, (set = new Map())); if (sets.size > 160) sets.delete(sets.keys().next().value); }
    let px = Math.round(align === 'center' ? x - total / 2 : align === 'right' ? x - total : x);
    const py = Math.round(y) - (F.top + 1) * scale;
    for (const ch of str) {
      const g = glyph(font, ch);
      if (g.rows.length) {
        let cv = set.get(ch);
        if (!cv) set.set(ch, (cv = makeCanvas(glyphBmp(font, ch, toHex(color), shadow && toHex(shadow)), scale)));
        ctx.drawImage(cv, px - scale, py);
      }
      px += (g.w + F.gap) * scale;
    }
    return total;
  };
}
/** Accetta anche i colori CSS estesi, che la bitmap non sa leggere. */
const named = { white: '#ffffff', black: '#000000', red: '#ff0000', yellow: '#ffff00' };
export function toHex(c) {
  if (typeof c === 'number') return c;
  if (c[0] === '#') return c.length === 5 ? c.slice(0, 4) : c.slice(0, 7);
  const m = /rgba?\(([^)]+)\)/.exec(c);
  if (m) { const [r, g, b] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  return named[c] || '#ffffff';
}
