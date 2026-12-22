// Scenario naturale: piante, rocce, ghiacci, corpi celesti. Misure in unità di mondo, origine al suolo.
import { mat } from './solid.js';
import { hash2, shade, hex } from './pix.js';
import { star } from './objects.js';

const TAU = Math.PI * 2;
export const snow = () => mat('#f4f8ff', { contrast: 0.75 });
/** Grana a celle: sposta di un gradino gruppi di pixel, per corteccia, foglie e roccia. */
export const grain = (c, amt = 0.22, sx = 1, sz = 1, seed = 1) => (x, y, z) => {
  const h = hash2(Math.floor((x + y * 0.6) / (c * sx)), Math.floor(z / (c * sz)), seed);
  return h < amt ? -1 : h > 1 - amt * 0.7 ? 1 : 0;
};
/** Chioma: palla scura coperta di ciuffi, più chiari in alto a sinistra. */
export function canopy(m, col, x, y, z, rx, ry, rz, { n = 34, leaf = 0.34, seed = 3, tex = grain(2.2, 0.2) } = {}) {
  const c = mat(col), dk = mat(shade(hex(col), -0.1));
  m.ball(dk, x, y, z, rx * 0.86, ry * 0.86, rz * 0.86);
  for (let i = 0; i < n; i++) {
    const v = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + seed, q = Math.sqrt(1 - v * v), k = 0.8 + hash2(i, seed) * 0.28;
    const r = Math.min(rx, rz) * leaf * k;
    m.ball(v < -0.35 ? dk : c, x + Math.cos(a) * q * rx * 0.76, y + Math.sin(a) * q * ry * 0.76, z + v * rz * 0.78, r * 1.12, r, r, { tex, lum: v < -0.6 ? -1 : 0 });
  }
}
/** Roccia a facce: sfera tagliata da piani sparsi. */
export function rock(m, col, x, y, z, rx, ry, rz, { n = 15, seed = 1, tex, shiny = 0, cap } = {}) {
  const cut = [[0, 0, -1, z]];
  for (let i = 0; i < n; i++) {
    const v = 1 - 1.7 * (i + 0.5) / n, a = i * 2.39996 + seed * 1.7, q = Math.sqrt(Math.max(0, 1 - v * v));
    const N = [Math.cos(a) * q / rx, Math.sin(a) * q / ry, v / rz];
    cut.push([...N, 0.74 + hash2(i, seed) * 0.16]);
  }
  m.ball(mat(col, { shiny }), x, y, z, rx, ry, rz, { cut, tex: (px, py, pz, f) => (cap && f >= 0 && pz > rz * cap.at + Math.sin(px * 0.5 + seed) * 1.4 ? cap.m : tex ? tex(px, py, pz, f) : 0) });
}
/** Cristallo: prisma esagonale con la punta. */
export function crystal(m, col, x, y, z, r, h, { rot = [0, 0, 0], glow = -9, spin = 0 } = {}) {
  const cut = [[0, 0, -1, 0]];
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + spin;
    cut.push([Math.cos(a), Math.sin(a), 0, r], [Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0.5, h * 0.5 + (i % 2) * r * 0.16]);
  }
  m.hull(mat(col, { shiny: 2, glow }), x, y, z, [r * 1.2, r * 1.2, h], cut, { rot, tex: (px, py, pz, f) => (f % 2 && pz > h * 0.1 && Math.abs(((px - py) / r + 9) % 1.2) < 0.16 ? 1 : 0) });
}
const bark = (col) => ({ m: mat(col), o: { tex: (x, y, z) => (Math.sin(Math.atan2(y, x) * 5 + Math.sin(z * 0.3) * 1.4) > 0.6 ? -1 : 0) } });

function treeTrunk(m, col, pts) { const b = bark(col); m.chain(b.m, pts, b.o); }

export const NATURE = {
  albero: { ppu: 1.35, build(m) {
    treeTrunk(m, '#8a5a34', [[0, 0, 0, 8], [0.4, 0, 12, 5.6], [-0.6, 0, 40, 5]]);
    m.pair((s) => m.chain(mat('#8a5a34'), [[s * 1, 0, 28, 3], [s * 14, 0, 46, 2.2]]));
    for (const a of [0.3, 2.2, 3.6, 5.2]) m.chain(mat('#7c4f2d'), [[Math.cos(a) * 5, Math.sin(a) * 5, 3, 3], [Math.cos(a) * 12, Math.sin(a) * 9, 0, 1.4]]);
    canopy(m, '#3fa63c', -17, 2, 56, 20, 18, 17, { seed: 1, n: 24 });
    canopy(m, '#3fa63c', 18, 2, 58, 20, 18, 17, { seed: 5, n: 24 });
    canopy(m, '#4cb544', 0, 0, 78, 27, 23, 25, { seed: 2, n: 38, leaf: 0.3 });
    for (const [x, z] of [[-22, 60], [-6, 66], [12, 84], [24, 58], [-10, 92], [4, 58]]) { m.ball(mat('#e8433a', { shiny: 1 }), x, -26 + Math.abs(x) * 0.35, z, 2.6); }
  } },
  cespuglio: { ppu: 2, build(m) {
    canopy(m, '#3d9e40', -11, 1, 10, 12, 10, 11, { seed: 4, n: 20, leaf: 0.36 });
    canopy(m, '#3d9e40', 12, 1, 9, 11, 10, 10, { seed: 7, n: 20, leaf: 0.36 });
    canopy(m, '#52b848', 0, -2, 14, 13, 11, 13, { seed: 2, n: 24, leaf: 0.34 });
    for (const [x, z, c] of [[-13, 14, '#ff8fb8'], [2, 22, '#fff0f4'], [11, 13, '#ff8fb8'], [-3, 9, '#fff0f4'], [17, 8, '#ff8fb8']]) { for (let i = 0; i < 5; i++) { const a = i * TAU / 5; m.ball(mat(c), x + Math.cos(a) * 1.5, -14, z + Math.sin(a) * 1.5, 1.1); } m.ball(mat('#ffd23a'), x, -15, z, 0.9); }
  } },
  fiore: { ppu: 2.6, build(m) {
    const g = mat('#3f9e3a');
    for (const [x, y, h, c, r] of [[-6, 0, 13, '#ff5d6c', 3.6], [5.4, 1, 17, '#ffc93a', 4], [0, -4, 9, '#ffffff', 3.2], [11, -2, 8, '#c86aff', 2.8]]) {
      m.chain(g, [[x * 0.7, y, 0, 0.7], [x, y, h, 0.6]]);
      m.ball(g, x * 0.8 - 2, y, h * 0.35, 2.6, 1, 0.9, { rot: [0, 28, 0] }); m.ball(g, x * 0.8 + 2.4, y, h * 0.45, 2.6, 1, 0.9, { rot: [0, -28, 0] });
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; m.ball(mat(c), x + Math.cos(a) * r * 0.62, y - 0.6, h + Math.sin(a) * r * 0.62, r * 0.42, r * 0.3, r * 0.42); }
      m.ball(mat(c === '#ffc93a' ? '#a4552a' : '#ffd23a'), x, y - 1.6, h, r * 0.4);
    }
  } },
  palma: { ppu: 1.15, build(m) {
    const t = mat('#b98550'), g = '#3fae4a';
    const pts = []; for (let i = 0; i <= 11; i++) { const k = i / 11; pts.push([-12 + 24 * k * k + 4 * k, 0, k * 92, 6 - 2.6 * k]); }
    pts.forEach(([x, y, z, r], i) => { m.cyl(i % 2 ? t : mat('#a5713f'), x, y, z + 4, r, 9, { r2: r * 1.18, rot: [0, 6 + i * 1.6, 0] }); });
    const [cx, cz] = [16, 100];
    // Fronde: lamine ad arco con le foglioline intagliate sul bordo.
    [[90, 34, 16], [48, 40, 15], [132, 40, 15], [10, 47, 12], [172, 46, 13], [-22, 47, 9], [-158, 46, 9], [-60, 42, 7], [-122, 42, 7], [-90, 36, 2]].forEach(([deg, L, up], i) => {
      const a = deg * Math.PI / 180, n = 8, at = (u) => [L * u, up * Math.sin(u * 2.3) - 34 * u ** 2.6];
      const c = mat(['#3fae4a', '#4dbb50', '#349e4a'][i % 3]), rib = mat('#a4dc6a');
      for (let k = 0; k < n; k++) {
        const [r0, z0] = at(k / n), [r1, z1] = at((k + 1) / n), r = (r0 + r1) / 2, len = Math.hypot(r1 - r0, z1 - z0);
        const w = 8.6 * Math.sin(Math.min(1, (k + 1) / n * 0.86 + 0.12) * Math.PI) ** 0.7 + 0.6;
        const notch = (x, y) => { const q = Math.abs(y) / w; return q > 0.3 && Math.sin((x + r + q * w * 0.8) * 1.55) < q * 1.5 - 1.1 ? null : Math.abs(y) < 0.7 ? rib : q > 0.62 ? -1 : 0; };
        m.ball(c, cx + Math.cos(a) * r, Math.sin(a) * r, cz + (z0 + z1) / 2, len * 0.8, w, 1.3, { rot: [0, -Math.atan2(z1 - z0, r1 - r0) * 360 / TAU, deg], tex: notch });
      }
    });
    for (const [x, y, z] of [[11, -5, 95], [18, -6, 93], [22, -2, 96]]) m.ball(mat('#7a4a28', { shiny: 1 }), x, y, z, 4.2);
  } },
  roccia: { ppu: 1.9, build(m) {
    const t = grain(1.8, 0.06, 1.6);
    rock(m, '#a89c90', -4, 2, 13, 24, 18, 25, { seed: 3, tex: t, n: 18 }); rock(m, '#b4a89a', 19, -4, 6, 14, 12, 14, { seed: 6, tex: t }); rock(m, '#9c9086', -23, -6, 4, 11, 10, 11, { seed: 9, tex: t });
    for (const [x, z] of [[-8, 6], [-14, 11], [22, 5]]) star(m, '#ff7a5a', x, -21, z, 4.6, 2.1, 1.4);
  } },
  conchiglia: { ppu: 2.4, build(m) {
    const a = mat('#ff9fb0', { shiny: 1 }), b = mat('#ffe3dc', { shiny: 1 });
    for (let i = 0; i < 9; i++) { const k = (i - 4) / 4, t = k * 58; m.ball(i % 2 ? a : b, Math.sin(t * TAU / 360) * 8.4, 0, 4 + Math.cos(t * TAU / 360) * 8.6, 2.5, 3.4, 9.4 - Math.abs(k) * 1.6, { rot: [-14, t, 0] }); }
    m.box(b, 0, -1, 2.6, 9, 4, 3.4, { b: 1 });
    m.ball(mat('#ecd6a4'), 0, 0, 0, 16, 9, 1.8);
  } },
  alberomorto: { ppu: 1.25, build(m) {
    const col = '#6d5a70', c = mat(col), o = bark(col).o;
    m.chain(c, [[0, 0, 0, 10], [2, 0, 14, 7], [-2, 0, 38, 6], [3, 0, 60, 4.6]], o);
    const br = [[[-2, 0, 36, 4], [-16, 0, 52, 3], [-22, 0, 72, 2], [-34, 0, 84, 0.8]], [[-16, 0, 52, 2.4], [-34, 0, 58, 1.6], [-44, 0, 70, 0.7]], [[3, 0, 58, 4], [14, 0, 76, 2.8], [12, 0, 96, 1.7], [20, 0, 112, 0.7]], [[14, 0, 76, 2.4], [32, 0, 86, 1.5], [36, 0, 102, 0.7]],
      [[3, 0, 58, 3.4], [-6, 0, 82, 2.2], [-10, 0, 104, 0.8]], [[1, 0, 44, 3.4], [20, -3, 54, 2.2], [38, -3, 58, 1.5], [46, -3, 70, 0.6]], [[-22, 0, 72, 1.6], [-20, 0, 90, 0.7]], [[32, 0, 86, 1.2], [46, 0, 90, 0.6]]];
    for (const b of br) m.chain(c, b, o);
    for (const [a, l] of [[-2.8, 19], [-0.3, 21], [-1.7, 15], [2.6, 16]]) m.chain(c, [[Math.cos(a) * 6, Math.sin(a) * 5, 5, 4], [Math.cos(a) * l, Math.sin(a) * l * 0.7, 0, 1.5]]);
    // Faccia nel tronco: due occhi e una bocca che brillano appena.
    const hole = mat('#241a2e'), gl = mat('#ffb12e', { glow: 3 });
    m.pair((s) => { m.ball(hole, s * 3.2, -6.4, 32, 2.4, 1.4, 3, { rot: [0, s * 20, 0] }); m.ball(gl, s * 3.1, -7.6, 31.6, 1.1, 0.7, 1.2); });
    m.ball(hole, 0, -7, 22, 3.6, 1.8, 4.4);
    m.ball(mat('#3f3a52'), 40, -3, 63, 3.4, 3, 4.6); m.ball(mat('#3f3a52'), 40, -4, 68.4, 3); m.pair((s) => m.ball(gl, 40 + s * 1.3, -6.8, 68.8, 1)); // gufo
  } },
  zucca: { ppu: 2.4, build(m) {
    const c = mat('#ee7f1e', { shiny: 1 }), gl = mat('#ffe04a', { glow: 4 });
    for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + 0.17; m.ball(c, Math.cos(a) * 6.4, Math.sin(a) * 6.4, 9.6, 7, 7, 9.6); }
    m.chain(mat('#4f8a34'), [[0, 0, 17, 2.2], [1, 0, 20, 1.7], [4, 0, 23, 1.3]]);
    // Viso intagliato, appena davanti alla buccia.
    m.pair((s) => m.prism(gl, s * 5, -13.2, 12.4, [[-2.6, -2], [2.6, -2], [0, 2.6]], 2, { rot: [-8, 0, -s * 20] }));
    m.prism(gl, 0, -13.8, 9, [[-1.2, -1], [1.2, -1], [0, 1.2]], 1.6);
    for (const [x, w] of [[-5.6, 2.6], [-2, 2.8], [2, 2.8], [5.6, 2.6]]) m.prism(gl, x, -13.6 + Math.abs(x) * 0.18, 5.4 + Math.abs(x) * 0.2, [[-w, 1.4], [w, 1.4], [0, -1.8]], 1.8);
  } },
  fungo: { ppu: 1.9, build(m) {
    const dots = (seed, r) => (x, y, z) => { const a = Math.atan2(y, x) / TAU * 9, b = Math.acos(Math.min(1, Math.max(-1, z / r))) * 3.1; const i = Math.floor(b), k = a + (i % 2) * 0.5, u = k - Math.floor(k) - 0.5, v = b - i - 0.5; return u * u * 3 + v * v < 0.09 + hash2(Math.floor(k), i, seed) * 0.05 ? mat('#f8f0ff') : 0; };
    const shroom = (x, y, h, r, c, s) => { m.chain(mat('#efe2d0'), [[x, y, 0, r * 0.4], [x + s, y, h * 0.5, r * 0.3], [x, y, h, r * 0.32]]); m.cyl(mat('#d8b8c8'), x, y, h + 0.6, r * 0.9, 2, { r2: r * 0.96 }); m.ball(mat(c, { shiny: 1 }), x, y, h + 1, r, r, r * 0.86, { cut: [[0, 0, -1, 0]], tex: dots(s, r * 0.86) }); };
    shroom(0, 2, 26, 19, '#a24ad8', 1); shroom(-19, -6, 11, 10, '#3fb8c8', 2); shroom(17, -8, 8, 8, '#d84a8c', 3);
  } },
  pino: { ppu: 1.2, build(m) {
    treeTrunk(m, '#76502f', [[0, 0, 0, 6.6], [0, 0, 20, 5]]);
    const g = mat('#2f7f5c'), tiers = [[18, 34, 30], [38, 29, 28], [57, 24, 26], [75, 18, 25], [92, 12, 24]];
    for (const [z, r, h] of tiers) {
      // Ogni palco: cono con l'orlo frastagliato e la neve sopra.
      m.cone(g, 0, 0, z + h / 2, r, h, { tex: (x, y, lz) => { const a = Math.atan2(y, x) * 11, k = (lz + h / 2) / h; if (k < 0.16 && Math.sin(a) < -0.1 + k * 4 - 0.4) return null; return k > 0.42 + Math.sin(a * 0.72 + z) * 0.13 ? snow() : Math.sin(a) > 0.5 ? -1 : 0; } });
      m.cyl(mat('#1f5548'), 0, 0, z + 1.6, r * 0.8, 3);
    }
    m.ball(snow(), 0, 0, 0, 17, 13, 3);
  } },
  pupazzo: { ppu: 2, build(m) {
    const s = snow(), k = mat('#2b2838'), red = mat('#e2323c');
    m.ball(s, 0, 0, 11, 14, 13, 12.4); m.ball(s, 0, 0, 28, 10.4, 10, 9.6); m.ball(s, 0, 0, 41, 8.4, 8, 7.8);
    m.cyl(red, 0, 0, 34.6, 8.4, 3.6); m.box(red, 5, -8.4, 28.6, 3.6, 2, 11, { rot: [0, 8, 0], b: 0.5, tex: (x, y, z) => (z < -3.8 ? mat('#ffffff') : 0) });
    m.cone(mat('#ff8a2a'), 0, -11, 40.4, 1.8, 8, { axis: 'y', rot: [0, 0, 180] });
    m.pair((q) => { m.ball(k, q * 3, -7.4, 43.2, 1.2, 0.8, 1.4); m.chain(mat('#6b4a2e'), [[q * 9, 0, 29, 1.1], [q * 21, 0, 37, 0.9], [q * 25, 0, 42, 0.6]]); m.chain(mat('#6b4a2e'), [[q * 20, 0, 36.4, 0.8], [q * 26, 0, 36.6, 0.5]]); });
    for (const z of [31.6, 26.4, 21]) m.ball(k, 0, -9.6 - (31.6 - z) * 0.2, z, 1.1);
    m.cyl(k, 0, 0, 47.4, 10, 1.6); m.cyl(k, 0, 0, 53, 6.4, 10.4, { r2: 7 }); m.cyl(red, 0, 0, 49.4, 6.7, 2.6);
    m.ball(s, 0, 0, 0, 19, 15, 2.6);
  } },
  cristallo: { ppu: 1.9, build(m) {
    crystal(m, '#7fd4f4', 0, 2, 0, 8.6, 54); crystal(m, '#9be4fb', -10, -2, 0, 6.4, 36, { rot: [0, -20, 0], spin: 0.4 }); crystal(m, '#6cc0ec', 11, -1, 0, 6.6, 40, { rot: [0, 18, 0], spin: 0.8 });
    crystal(m, '#b4eeff', 3, -9, 0, 4.6, 22, { rot: [8, 10, 0], spin: 0.2 }); crystal(m, '#8edcf8', -17, -5, 0, 4, 19, { rot: [0, -34, 0] }); m.ball(snow(), 0, -2, 0, 24, 14, 4.4);
  } },
  iceberg: { ppu: 1.35, build(m) {
    const cap = { at: 0.34, m: snow() };
    rock(m, '#86cbee', 0, 4, 18, 36, 22, 60, { seed: 2, n: 20, shiny: 1, cap }); rock(m, '#9ad8f4', -29, -2, 8, 22, 17, 32, { seed: 5, n: 16, shiny: 1, cap }); rock(m, '#78bfe6', 30, -4, 6, 20, 16, 26, { seed: 8, n: 16, shiny: 1, cap });
    m.ball(snow(), 0, 0, 0, 54, 24, 4);
  } },
  rocciascura: { ppu: 1.5, build(m) {
    const lava = mat('#ff6a1e', { glow: 3 }), t = (x, y, z, f) => (f >= 0 && Math.abs(Math.sin(x * 0.34 + Math.sin(z * 0.3) * 1.5) * 7 + z * 0.35 - 1.4) < 0.7 && z < 12 ? lava : grain(2.2, 0.06, 1.6)(x, y, z));
    rock(m, '#6a5058', 0, 2, 16, 26, 20, 48, { seed: 4, n: 20, tex: t }); rock(m, '#5c464e', -22, -4, 8, 15, 13, 25, { seed: 7, tex: t }); rock(m, '#745860', 22, -5, 6, 16, 13, 20, { seed: 1, tex: t });
  } },
  geyser: { ppu: 1.3, build(m) {
    const st = '#e4e6f0';
    m.cyl(mat('#7a5a50'), 0, 0, 7, 24, 15, { r2: 12, tex: grain(2.6, 0.2) }); m.cyl(mat('#ff8a2a', { glow: 3 }), 0, 0, 14.6, 9, 1);
    m.chain(mat('#bfe4f2', { glow: 1 }), [[0, 0, 12, 6], [0, 0, 60, 4.6]]);
    for (const [x, z, r] of [[-4, 24, 8], [5, 34, 9], [-6, 46, 10.6], [7, 56, 12], [-9, 68, 13.6], [9, 76, 14], [-1, 88, 14], [-17, 82, 9], [19, 88, 8]]) m.ball(mat(st, { contrast: 0.7, glow: 1 }), x, 0, z, r, r, r * 0.9);
    for (const [x, z] of [[-20, 50], [22, 58], [-26, 66], [28, 72], [-14, 100], [12, 102]]) m.ball(mat('#cdeefa', { glow: 2 }), x, -4, z, 1.8, 1.8, 2.4);
  } },
  cactus: { ppu: 1.8, build(m) {
    const g = mat('#4f9a4a'), rib = { tex: (x, y, z) => { const a = Math.sin(Math.atan2(y, x) * 8); return a < -0.45 ? -1 : a > 0.92 && Math.abs((z + 40) % 4) < 1 ? mat('#f4eec0') : 0; } };
    const col = (x, z0, z1, r) => { m.cyl(g, x, 0, (z0 + z1) / 2, r, z1 - z0, rib); m.ball(g, x, 0, z1, r, r, r * 0.95, rib); };
    col(0, 0, 50, 7.4);
    m.chain(g, [[-6, 0, 22, 4.4], [-15, 0, 23, 4.6]]); col(-16, 23, 38, 4.7); m.chain(g, [[6, 0, 30, 4.2], [14, 0, 31, 4.4]]); col(15, 31, 47, 4.5);
    for (const [x, z] of [[0, 58], [-16, 43.4], [15, 52]]) { m.ball(mat('#ff6a9c'), x, -1, z, 2.6, 2.6, 2); m.ball(mat('#ffd23a'), x, -2.4, z + 0.6, 1); }
    m.ball(mat('#a8683c'), 0, 0, 0, 16, 11, 3);
  } },
  stellina: { ppu: 2.4, build(m) { star(m, '#ffe04a', 0, 0, 14, 11.5, 5.3, 3.6, { glow: 2 }); m.pair((s) => m.ball(mat('#ffffff', { glow: 4 }), s * 14, 0, 14 + s * 9, 1.1)); } },
  pianeta: { ppu: 1.3, build(m) {
    const cols = ['#e88a5a', '#f2b27a', '#d8704a', '#f7cf98', '#c85c44'].map((c) => mat(c));
    m.ball(cols[0], 0, 0, 62, 34, 34, 34, { rot: [0, -20, 0], tex: (x, y, z) => cols[Math.abs(Math.floor(z / 6.4 + Math.sin(x * 0.11) * 0.5 + 20)) % 5] });
    // Anelli: dischi sottili col buco, inclinati come la rotazione.
    for (const [r0, r1, c] of [[43, 49, '#c9b8f0'], [51, 60, '#8f7ae0']]) m.cyl(mat(c, { glow: 1 }), 0, 0, 62, r1, 1.6, { rot: [0, -20, 0], tex: (x, y) => { const q = Math.hypot(x, y); return q < r0 ? null : Math.floor(q) % 4 === 0 ? -1 : 0; } });
    for (let i = 0; i < 40; i++) { const a = i * TAU / 40, t = -20 * TAU / 360; for (const [r, c] of [[46, '#c9b8f0'], [55.5, '#8f7ae0']]) { const x = Math.cos(a) * r, y = Math.sin(a) * r; if (y > 4) continue; m.box(mat(c, { glow: 1 }), x * Math.cos(t), y, 62 - x * Math.sin(t), 8, 6, 1.5, { rot: [0, -20, a * 360 / TAU + 90] }); } }
    m.ball(mat('#9adcf0', { shiny: 1 }), 44, -20, 96, 7, 7, 7);
  } },
  cristalloneon: { ppu: 1.8, build(m) {
    crystal(m, '#ff5ad0', 0, 2, 0, 8.4, 60, { glow: 1 }); crystal(m, '#4ae0ff', -11, -2, 0, 6.6, 42, { rot: [0, -18, 0], spin: 0.4, glow: 1 }); crystal(m, '#a86aff', 12, -1, 0, 6.8, 46, { rot: [0, 17, 0], spin: 0.8, glow: 1 });
    crystal(m, '#7affc8', 3, -9, 0, 4.4, 25, { rot: [6, 8, 0], glow: 1 }); crystal(m, '#ffd84a', -18, -5, 0, 3.8, 21, { rot: [0, -32, 0], glow: 1 }); rock(m, '#4a3a7a', 0, 0, 0, 25, 14, 7, { seed: 3 });
  } },
};
