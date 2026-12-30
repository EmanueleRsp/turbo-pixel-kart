// Marchio e coppe.
import { bmp, set, get, poly, rect, hex, mix, shade, trim } from './pix.js';
import { mat, Model, bake, render, FRONT_LIGHT } from './solid.js';
import { star } from './objects.js';
import { WORD, ornament } from './logo-own.js';

/** Lettere del marchio: poligoni su griglia 10×12, con eventuali fori. */
const L = {
  T: [[[0, 0], [10, 0], [10, 3.2], [6.8, 3.2], [6.8, 12], [3.2, 12], [3.2, 3.2], [0, 3.2]]],
  U: [[[0, 0], [3.5, 0], [3.5, 8.2], [4.2, 9], [5.8, 9], [6.5, 8.2], [6.5, 0], [10, 0], [10, 9.4], [7.6, 12], [2.4, 12], [0, 9.4]]],
  R: [[[0, 0], [7.6, 0], [10, 2.2], [10, 5.4], [8.2, 7.2], [10.2, 12], [6.4, 12], [4.9, 7.8], [3.5, 7.8], [3.5, 12], [0, 12]], [[3.5, 2.8], [3.5, 5.2], [6, 5.2], [6.6, 4.6], [6.6, 3.4], [6, 2.8]]],
  B: [[[0, 0], [7.6, 0], [9.6, 1.9], [9.6, 4.4], [8.4, 5.8], [10, 7.4], [10, 10], [8, 12], [0, 12]], [[3.5, 2.7], [3.5, 4.7], [5.8, 4.7], [6.3, 4.2], [6.3, 3.2], [5.8, 2.7]], [[3.5, 7.2], [3.5, 9.3], [6, 9.3], [6.6, 8.8], [6.6, 7.7], [6, 7.2]]],
  O: [[[2.6, 0], [7.4, 0], [10, 2.6], [10, 9.4], [7.4, 12], [2.6, 12], [0, 9.4], [0, 2.6]], [[4.1, 3], [3.5, 3.6], [3.5, 8.4], [4.1, 9], [5.9, 9], [6.5, 8.4], [6.5, 3.6], [5.9, 3]]],
  P: [[[0, 0], [7.6, 0], [10, 2.3], [10, 6], [7.6, 8.3], [3.5, 8.3], [3.5, 12], [0, 12]], [[3.5, 2.8], [3.5, 5.5], [6, 5.5], [6.6, 4.9], [6.6, 3.4], [6, 2.8]]],
  S: [[[2.2, 0], [9.4, 0], [9.4, 3], [4, 3], [3.5, 3.5], [3.5, 4.1], [4, 4.6], [7.6, 4.6], [10, 6.8], [10, 9.8], [7.8, 12], [0.4, 12], [0.4, 9], [6, 9], [6.5, 8.5], [6.5, 7.9], [6, 7.4], [2.4, 7.4], [0, 5.2], [0, 2.2]]],
  I: [[[0, 0], [3.6, 0], [3.6, 12], [0, 12]]],
  X: [[[0, 0], [4, 0], [5, 3], [6, 0], [10, 0], [7.2, 6], [10, 12], [6, 12], [5, 9], [4, 12], [0, 12], [2.8, 6]]],
  E: [[[0, 0], [9, 0], [9, 3], [3.5, 3], [3.5, 4.6], [8, 4.6], [8, 7.4], [3.5, 7.4], [3.5, 9], [9, 9], [9, 12], [0, 12]]],
  L: [[[0, 0], [3.5, 0], [3.5, 9], [9, 9], [9, 12], [0, 12]]],
  K: [[[0, 0], [3.5, 0], [3.5, 4.4], [6, 0], [10, 0], [6.7, 5.7], [10.2, 12], [6.2, 12], [3.5, 7.4], [3.5, 12], [0, 12]]],
  A: [[[3, 0], [7, 0], [10.4, 12], [6.8, 12], [6.3, 9.8], [3.7, 9.8], [3.2, 12], [-0.4, 12]], [[5, 3.6], [4.2, 7.2], [5.8, 7.2]]],
};
const widthOf = (ch) => (ch === 'I' ? 3.6 : 'EL'.includes(ch) ? 9 : 10);
/** Maschera di una parola inclinata: 1 dove c'è lettera. */
function word(str, sx, sy, slant, gap) {
  const total = [...str].reduce((a, c) => a + widthOf(c) + gap, -gap), w = Math.ceil(total * sx + slant * 12 * sy) + 4, h = Math.ceil(12 * sy) + 2, m = bmp(w, h);
  let x = 0;
  for (const ch of str) {
    L[ch].forEach((pts, i) => poly(m, pts.map(([a, b]) => [1 + (x + a) * sx + (12 - b) * sy * slant, 1 + b * sy]), i ? () => 0 : 1));
    // I fori: poly non scrive zeri, quindi si cancellano qui.
    L[ch].slice(1).forEach((pts) => { const t = bmp(w, h); poly(t, pts.map(([a, b]) => [1 + (x + a) * sx + (12 - b) * sy * slant, 1 + b * sy]), 1); for (let k = 0; k < t.px.length; k++) if (t.px[k]) m.px[k] = 0; });
    x += widthOf(ch) + gap;
  }
  return m;
}
/** Stende una maschera sul marchio: spessore, contorno, fasce di colore con riga d'orizzonte e filo di luce. */
function stamp(b, m, x0, y0, { bands, edge, side, depth, light }) {
  const E = hex(edge), S = hex(side), LI = hex(light), on = (x, y) => get(m, x, y), B = bands.map(hex);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (on(x, y)) for (let d = 0; d <= depth + 2; d++) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j) < 4) set(b, x0 + x + i + (d >> 1), y0 + y + j + d, E);
  for (let d = depth; d > 0; d--) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (on(x, y)) set(b, x0 + x + (d >> 1), y0 + y + d, S);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (on(x, y)) {
    const v = y / m.h, k = v * B.length, i = Math.floor(k), dith = k - i > 0.72 && (x + y) & 1 ? 1 : 0;
    let c = B[Math.min(B.length - 1, i + dith)];
    if (!on(x, y - 1) || (!on(x - 1, y) && v < 0.7)) c = LI; else if (!on(x, y + 1)) c = mix(c, side, 0.45);
    set(b, x0 + x, y0 + y, c);
  }
}
/** Marchio 252×112 circa: TURBO in corsa su una fascia a scacchi, sotto la seconda parola del gioco e KART, con il suo eventuale ornamento (logo-own.js). */
export function logoBmp() {
  const b = bmp(300, 140);
  // Scie di velocità alle spalle della scritta.
  [[18, 40, '#ff7a2e'], [27, 58, '#ffd23e'], [36, 34, '#e8354a'], [47, 66, '#ff7a2e'], [56, 46, '#ffd23e']].forEach(([y, l, c], i) => { for (let k = 0; k < 4; k++) rect(b, 64 - l + (4 - k), y + k, l, 1, k < 1 ? mix(c, '#ffffff', 0.4) : c); for (let q = 0; q < 3; q++) rect(b, 64 - l - 6 - q * 7 + i, y + 1, 4 - q, 2, c); });
  const t = word('TURBO', 3.5, 4.1, 0.2, 1.1);
  // Fascia inclinata sotto TURBO, con due file di scacchi per bordo.
  const K = 11 / 262, top = 86, H = 39, cols = ['#fff1d6', '#2c2350'].map(hex), mid = hex('#3d2d70');
  poly(b, [[20, top - 3], [286, top - 3 - 266 * K], [278, top + H + 3 - 258 * K], [12, top + H + 3]], '#150f2b');
  poly(b, [[24, top], [282, top - 258 * K], [275, top + H - 251 * K], [17, top + H]], (x, y) => { const v = y - top + (x - 20) * K, r = v < 8 ? Math.floor(v / 4) : v >= H - 8 ? Math.floor((v - H + 8) / 4) : -1; return r < 0 ? mid : cols[(Math.floor((x + v * 0.2) / 4) + r) & 1]; });
  stamp(b, t, 48, 12, { bands: ['#fff27a', '#ffd83a', '#ffb224', '#ff7e22', '#f0482c'], edge: '#150f2b', side: '#8f1d3f', depth: 6, light: '#fffbe0' });
  const p = word(WORD, 2.1, 2.1, 0.2, 1.4), k = word('KART', 2.1, 2.1, 0.2, 1.4);
  stamp(b, p, 40, 89, { bands: ['#dffcff', '#8aeef8', '#3fc4f0', '#2f8ae8'], edge: '#150f2b', side: '#1e3f98', depth: 3, light: '#ffffff' });
  stamp(b, k, 158, 84, { bands: ['#ffe0f0', '#ff9ac8', '#ff5a94', '#e8354a'], edge: '#150f2b', side: '#8f1d3f', depth: 3, light: '#ffffff' });
  ornament?.(b);
  // Scintille a croce sugli spigoli.
  for (const [x, y, r] of [[252, 15, 6], [60, 70, 4], [248, 84, 4]]) for (let q = -r; q <= r; q++) { const c = hex(Math.abs(q) < r * 0.5 ? '#ffffff' : '#fff27a'); set(b, x + q, y, c); set(b, x, y + q, c); if (Math.abs(q) < 2) { set(b, x + q, y + 1, c); set(b, x + q, y - 1, c); } }
  return trim(b);
}

const METAL = [['#ffc62e', '#c8371e'], ['#cfd8e6', '#3a6cc8'], ['#d98a4a', '#3f8a5a'], ['#8d86a6', '#5a5378']];
/** Coppa 48×56: metallo secondo la medaglia (1 oro, 2 argento, 3 bronzo), emblema del trofeo. Senza rank = oro. */
export function cupBmp(id, rank = 1) {
  const [metal, base] = METAL[(rank || 1) - 1] || METAL[3], m = new Model().group('obj', [0, 0, 0]);
  const g = mat(metal, { shiny: 2 }), b = mat('#4a3050', { shiny: 1 }), e = mat(base, { shiny: 1 });
  m.box(b, 0, 0, 3, 20, 16, 6, { b: 1.2 }); m.box(g, 0, -8, 3.2, 10, 1, 3, { b: 0.3 }); m.cyl(g, 0, 0, 7.4, 7, 2.4, { r2: 4.6 });
  m.cyl(g, 0, 0, 12, 2.4, 9); m.ball(g, 0, 0, 13.4, 3.6, 3.6, 2.2);
  m.ball(g, 0, 0, 30, 12.4, 12.4, 14.6, { cut: [[0, 0, 1, 0.4]] }); m.cyl(g, 0, 0, 30.6, 13.4, 2.4); m.cyl(mat(shade(hex(metal), -0.32)), 0, 0, 31.6, 11.4, 0.8);
  m.pair((s) => { const pts = []; for (let i = 0; i <= 10; i++) { const a = -1.5 + i * 0.32; pts.push([s * (11.4 + Math.cos(a) * 7.6), 0, 24 + Math.sin(a) * 6.4, 1.5]); } m.chain(g, pts); });
  if (id === 'saetta') { m.prism(e, 0.6, -12.4, 27.4, [[-1.4, 0], [4, 0], [1, -6], [-4.4, -6]], 2.6); m.prism(e, -0.4, -12, 21.6, [[0.6, 1.6], [5.4, 1.6], [-3.6, -7.4]], 2.6); }
  else if (id === 'peperoncino') { m.chain(e, [[-3, -12.2, 26, 2.8], [-2.4, -12.4, 22.4, 2.6], [0.4, -12, 19, 2], [4, -11, 17.4, 0.9]]); m.chain(mat('#3f9e3a'), [[-3.2, -12.2, 28.4, 1.6], [-1.6, -12.4, 30, 0.8]]); }
  else if (id === 'bussola') { m.cyl(e, 0, -11.2, 23, 7, 2.6, { axis: 'y' }); m.cyl(mat('#fff4d8'), 0, -12.4, 23, 5.4, 1.4, { axis: 'y' }); for (const [c, k] of [['#d8322e', 1], ['#3a4468', -1]]) m.prism(mat(c), 0, -13.6, 23, [[-1.9, 0], [1.9, 0], [0, 6 * k]], 1.6, { rot: [0, 24, 0] }); }
  else star(m, base, 0, -11.6, 22.6, 6.4, 3, 2);
  return trim(render(bake(m), { w: 70, h: 80, ax: 35, ay: 70, ppu: 1.35, pitch: 12, edge: 3, light: FRONT_LIGHT }));
}
