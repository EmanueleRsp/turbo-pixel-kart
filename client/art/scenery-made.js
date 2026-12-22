// Scenario costruito: edifici, macchinari, arredi. Misure in unità di mondo, origine al suolo.
import { mat } from './solid.js';
import { hash2 } from './pix.js';
import { ring } from './objects.js';
import { rock, grain, snow } from './scenery-nature.js';

const TAU = Math.PI * 2;
const steel = () => mat('#a4aebf', { shiny: 2 }), dark = () => mat('#3f4152', { shiny: 1 }), white = () => mat('#f6f2e8');
/** Assi di legno: fughe scure lungo una direzione locale. */
const planks = (w, axis = 'z') => (x, y, z) => { const v = axis === 'z' ? z : axis === 'x' ? x : y, u = ((v % w) + w) % w; return u < 0.8 ? -2 : hash2(Math.floor(v / w), Math.floor((axis === 'x' ? z : x) / 5), 4) < 0.18 ? -1 : 0; };
/** Mattoni sfalsati. */
const bricks = (w, h, lite) => (x, y, z, f) => {
  if (f === 0 || f === 1) return 0;
  const r = Math.floor(z / h), u = Math.abs(x) > Math.abs(y) && f < 4 && f >= 0 ? y : x, k = u + (r & 1 ? w / 2 : 0);
  if ((((z % h) + h) % h) < 0.9 || (((k % w) + w) % w) < 0.9) return -1;
  const q = hash2(Math.floor(k / w), r, 9); return q < 0.12 ? -1 : lite && q > 0.86 ? 1 : 0;
};
const stripes = (a, b, w) => (x, y, z) => ((((x + z) % (2 * w)) + 2 * w) % (2 * w) < w ? a : b);
const GLYPH = {
  '!': ['##', '##', '##', '##', '..', '##'],
  '>': ['#...', '##..', '###.', '####', '###.', '##..', '#...'],
};
/** Disegna un simbolo a quadretti (celle c) sulla faccia locale xz. */
const stamp = (g, c, col, ox = 0, oz = 0) => (x, y, z) => GLYPH[g][Math.floor((oz + GLYPH[g].length * c / 2 - z) / c)]?.[Math.floor((x - ox + GLYPH[g][0].length * c / 2) / c)] === '#' ? col : 0;

/** Finestre luminose di un palazzo: colori e luci spente sparse. */
const windows = (seed, w, h, cols, off) => (x, y, z, f) => {
  if (f === 0 || f === 1) return 0;
  const u = f === 2 || f === 3 ? y : x, i = Math.floor(u / w + 50), j = Math.floor(z / h + 50), fu = u / w + 50 - i, fz = z / h + 50 - j;
  if (fu < 0.24 || fu > 0.8 || fz < 0.26 || fz > 0.8) return 0;
  const q = hash2(i + f * 31, j, seed);
  return q < 0.42 ? off : cols[Math.floor(q * 97) % cols.length];
};

export const MADE = {
  staccionata: { ppu: 1.9, build(m) {
    const w = mat('#f7efe0'), s = mat('#d8c6a4');
    for (const z of [9, 18]) m.box(s, 0, 1.6, z, 66, 1.6, 4, { b: 0.4 });
    for (let i = -2; i <= 2; i++) m.prism(w, i * 14, -0.6, 0, [[-4, 0], [4, 0], [4, 21], [0, 26], [-4, 21]], 2.4, { tex: (x, y, z) => (Math.abs(x) < 0.5 && z > 4 && z < 19 ? -1 : 0) });
    for (const x of [-34, -20, -6, 9, 24, 35]) { m.cone(mat('#4fae44'), x, -3, 3, 2, 6); m.cone(mat('#4fae44'), x + 3, -3, 2, 1.8, 5, { rot: [0, 14, 0] }); }
  } },
  mulino: { ppu: 0.85, build(m) {
    m.cyl(mat('#9d8f86'), 0, 0, 6, 36, 12, { r2: 34, tex: bricks(12, 6) });
    m.cyl(mat('#f3e6cc'), 0, 0, 68, 32, 114, { r2: 21, tex: (x, y, z) => (Math.abs(z - 32) < 3 || Math.abs(z + 14) < 2 ? mat('#b5744a') : hash2(Math.floor((x + y) / 5), Math.floor(z / 4), 3) < 0.07 ? -1 : 0) });
    m.cyl(mat('#d2493c'), 0, 0, 128, 25, 6); m.cone(mat('#e05a44'), 0, 0, 150, 25, 40, { tex: (x, y, z) => ((((z + Math.sin(Math.atan2(y, x) * 12) * 1) % 7) + 7) % 7 < 1.6 ? -1 : 0) }); m.ball(mat('#ffd23a', { shiny: 1 }), 0, 0, 171, 3.4);
    m.box(mat('#7c4a2c'), 0, -30, 22, 17, 6, 27, { b: 1, tex: planks(4, 'x') }); m.ball(mat('#7c4a2c'), 0, -30.6, 35, 8.6, 3, 8);
    for (const [x, z] of [[-10, 66], [11, 90]]) { m.box(white(), x, -25, z, 12, 4, 14, { b: 0.6 }); m.box(mat('#6cc4ec', { shiny: 1 }), x, -26.4, z, 8, 3, 10, { tex: (a, b, c) => (Math.abs(a) < 0.9 || Math.abs(c) < 0.9 ? white() : 0) }); }
    // Pale: telaio di legno e tela bianca.
    m.cyl(dark(), 0, -30, 124, 5, 12, { axis: 'y' });
    for (let i = 0; i < 4; i++) {
      const a = 24 + i * 90, r = a * TAU / 360, d = (l, o) => [Math.sin(r) * l + Math.cos(r) * o, 124 + Math.cos(r) * l - Math.sin(r) * o];
      const [bx, bz] = d(33, 0); m.box(mat('#8a5a34'), bx, -36, bz, 3.4, 3, 66, { rot: [0, a, 0] });
      const [cx, cz] = d(38, 7.4); m.box(mat('#fffaf0'), cx, -37, cz, 13, 1.4, 50, { rot: [0, a, 0], tex: (x, y, z) => (Math.abs(((z + 25) % 10)) < 1.8 || Math.abs(x - 5.6) < 1 ? mat('#a8744a') : 0) });
    }
  } },
  ombrellone: { ppu: 1.8, build(m) {
    const cols = [mat('#f2453c'), mat('#fff6e4')];
    m.cyl(white(), 0, 0, 28, 1.6, 56, { rot: [0, 5, 0] });
    const seg = (x, y) => cols[Math.floor((Math.atan2(y, x) / TAU + 1) * 10 + 0.5) % 2];
    m.ball(cols[0], 2.4, 0, 43, 31, 31, 19, { rot: [0, 5, 0], cut: [[0, 0, -1, 0]], tex: (x, y) => seg(x, y) });
    for (let i = 0; i < 10; i++) { const a = i * TAU / 10; m.ball(cols[Math.round(a / TAU * 10) % 2], 2.4 + Math.cos(a) * 28, Math.sin(a) * 28, 43 - Math.cos(a) * 2.4, 8.6, 8.6, 3.6); }
    m.ball(mat('#ffd23a', { shiny: 1 }), 4, 0, 63, 2.6);
    m.box(mat('#3fa6e0'), 13, -10, 2, 40, 17, 2, { b: 0.6, rot: [0, 0, -12], tex: (x) => (Math.floor((x + 40) / 5) % 2 ? mat('#fff6e4') : 0) });
    m.ball(mat('#ffce3a', { shiny: 1 }), -18, -12, 7, 7, 7, 7, { rot: [30, 30, 0], tex: (x, y) => [mat('#f2453c'), white(), mat('#3f8ae8'), white(), mat('#ffce3a'), white()][Math.floor((Math.atan2(y, x) / TAU + 1) * 6) % 6] });
  } },
  barca: { ppu: 1.3, build(m) {
    const hull = mat('#e8503c', { shiny: 1 }), deck = mat('#d8a868');
    m.ball(hull, 0, 0, 20, 46, 17, 20, { cut: [[0, 0, 1, 0], [0, 0, -1, 17]], tex: (x, y, z) => (z > -3.4 ? white() : z < -13 ? mat('#2f4a7a') : 0) });
    m.ball(deck, 0, 0, 20.4, 43, 15, 1.6, { tex: planks(4, 'y') });
    m.cyl(mat('#9a6a3e'), -3, 0, 60, 1.7, 82); m.cyl(mat('#9a6a3e'), 13, 0, 29, 1.3, 32, { axis: 'x' });
    m.prism(mat('#fff6e4'), 0, 0, 34, [[0, 0], [34, 0], [0, 64]], 1.6, { tex: (x, y, z) => (Math.abs(z - 18) < 4 || Math.abs(z - 34) < 4 ? mat('#3fa6e0') : 0) });
    m.prism(mat('#ffe9c8'), -6, 0, 34, [[0, 0], [-26, 0], [0, 50]], 1.4); m.prism(mat('#ffd23a'), -2, 0, 98, [[0, -3], [13, 1], [0, 6]], 1);
    m.pair((s) => ring(m, mat('#ffffff'), s * 20, -16.4, 14, 4.2, 1.4, { n: 8 }));
  } },
  cassa: { ppu: 2, build(m) {
    const w = mat('#c08a4e'), f = mat('#96642f'), S = 16;
    m.box(w, 0, 0, S, 2 * S, 2 * S, 2 * S, { b: 0.8, rot: [0, 0, 28], tex: (x, y, z, k) => {
      const [u, v] = k < 2 ? [x, y] : k < 4 ? [y, z] : [x, z], e = Math.max(Math.abs(u), Math.abs(v));
      if (e > S - 4) return e < S - 3.2 ? -2 : (Math.abs(Math.abs(u) - S + 2) < 0.9 && Math.abs(Math.abs(v) - S + 2) < 0.9 ? dark() : f);
      if (Math.abs(u - v) < 2.8) return Math.abs(Math.abs(u - v) - 2.6) < 0.5 ? -2 : f;
      return (((v + 40) % 5) < 0.8 ? -2 : 0);
    } });
  } },
  bidone: { ppu: 2.2, build(m) {
    m.cyl(mat('#e2a51e', { shiny: 1 }), 0, 0, 16, 11, 32, { tex: (x, y, z, f) => (f >= 0 ? (Math.hypot(x, y) > 9.4 ? 0 : -1) : z > -5 && z < 6 ? stripes(mat('#2f2d3b'), mat('#f6c63a'), 4)(Math.atan2(y, x) * 11, 0, z) : 0) });
    for (const z of [1, 11, 22, 31.4]) m.cyl(mat('#f0b830', { shiny: 1 }), 0, 0, z, 11.8, 1.7);
    m.cyl(dark(), 4.6, -3, 32.4, 2, 1.4); m.ball(mat('#7ae04a', { glow: 2, shiny: 1 }), -6, -9, 0.8, 9, 6, 1.6); m.ball(mat('#7ae04a', { glow: 2 }), -5, -10.6, 7, 1.6, 1, 6);
  } },
  ingranaggio: { ppu: 1.6, build(m) {
    const g = mat('#c8873c', { shiny: 1 }), d = mat('#8f5a2c', { shiny: 1 }), gear = (x, y, z, R, n, a0, c) => {
      for (let i = 0; i < n; i++) { const a = a0 + i * 360 / n, r = a * TAU / 360; m.box(c, x + Math.sin(r) * R, y, z + Math.cos(r) * R, R * 0.3, 8, R * 0.34, { rot: [0, a, 0], tx: 0.74 }); }
      m.cyl(c, x, y, z, R, 7, { axis: 'y', tex: (u, v) => { const q = Math.hypot(u, v), a = Math.cos(Math.atan2(v, u) * 5); return q > R * 0.42 && q < R * 0.76 && a > 0.1 ? null : q > R * 0.9 ? 1 : 0; } });
      m.cyl(steel(), x, y - 1, z, R * 0.24, 10, { axis: 'y' }); m.cyl(dark(), x, y - 3, z, R * 0.1, 8, { axis: 'y' });
    };
    m.box(mat('#5a6072', { shiny: 1 }), 0, 4, 4, 50, 14, 8, { b: 1.4 });
    gear(-6, 0, 36, 26, 12, 0, g); gear(25, -2, 18, 13, 8, 12, d);
  } },
  ciminiera: { ppu: 0.85, build(m) {
    const br = mat('#b0563f');
    m.box(mat('#7c6a68'), 0, 0, 8, 52, 44, 16, { b: 2, tex: bricks(12, 6) });
    m.cyl(br, 0, 0, 86, 21, 142, { r2: 14.5, tex: (x, y, z) => (Math.abs(z - 44) < 6 || Math.abs(z - 22) < 6 ? white() : bricks(9, 5)(Math.atan2(y, x) * 18, 0, z, 5)) });
    m.cyl(mat('#d8674a'), 0, 0, 158, 18, 8); m.cyl(dark(), 0, 0, 162.4, 13, 1.4);
    for (const [x, z, r] of [[1, 171, 10], [9, 180, 12], [20, 186, 14], [34, 190, 12], [6, 190, 9]]) m.ball(mat('#8d8a9c', { contrast: 0.7 }), x, 0, z, r, r * 0.9, r * 0.86);
    for (let z = 22; z < 150; z += 7) m.box(steel(), 0, -21 + z * 0.044, z, 7, 1.6, 1.4);
  } },
  cartello: { ppu: 1.9, build(m) {
    const y = mat('#ffc52e'), k = mat('#2b2a38'), ex = stamp('!', 3.2, k, 0, 13);
    m.pair((s) => m.cyl(steel(), s * 9, 2, 14, 1.4, 28));
    const T = [[-23, 0], [23, 0], [26, 4], [3, 42], [-3, 42], [-26, 4]];
    m.prism(k, 0, 0, 18, T, 2.4); m.prism(y, 0, -1, 20.6, T.map(([a, b]) => [a * 0.83, b * 0.85]), 2.4, { tex: ex });
    m.box(y, 0, 0, 11, 44, 2.4, 7, { b: 0.5, tex: stripes(k, y, 4) });
  } },
  lapide: { ppu: 2.1, build(m) {
    const s = mat('#8d93ab'), d = mat('#565c78');
    m.box(mat('#747a94'), 0, 0, 3, 32, 14, 6, { b: 1, tex: grain(2, 0.06, 1.6) });
    const rip = ['##..#.##.', '#.#.#.#.#', '##..#.##.', '#.#.#.#..', '#.#.#.#..'];
    const tex = (x, y, z, f) => (rip[Math.floor((28 - z) / 2)]?.[Math.floor((x + 8.4) / 1.85)] === '#' ? d : (Math.abs(z - 13.6) < 0.6 && Math.abs(x) < 7) ? d : Math.abs(x - 6 + Math.sin(z) * 1.2) < 0.5 && z > 30 ? d : grain(2, 0.05, 1.6)(x, y, z));
    m.box(s, 0, 0, 16, 23, 7, 22, { b: 1, rot: [0, 3, 0], tex: (x, y, z, f) => tex(x, y, z + 16, f) }); m.cyl(s, 0.8, 0, 27, 11.4, 7, { axis: 'y', tex: (x, y, z, f) => tex(x, z, 27 - y, f) });
    m.ball(mat('#4f8a4c'), -9, -5, 6, 6, 3.4, 2.6); m.ball(mat('#4f8a4c'), 9.4, -3, 30, 5, 4, 2.4); m.ball(mat('#5d6a52'), 0, -3, 0, 21, 12, 2.4);
  } },
  lanterna: { ppu: 1.7, build(m) {
    const k = mat('#3c3850', { shiny: 1 }), gl = mat('#ffb62e', { glow: 3 });
    m.cyl(k, 0, 0, 2, 6.4, 4, { r2: 4.4 }); m.cyl(k, 0, 0, 30, 1.9, 56); m.chain(k, [[0, 0, 57, 1.7], [3, 0, 62, 1.6], [10, 0, 64, 1.5], [16, 0, 61, 1.3]]);
    m.chain(k, [[1, 0, 48, 1], [10, 0, 63, 0.9]]); m.cyl(k, 16, 0, 57, 0.7, 6);
    m.box(gl, 16, 0, 44, 10, 10, 13, { tx: 1.16, ty: 1.16, tex: (x, y, z) => (Math.hypot(x, z + 1) < 3 ? mat('#fff3b0', { glow: 4 }) : 0) }); m.box(k, 16, 0, 36.6, 12, 12, 2, { b: 0.4 });
    m.box(k, 16, 0, 52.4, 14, 14, 4, { tx: 0.4, ty: 0.4 }); m.pair((s) => { m.box(k, 16 + s * 5.6, -5.6, 44, 1.3, 1.3, 14, { rot: [0, s * 3.4, 0] }); });
  } },
  bandiera: { ppu: 2, build(m) {
    m.cyl(steel(), 0, 0, 25, 1.3, 50); m.ball(mat('#ffd23a', { shiny: 1 }), 0, 0, 51.4, 2.2);
    for (let i = 0; i < 6; i++) m.box(mat(i % 2 ? '#e8384a' : '#f04a58'), 4 + i * 4.8, Math.sin(i * 1.2) * 2, 40 - i * 0.5 + Math.sin(i * 1.1), 5.2, 1.4, 17 - i * 1.4, { rot: [0, 4, Math.cos(i * 1.2) * 22], tex: (x, y, z) => (Math.abs(z) < 2.4 ? mat('#ffffff') : 0) });
    m.ball(snow(), 0, 0, 0, 12, 9, 4);
  } },
  teschio: { ppu: 1.5, build(m) {
    const b = mat('#efe3c6'), h = mat('#3a2230'), lava = mat('#ff7a22', { glow: 3 });
    m.ball(b, 0, 2, 32, 25, 24, 22, { tex: (x, y, z) => (Math.abs(x - 8 + Math.sin(z * 0.7) * 2.4) < 0.7 && z > 6 ? -2 : 0) }); m.box(b, 0, -9, 13, 28, 22, 16, { b: 4 });
    m.pair((s) => { m.ball(h, s * 9.6, -18, 28, 7, 6, 7.6, { rot: [0, s * 14, 0] }); m.ball(lava, s * 9.4, -22.6, 27, 2.9, 2, 2.9); m.ball(b, s * 18, -8, 20, 7, 9, 6);
      m.chain(mat('#d8c49c'), [[s * 21, 2, 42, 5], [s * 33, 0, 48, 4], [s * 38, -4, 60, 1.4]]); });
    m.prism(h, 0, -21, 15.6, [[-3, 0], [3, 0], [0, 7]], 6);
    for (let i = -2; i <= 2; i++) m.box(mat('#fff8e4'), i * 5, -20.4 + Math.abs(i) * 0.7, 8, 4.2, 3, 8, { b: 0.8 });
    m.ball(mat('#5c4048'), 0, 0, 0, 34, 20, 5);
  } },
  colonna: { ppu: 1.2, build(m) {
    const s = mat('#b89a86'), t = (x, y, z) => { const a = Math.sin(Math.atan2(y, x) * 9); return a < -0.4 ? -1 : hash2(Math.floor(z / 3), Math.floor(Math.atan2(y, x) * 5), 8) < 0.07 ? -2 : 0; };
    m.box(mat('#a08474'), 0, 0, 5, 34, 34, 10, { b: 1.6, tex: grain(3, 0.15) }); m.cyl(s, 0, 0, 13, 15, 6, { r2: 13 });
    for (const [z, x, h] of [[30, 0, 28], [57, 0.8, 26], [80, -0.6, 20]]) m.cyl(s, x, 0, z, 11.6, h - 0.8, { r2: 11, tex: t });
    m.hull(s, -0.4, 0, 90, [11, 11, 14], [[0.5, 0.1, 1, 8], [-0.6, 0, 1, 9], [0.1, -0.7, 1, 9.6], [1, 0, 0, 10], [-1, 0, 0, 10], [0, 1, 0, 10], [0, -1, 0, 10], [0, 0, -1, 2]], { tex: grain(2.4, 0.15) });
    rock(m, '#a88c7a', 24, -8, 6, 12, 11, 12, { seed: 4 }); rock(m, '#c0a48e', -23, -9, 4, 8, 7, 8, { seed: 6 });
  } },
  lampione: { ppu: 1.35, build(m) {
    const k = mat('#4a4c74', { shiny: 1 }), c = mat('#4af0ff', { glow: 4 }), p = mat('#ff4ac8', { glow: 4 });
    m.cyl(k, 0, 0, 5, 7, 10, { r2: 4.6 }); m.cyl(k, 0, 0, 50, 2.6, 90); m.cyl(p, 0, 0, 14, 3.4, 2); m.cyl(p, 0, 0, 74, 3.4, 2);
    m.chain(k, [[0, 0, 94, 2.4], [5, 0, 104, 2.2], [16, 0, 108, 2], [30, 0, 106, 1.8]]); m.box(k, 30, 0, 104, 24, 9, 4, { b: 1.2, rot: [0, 4, 0] }); m.box(c, 30, 0, 101.4, 20, 7, 2, { rot: [0, 4, 0] });
    m.box(k, -8, 0, 84, 12, 2, 18, { b: 0.6 }); m.box(mat('#2a1c50'), -8, -1, 84, 9, 2, 15, { tex: (x, y, z) => (Math.abs(z - Math.abs(x) * 0.9 + 2) < 2 || Math.abs(z - Math.abs(x) * 0.9 - 4) < 1.4 ? c : 0) });
  } },
  insegna: { ppu: 1.5, build(m) {
    const k = mat('#322c58', { shiny: 1 }), pk = mat('#ff4ac8', { glow: 4 }), cy = mat('#4af0ff', { glow: 4 }), ye = mat('#ffe04a', { glow: 4 });
    m.pair((s) => m.cyl(k, s * 18, 0, 20, 2.4, 40)); m.box(k, 0, 0, 60, 62, 8, 42, { b: 2 });
    const tur = ['###.#.#.##..##..###', '.#..#.#.#.#.#.#.#.#', '.#..#.#.##..##..#.#', '.#..#.#.#.#.#.#.#.#', '.#..###.#.#.##..###'];
    m.box(mat('#1c1636'), 0, -3, 60, 56, 4, 36, { b: 1, tex: (x, y, z) => {
      if (Math.abs(Math.abs(x) - 25.4) < 1 && Math.abs(z) < 16 || Math.abs(Math.abs(z) - 15) < 1 && Math.abs(x) < 26) return pk;
      if (tur[Math.floor((9.6 - z) / 2.3)]?.[Math.floor((x + 21.8) / 2.3)] === '#') return ye;
      const q = z + 8; return Math.abs(q) < 3.6 && ((x + Math.abs(q) + 60) % 11) < 4 && Math.abs(x) < 22 ? cy : 0;
    } });
    for (let i = -3; i <= 3; i++) m.ball(i % 2 ? pk : ye, i * 9, 0, 83, 1.9);
  } },
  palazzo: { ppu: 0.8, build(m) {
    const lit = ['#ffd86a', '#ffeaa0', '#6af0ff', '#ff7ad8'].map((c) => mat(c, { glow: 3 })), off = mat('#2c2858'), k = mat('#4a4488'), k2 = mat('#3c3a78');
    m.box(k2, 26, 14, 58, 44, 44, 116, { tex: windows(5, 9, 11, lit, off) }); m.box(k, -10, 0, 82, 58, 48, 164, { tex: windows(2, 9.6, 12, lit, off) });
    m.box(k, -10, 0, 168, 42, 36, 10, { b: 1 }); m.box(mat('#ff4ac8', { glow: 4 }), -10, -1, 164, 60, 49, 2.4); m.box(mat('#4af0ff', { glow: 4 }), 26, 13, 117, 46, 45, 2.4);
    m.cyl(dark(), -10, 0, 186, 1.8, 30); m.ball(mat('#ff4a4a', { glow: 4 }), -10, 0, 202, 3.2);
    m.box(mat('#241c48'), -32, -25, 96, 13, 5, 74, { b: 1, tex: (x, y, z) => (Math.abs(x) > 4.6 || Math.abs(z) > 35 ? mat('#4af0ff', { glow: 4 }) : [1, 0, 1, 1, 0, 1][Math.floor(z / 5 + 60) % 6] && Math.abs(x) < 3 ? mat('#ff7ad8', { glow: 4 }) : 0) });
    m.box(mat('#ffd86a', { glow: 3 }), 0, -24, 10, 20, 3, 18, { tex: (x) => (Math.abs(x) < 1 ? off : 0) }); m.box(mat('#ff4ac8', { glow: 4 }), 0, -28, 21, 26, 9, 3);
  } },
  cono: { ppu: 2.6, build(m) {
    const o = mat('#ff7420', { shiny: 1 });
    m.box(o, 0, 0, 1.4, 17, 17, 2.8, { b: 0.8, rot: [0, 0, 20] }); m.cyl(o, 0, 0, 12, 6.4, 19, { r2: 1.6, tex: (x, y, z) => ((z > -4.6 && z < -0.4) || (z > 3 && z < 6) ? mat('#ffffff', { glow: 2 }) : 0) }); m.ball(o, 0, 0, 21.4, 1.7);
  } },
  semaforo: { ppu: 1.7, build(m) {
    const k = mat('#3a3a5c', { shiny: 1 }), y = mat('#ffc52e', { shiny: 1 });
    m.cyl(k, 0, 0, 3, 5.4, 6, { r2: 3.4 }); m.cyl(k, 0, 0, 26, 1.9, 46); m.box(y, 0, 0, 64, 17, 11, 36, { b: 2 }); m.box(k, 0, -4, 64, 13, 5, 32, { b: 1.4 });
    [['#ff3a3a', 75], ['#ffc52e', 64], ['#3aff7a', 53]].forEach(([c, z]) => { m.cyl(mat(c, { glow: 3, shiny: 1 }), 0, -6.6, z, 4.2, 1.4, { axis: 'y' }); m.ball(y, 0, -7.4, z + 1.4, 5.2, 4.6, 4.4, { cut: [[0, 0, -1, -1.6]] }); });
  } },
  satellite: { ppu: 1.5, build(m) {
    const g = mat('#ffc84a', { shiny: 2 }), w = mat('#e8ecf6', { shiny: 1 }), b = mat('#3a64d8', { shiny: 1 });
    const cell = (x, y, z) => (Math.abs((x + 40) % 5) < 0.8 || Math.abs((z + 40) % 6) < 0.8 ? mat('#b8c8ff') : hash2(Math.floor((x + 40) / 5), Math.floor((z + 40) / 6)) > 0.75 ? 1 : 0);
    m.pair((s) => { m.cyl(steel(), s * 14, 0, 40, 1.2, 14, { axis: 'x' }); m.box(b, s * 32, 0, 40, 26, 1.8, 20, { rot: [-14, 0, 0], tex: cell }); });
    m.box(g, 0, 0, 40, 18, 16, 24, { b: 2, tex: (x, y, z) => (Math.abs((x + z + 60) % 6) < 0.7 ? -1 : 0) }); m.cyl(w, 0, 0, 55, 6, 6, { r2: 4 });
    m.cyl(w, 0, -13, 40, 9, 5, { axis: 'y', r2: 3 }); m.cyl(mat('#aab6d0'), 0, -15.6, 40, 7.6, 0.8, { axis: 'y' }); m.cyl(steel(), 0, -18, 40, 0.7, 8, { axis: 'y' }); m.ball(mat('#ff4a4a', { glow: 4 }), 0, -22, 40, 1.8);
    m.cyl(steel(), 0, 0, 62, 0.8, 12); m.ball(mat('#4af0ff', { glow: 4 }), 0, 0, 68, 2);
  } },
  // Portale: la pista ci passa in mezzo, quindi l'anello resta aperto in basso e poggia su due basi ai lati.
  anello: { ppu: 1.25, build(m) {
    const cols = ['#ff5a7a', '#ff9a3c', '#ffe04a', '#5ae07a', '#4ac8ff', '#a86aff'].map((c) => mat(c, { glow: 2, shiny: 1 })), n = 18, R = 52, cz = 14, a0 = -0.2, da = (Math.PI - 2 * a0) / n;
    for (let i = 0; i < n; i++) { const a = a0 + i * da, b = a + da; m.chain(cols[i % 6], [[Math.cos(a) * R, 0, cz + Math.sin(a) * R, 5.4], [Math.cos(b) * R, 0, cz + Math.sin(b) * R, 5.4]]); }
    for (let i = 0; i < 7; i++) { const a = 0.24 + i * 0.444; m.ball(mat('#ffffff', { glow: 4 }), Math.cos(a) * R, -5.4, cz + Math.sin(a) * R, 1.7); }
    m.pair((s) => { m.box(mat('#5a4ab0', { shiny: 1 }), s * R, 0, 5, 18, 16, 11, { b: 2, tx: 0.76 }); m.box(mat('#4af0ff', { glow: 4 }), s * R, -7.6, 5, 9, 1.4, 1.8); });
  } },
  gomme: { ppu: 2, build(m) {
    const tyre = (x, y, z, c) => { m.cyl(mat(c), x, y, z, 9.4, 6.4, { tex: (a, b, d, f) => (f === 0 ? (Math.hypot(a, b) < 4.4 ? mat('#15131f') : Math.hypot(a, b) > 7.8 ? -1 : 0) : Math.sin(Math.atan2(b, a) * 14) > 0.3 && Math.abs(d) < 2 ? -1 : 0) }); };
    for (const [x, y] of [[-15, 4], [4, 5]]) for (let i = 0; i < 3; i++) tyre(x + (i % 2), y, 3.4 + i * 6.7, i % 2 ? '#e8e4dc' : '#d8323c');
    for (let i = 0; i < 2; i++) tyre(17, -3, 3.4 + i * 6.7, i % 2 ? '#454354' : '#e8e4dc'); tyre(-5, -9, 3.4, '#454354');
  } },
  freccia: { ppu: 1.8, build(m) {
    const k = mat('#2b2a3c'), y = mat('#ffd02e', { glow: 2 });
    m.pair((s) => m.cyl(steel(), s * 17, 2, 14, 1.6, 28)); m.box(mat('#f4f0e6'), 0, 0.6, 29, 60, 2.4, 26, { b: 0.8 });
    // Tre galloni che indicano a destra: chi disegna li specchia per le curve a sinistra.
    m.box(k, 0, -0.6, 29, 56, 2.4, 22, { b: 0.4, tex: (x, y1, z) => { const u = x + Math.abs(z) * 0.95 + 27; return u > 11 && u < 56 && ((u - 11) % 17) < 9.4 && Math.abs(z) < 9 ? y : 0; } });
  } },
  arco: { ppu: 0.85, build(m) {
    const r = mat('#e2323c', { shiny: 1 }), w = mat('#fbf7ee'), k = mat('#262433'), st = steel();
    m.pair((s) => {
      m.box(mat('#4a4c62', { shiny: 1 }), s * 116, 0, 5, 24, 22, 10, { b: 2 }); m.box(r, s * 116, 0, 52, 14, 14, 86, { b: 1.4, tex: (x, y, z) => (Math.floor((z + 60) / 11) % 2 ? w : 0) });
      m.ball(mat('#ffd23a', { shiny: 1 }), s * 116, 0, 128, 6); m.cyl(st, s * 116, 0, 122, 2, 10);
    });
    m.box(r, 0, 0, 104, 250, 16, 34, { b: 2 });
    const big = ['#####.#...#.####..####...###.', '..#...#...#.#...#.#...#.#...#', '..#...#...#.####..####..#...#', '..#...#...#.#..#..#...#.#...#', '..#....###..#...#.####...###.'];
    m.box(k, 0, -2, 104, 242, 14, 26, { tex: (x, y, z, f) => {
      if (f < 2) return 0;
      if (Math.abs(x) > 62) return (Math.floor((x + 300) / 6.5) + Math.floor((z + 65) / 6.5)) % 2 ? w : 0;
      return big[Math.floor((9 - z) / 3.6)]?.[Math.floor((x + 52.2) / 3.6)] === '#' ? mat('#ffd23a', { glow: 3 }) : 0;
    } });
    for (let i = -4; i <= 4; i++) { m.cyl(st, i * 27, 0, 124, 0.9, 8); m.prism(mat(['#ffd23a', '#4a9bff', '#63cf4a'][(i + 6) % 3]), i * 27, 0, 128, [[0, -3], [13, 1], [0, 5]], 1.4); }
  } },
};
