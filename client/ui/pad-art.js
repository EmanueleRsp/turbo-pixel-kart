// Gamepad disegnato a pixel: figura grande con i pulsanti che si accendono, e simboli piccoli per aiuti e schede.
import { C, rect, chip } from './kit.js';

/** Colori dei pulsanti, gli stessi in schema e aiuti. */
export const PAD_INK = Object.freeze({ A: C.green, B: C.red, X: C.blue, Y: C.yellow });
const PS_INK = { A: C.blue, B: C.red, X: C.pink, Y: C.teal };
export const padInk = (k, kind) => (kind === 'ps' ? PS_INK : PAD_INK)[k];
const PS_CAP = { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', Start: 'Options' };
/** Scritta del pulsante sul pad vero; i quattro simboli PlayStation li disegna drawSymbol. */
export const padCap = (k, kind) => (kind === 'ps' && PS_CAP[k]) || k;
const PS_WORD = { A: 'Croce', B: 'Cerchio', X: 'Quadrato', Y: 'Triangolo' };
export const padWord = (k, kind) => (kind === 'ps' && PS_WORD[k]) || padCap(k, kind);

const SYMBOLS = {
  '✕': ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'],
  '○': ['..###..', '.#...#.', '#.....#', '#.....#', '#.....#', '.#...#.', '..###..'],
  '□': ['#######', '#.....#', '#.....#', '#.....#', '#.....#', '#.....#', '#######'],
  '△': ['...#...', '..#.#..', '..#.#..', '.#...#.', '.#...#.', '#.....#', '#######'],
};
export const isSymbol = (s) => s in SYMBOLS;
/** Simbolo di 7×7 pixel. */
export function drawSymbol(ctx, s, x, y, color) {
  ctx.fillStyle = color;
  SYMBOLS[s].forEach((r, j) => { for (let i = 0; i < 7; i++) if (r[i] === '#') ctx.fillRect(Math.round(x) + i, y + j, 1, 1); });
}

export const PAD_W = 150, PAD_H = 92;
/** Centri dei pezzi, relativi all'angolo della figura: servono anche alle linee dello schema. */
export const PAD_AT = Object.freeze({
  LT: [31, -9], LB: [33, 4], RT: [119, -9], RB: [117, 4], LS: [38, 34], CROSS: [55, 58], RS: [95, 58],
  Y: [112, 23], X: [101, 34], B: [123, 34], A: [112, 45], START: [86, 30], VIEW: [64, 30],
});
/** Sul pad PlayStation croce e stick sinistro sono scambiati, e al centro c'è il touchpad. */
export const PS_AT = Object.freeze({ ...PAD_AT, LS: [55, 58], CROSS: [38, 34], START: [97, 21], VIEW: [53, 21] });
export const padAt = (kind) => (kind === 'ps' ? PS_AT : PAD_AT);

function disc(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  for (let y = -r; y <= r; y++) { const hw = Math.round(Math.sqrt(r * r - y * y + r * 0.6)); ctx.fillRect(cx - hw, cy + y, hw * 2 + 1, 1); }
}

let shell = null;
/** Guscio: corpo largo e due impugnature che si allargano verso il basso, contorno compreso. */
function buildShell() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = PAD_W; c.height = PAD_H;
  const half = (y) => {
    if (y < 14 || y > 90) return null;
    const out = y < 22 ? 50 + (y - 14) * 2 : y < 52 ? 66 + (y - 22) * 0.14 : y < 78 ? 70 + Math.sin((y - 52) / 17) * 3 : 71 - (y - 78) ** 2 * 0.13;
    const inn = y < 66 ? 0 : y < 76 ? 28 + (y - 66) * 1.7 : 45 + (y - 76) * 0.7;
    return out > inn ? [Math.round(inn), Math.round(out)] : null;
  };
  const row = (y, grow, color) => {
    const h = half(y);
    if (!h) return;
    const a = Math.max(0, h[0] - (h[0] ? grow : 0)), b = h[1] + grow, m = PAD_W / 2;
    g.fillStyle = color;
    if (!a) g.fillRect(m - b, y, b * 2, 1); else { g.fillRect(m - b, y, b - a, 1); g.fillRect(m + a, y, b - a, 1); }
  };
  for (let y = 14; y <= 90; y++) for (const d of [-1, 0, 1]) { const h = half(y); if (h) { g.save(); g.translate(0, d); row(y, 1, C.ink); g.restore(); } }
  for (let y = 14; y <= 90; y++) row(y, 0, y < 17 ? C.cream : y < 60 ? '#5a4796' : C.violet);
  for (let y = 24; y < 64; y++) { g.fillStyle = '#6854a8'; g.fillRect(PAD_W / 2 - 30, y, 60, 1); }
  return c;
}

/** `on`: stato letto da input.padState, o null. */
export function drawPad(ctx, art, x, y, on = null, kind = 'xbox') {
  shell ||= buildShell();
  const spots = padAt(kind), at = (k) => [x + spots[k][0], y + spots[k][1]], lit = (k) => !!on?.[k];
  for (const k of ['LT', 'RT', 'LB', 'RB']) {
    const [cx, cy] = at(k), w = k[1] === 'T' ? 26 : 34, h = 9;
    chip(ctx, cx - w / 2 - 1, cy - 5, w + 2, h + 2, C.ink, 2);
    chip(ctx, cx - w / 2, cy - 4, w, h, lit(k) ? C.yellow : k[1] === 'T' ? C.plum : C.lilac, 2);
    art.text(ctx, padCap(k, kind), cx + 0.5, cy - 4, { color: lit(k) || k[1] === 'B' ? C.ink : C.cream, shadow: null, align: 'center', font: 'small' });
  }
  ctx.drawImage(shell, x, y);
  if (kind === 'ps') { chip(ctx, x + 59, y + 17, 32, 19, C.ink, 2); chip(ctx, x + 60, y + 18, 30, 17, C.plum, 2); }
  for (const [k, dx, dy, press] of [['LS', on?.LEFT || on?.RIGHT || on?.UP || on?.DOWN ? 0 : on?.x || 0, on?.LEFT || on?.RIGHT || on?.UP || on?.DOWN ? 0 : on?.y || 0, on?.L3], ['RS', 0, on?.ry || 0, on?.R3]]) {
    const [cx, cy] = at(k), mx = Math.round(cx + dx * 3), my = Math.round(cy + dy * 3);
    disc(ctx, cx, cy, 11, C.ink); disc(ctx, cx, cy, 10, C.night);
    disc(ctx, mx, my, 8, C.ink); disc(ctx, mx, my, 7, press || dx || dy ? C.yellow : C.lilac); disc(ctx, mx, my, 4, press || dx || dy ? C.amber : C.violet);
  }
  const [px, py] = at('CROSS');
  rect(ctx, px - 11, py - 4, 23, 9, C.ink); rect(ctx, px - 4, py - 11, 9, 23, C.ink);
  rect(ctx, px - 10, py - 3, 21, 7, C.lilac); rect(ctx, px - 3, py - 10, 7, 21, C.lilac); rect(ctx, px - 1, py - 1, 3, 3, C.violet);
  for (const [k, dx, dy] of [['LEFT', -10, -3], ['RIGHT', 4, -3], ['UP', -3, -10], ['DOWN', -3, 4]]) if (lit(k)) rect(ctx, px + dx, py + dy, 7, 7, C.yellow);
  for (const k of ['Y', 'X', 'B', 'A']) {
    const [cx, cy] = at(k);
    disc(ctx, cx, cy + 1, 7, C.ink); disc(ctx, cx, cy, 6, lit(k) ? C.white : padInk(k, kind));
    if (kind === 'ps') drawSymbol(ctx, padCap(k, kind), cx - 3, cy - 3, C.ink);
    else art.text(ctx, k, cx + 1, cy - 4, { color: C.ink, shadow: null, align: 'center', font: 'small' });
  }
  for (const k of ['VIEW', 'START']) { const [cx, cy] = at(k); chip(ctx, cx - 5, cy - 3, 11, 7, C.ink, 2); chip(ctx, cx - 4, cy - 2, 9, 5, lit(k) ? C.yellow : C.lilac, 1); }
}

/** Croce direzionale di 11 pixel, col verso acceso: 'x' | 'y' | null. */
export function drawCross(ctx, x, y, axis = null) {
  rect(ctx, x + 3, y, 5, 11, C.ink); rect(ctx, x, y + 3, 11, 5, C.ink);
  rect(ctx, x + 4, y + 1, 3, 9, axis === 'x' ? C.lilac : C.cream); rect(ctx, x + 1, y + 4, 9, 3, axis === 'y' ? C.lilac : C.cream);
  if (axis === 'y') rect(ctx, x + 4, y + 1, 3, 9, C.cream);
  rect(ctx, x + 5, y + 5, 1, 1, C.violet);
  return 11;
}

const GLYPH = ['..######..', '.########.', '##.####.##', '#...##...#', '##.####.##', '##########', '###....###', '.#......#.'];
/** Sagoma di 10×8 pixel. */
export function padGlyph(ctx, x, y, color) {
  ctx.fillStyle = color;
  GLYPH.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') ctx.fillRect(x + i, y + j, 1, 1); });
}
