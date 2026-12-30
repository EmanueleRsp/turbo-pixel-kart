// Ostacoli mobili animati. Ogni tipo ha n fotogrammi di animazione e, dove il verso conta, più angoli.
import { mat, Model, bake, render, pose, FRONT_LIGHT } from './solid.js';
import { hash2 } from './pix.js';
import { cropAll } from './karts.js';
import { rock, grain } from './scenery-nature.js';

const TAU = Math.PI * 2;
const black = () => mat('#2a2734', { shiny: 1 }), white = () => mat('#fbf7ee'), steel = () => mat('#a4aebf', { shiny: 2 });

const H = {
  // Guarda in avanti (y); di profilo si riconosce subito.
  mucca: { n: 8, fps: 8, angles: 16, rest: 6, ppu: 2, build(m, f) {
    const w = white(), k = mat('#4a3a3e'), pk = mat('#f2a0a4'), sw = Math.sin(f * TAU);
    const patch = (x, y, z) => ((y - 7) ** 2 / 50 + (z - 2) ** 2 / 34 < 1 || (y + 11) ** 2 / 34 + (z + 1) ** 2 / 40 < 1 || (y + 1) ** 2 / 12 + (z - 7) ** 2 / 16 < 1 ? k : 0);
    m.ball(w, 0, 0, 23, 10.6, 19, 11, { tex: patch }); m.ball(pk, 0, -8, 13.4, 4.6, 5, 4.4);
    for (const [x, y, p] of [[-6, 11, 1], [6, 11, -1], [-6, -12, -1], [6, -12, 1]]) { m.chain(w, [[x, y, 16, 3.6], [x, y + sw * p * 3, 9, 2.7], [x, y + sw * p * 6, 3 + Math.max(0, sw * p) * 1.5, 2.6]]); m.cyl(k, x, y + sw * p * 6, 1.6 + Math.max(0, sw * p) * 1.5, 3, 3.2); }
    const hz = 33 + Math.sin(f * TAU * 2) * 0.8;
    m.chain(w, [[0, 14, 27, 7], [0, 21, hz - 1, 6]]); m.ball(w, 0, 24, hz, 6.8, 7.4, 6.8, { tex: (x) => (x > 1.8 ? k : 0) }); m.ball(pk, 0, 30.6, hz - 3.4, 5, 3.6, 3.8);
    m.pair((s) => { m.ball(mat('#8a4a50'), s * 1.9, 33.8, hz - 3, 0.9, 0.7, 1); m.ball(white(), s * 4, 28.6, hz + 2, 1.9, 1.7, 2.4); m.ball(black(), s * 4.2, 30, hz + 2, 1.1, 0.8, 1.6);
      m.ball(s > 0 ? k : w, s * 9, 22, hz + 1.6, 4, 1.4, 2.2, { rot: [0, s * 18, 0] }); m.chain(mat('#f0dca8'), [[s * 3.6, 22, hz + 6, 1.5], [s * 6, 22, hz + 10, 0.8]]); });
    m.cyl(mat('#d8413c'), 0, 17.4, 27.4, 7.6, 2.4, { axis: 'y', rot: [32, 0, 0] }); m.ball(mat('#ffd23a', { shiny: 1 }), 0, 21.4, 20.4, 2.6, 2.4, 2.8);
    m.chain(w, [[0, -18, 27, 1.2], [sw * 3, -22, 20, 1], [sw * 5, -22.6, 13, 0.9]]); m.ball(k, sw * 5, -22.6, 11, 1.9, 1.9, 2.8);
  } },
  granchio: { n: 6, fps: 10, angles: 8, rest: 8, ppu: 2.2, build(m, f) {
    const r = mat('#ee5236', { shiny: 1 }), l = mat('#ffc49a'), sw = Math.sin(f * TAU);
    m.ball(r, 0, 0, 10.6, 13.4, 9.4, 7.6, { tex: (x, y, z) => ((x - 5) ** 2 + (z - 4) ** 2 < 3 || (x + 5) ** 2 + (z - 4) ** 2 < 3 || x * x + (z - 5.4) ** 2 < 2.4 ? 1 : 0) }); m.ball(l, 0, 1.6, 8.6, 11.4, 8.8, 5.6);
    m.pair((s) => {
      for (const [i, y] of [[0, 5], [1, 0], [2, -5]]) { const u = Math.sin(f * TAU + i * 2 + (s > 0 ? 0 : Math.PI)) * 2.4; m.chain(r, [[s * 10, y, 9, 1.8], [s * 17, y * 1.4, 10 + u, 1.5], [s * 20, y * 1.5, Math.max(1, u), 1]]); }
      // Chele alzate: due valve ciascuna.
      const cx = s * 17, cz = 25 + sw * s * 2; m.chain(r, [[s * 11, 6, 11, 2.2], [s * 17.6, 8, 14, 2], [cx, 8, cz - 5, 2.2]]);
      m.ball(r, cx - 2.4, 8, cz, 3, 3.4, 6, { rot: [0, -14, 0] }); m.ball(r, cx + 3, 8, cz - 1, 2.6, 3.2, 5, { rot: [0, 20, 0] }); m.ball(r, cx, 8, cz - 4.4, 4.6, 3.6, 3.4);
      m.chain(r, [[s * 3.6, 5, 15, 1.2], [s * 4.2, 5.6, 21, 1.1]]); m.ball(white(), s * 4.2, 6, 22.6, 2.8); m.ball(black(), s * 4, 8.3, 22.6, 1.5, 0.9, 1.8);
    });
    m.box(mat('#7c1f28'), 0, 10.2, 8.4, 7, 1, 1.3, { b: 0.3 });
  } },
  pressa: { n: 1, fps: 0, angles: 1, rest: 0, ppu: 1.6, build(m) {
    const y = mat('#ffc52e', { shiny: 1 }), k = mat('#2f2d3b'), g = mat('#7b8398', { shiny: 1 });
    m.box(g, 0, 0, 28, 70, 46, 36, { b: 3, tex: (x, yy, z, f) => (f >= 2 && f < 6 && (Math.abs(Math.abs(x) - 29) < 1.4 || Math.abs(Math.abs(x) - 14.5) < 1.4) && Math.abs(Math.abs(z) - 12) < 1.4 ? -2 : 0) });
    m.box(y, 0, 0, 6, 78, 54, 12, { b: 1.6, tex: (x, yy, z, f) => (f === 0 ? 0 : (((x + yy + z) % 16) + 16) % 16 < 8 ? k : y) });
    // Muso arrabbiato: si capisce che schiaccia.
    m.pair((s) => { m.box(mat('#ffe9a8', { glow: 3 }), s * 14, -23, 30, 13, 3, 10, { b: 1.4 }); m.box(mat('#c22a30'), s * 12, -24.6, 29, 4.4, 2, 6, { b: 0.6 }); m.box(k, s * 14, -25, 36.6, 17, 3, 4.4, { rot: [0, -s * 16, 0], b: 0.6 }); });
    m.box(k, 0, -23, 18, 32, 2, 6, { b: 0.6, tex: (x, yy, z) => (Math.abs(z) < 0.8 || (((x + 40) % 6) < 1) ? 0 : white()) });
    m.cyl(steel(), 0, 0, 72, 9, 56); m.cyl(g, 0, 0, 48, 15, 6); for (const z of [58, 68, 78, 88]) m.cyl(steel(), 0, 0, z, 10, 2);
  } },
  pipistrello: { n: 6, fps: 12, angles: 1, rest: 0, ppu: 2.2, build(m, f) {
    const b = mat('#6a4a9c'), w = mat('#8f5ac8'), u = Math.sin(f * TAU) * 34;
    m.ball(b, 0, 0, 14, 7.6, 6.6, 7.6); m.ball(mat('#a988d0'), 0, -4, 11.6, 4.6, 3.4, 4.4);
    m.pair((s) => {
      m.cone(b, s * 4.4, 0, 23, 2.8, 8, { flat: 0.5, rot: [0, s * 14, 0] }); m.cone(mat('#f090b0'), s * 4.3, -1, 22.4, 1.6, 5.4, { flat: 0.5, rot: [0, s * 14, 0] });
      m.ball(mat('#ffe04a', { glow: 3 }), s * 2.9, -5.8, 16, 2.2, 1.2, 2.5); m.ball(black(), s * 2.5, -6.9, 15.8, 0.9, 0.6, 1.5); m.cone(white(), s * 1.7, -6.8, 10, 0.8, 3, { rot: [0, 180, 0] });
      // Ala in due falde con l'orlo a festoni.
      const a = u * TAU / 360, x1 = 6 + Math.cos(a) * 13, z1 = 15 + Math.sin(a) * 13, a2 = a * 0.3 - 0.35;
      const fringe = (k) => (x, y, z) => (z < -5 + Math.abs(Math.sin(x * k)) * 4 ? null : z > 5 ? -1 : 0);
      m.box(w, s * (6 + Math.cos(a) * 6.5), 0.6, 15 + Math.sin(a) * 6.5, 15, 1.2, 15, { rot: [0, -s * u, 0], tex: fringe(0.42) });
      m.box(w, s * (x1 + Math.cos(a2) * 6.4), 0.6, z1 + Math.sin(a2) * 6.4, 15, 1.2, 13, { rot: [0, -s * a2 * 360 / TAU, 0], tex: (x, y, z) => (z < -4 + Math.abs(Math.sin(x * 0.42)) * 4 || z * 1.1 > 6 - (x * s + 6) * 0.4 ? null : 0) });
      m.chain(b, [[s * 5, 0, 18, 1.4], [s * x1, 0, z1 + 6.4, 1.2], [s * (x1 + Math.cos(a2) * 13), 0, z1 + 1 + Math.sin(a2) * 13, 0.7]]);
    });
  } },
  palladineve: { n: 8, fps: 10, angles: 1, rest: 0, ppu: 2, build(m) {
    const s = mat('#eef4ff', { contrast: 0.85 }), d = mat('#b9cdec');
    m.group('roll'); m.ball(s, 0, 0, 26, 26, 26, 26, { tex: (x, y, z) => { const a = Math.floor(Math.atan2(y, x) * 4.4), b = Math.floor(z / 6.4), h = hash2(a, b, 5); return h < 0.05 ? d : 0; } });
    for (let i = 0; i < 12; i++) { const v = 1 - 2 * (i + 0.5) / 12, a = i * 2.4, q = Math.sqrt(1 - v * v); m.ball(s, Math.cos(a) * q * 22.5, Math.sin(a) * q * 22.5, 26 + v * 22.5, 7, 7, 7); }
    for (const [a, v] of [[0.4, 0.3], [3.2, -0.4]]) { const q = Math.sqrt(1 - v * v); m.chain(mat('#7a5236'), [[Math.cos(a) * q * 24, Math.sin(a) * q * 24, 26 + v * 24, 1.3], [Math.cos(a) * q * 33, Math.sin(a) * q * 33, 26 + v * 34, 0.8]]); }
    m.group('obj');
  }, pose: (f) => ({ roll: pose([0, 0, 26], f * 360, 0, 0) }) },
  fiammata: { n: 8, fps: 14, angles: 1, rest: 0, ppu: 1.7, build(m, f) {
    m.cyl(mat('#5a4048'), 0, 0, 3, 17, 7, { r2: 11, tex: grain(2.4, 0.12) }); m.cyl(mat('#ff7a22', { glow: 3 }), 0, 0, 6.6, 9, 1);
    const lay = (col, k, y, seed) => { const c = mat(col, { glow: 2, contrast: 0.5 }), pts = []; for (let i = 0; i <= 7; i++) { const u = i / 7; pts.push([Math.sin(u * 7 - f * TAU + seed) * 5 * u, y, 17 + u * 74 * (0.72 + k * 0.28), (14.6 - 11 * u * u) * k * (0.86 + Math.sin(u * 9 - f * TAU * 2) * 0.14) + 0.6]); } m.chain(c, pts); };
    lay('#e83c1a', 1, 0, 0); lay('#ff8a1e', 0.72, -8, 0.4); lay('#ffd23a', 0.46, -13, 0.8); lay('#fff6c0', 0.22, -16, 1);
    for (let i = 0; i < 6; i++) { const u = (i / 6 + f) % 1, a = i * 2.4; m.ball(mat(i % 2 ? '#ff8a1e' : '#ffd23a', { glow: 3 }), Math.cos(a) * (12 + 12 * u), -10, 16 + u * 78, 2.6 * (1 - u) + 0.6); }
  } },
  auto: { n: 1, fps: 0, angles: 16, rest: 2, ppu: 1.9, build(m) {
    const p = mat('#8a3cf0', { shiny: 1 }), gl = mat('#2c3a78', { shiny: 2 }), cy = mat('#4af0ff', { glow: 4 }), pk = mat('#ff4ac8', { glow: 4 }), k = mat('#26243a');
    m.box(p, 0, 0, 10, 34, 62, 11, { b: 3, tx: 0.94, tex: (x, y, z) => (Math.abs(z + 1) < 1 ? cy : 0) }); m.box(p, 0, 22, 12, 32, 22, 7, { b: 2, ty: 0.7, sy: -2 });
    m.box(gl, 0, -5, 20, 30, 34, 12, { b: 2, tx: 0.76, ty: 0.56, sy: -1, tex: (x, y, z, f) => (f === 0 ? p : Math.abs(z - 5) < 1 ? p : (f < 4 && Math.abs(y + 1) < 1.4) ? p : 0) });
    m.box(k, 0, 0, 5, 31, 60, 4); m.box(pk, 0, 0, 2.6, 26, 52, 1.4);
    m.pair((s) => {
      for (const y of [19, -19]) { m.cyl(k, s * 15, y, 6.4, 6.4, 5, { axis: 'x' }); m.cyl(cy, s * 17.4, y, 6.4, 3.8, 0.8, { axis: 'x', tex: (a, b) => (Math.hypot(a, b) < 2.4 ? k : 0) }); }
      m.box(mat('#fff6c0', { glow: 4 }), s * 11, 31, 11.4, 7, 2, 3.4, { b: 0.6 }); m.box(mat('#ff3a4a', { glow: 4 }), s * 10.6, -31, 12, 9, 1.6, 3, { b: 0.5 }); m.box(k, s * 13, -27, 21, 1.4, 4, 6);
    });
    m.box(p, 0, -28, 24, 33, 6, 1.6, { b: 0.4 }); m.box(white(), 0, -31.2, 8, 9, 0.8, 3.6);
  } },
  masso: { n: 12, fps: 9, angles: 1, rest: 0, ppu: 1.9, build(m) {
    const glyph = mat('#f0b63a', { shiny: 1 });
    // Un vecchio sigillo di pietra: cerchio e croce d'oro si vedono girare.
    m.group('roll'); rock(m, '#b89468', 0, 0, 28, 30, 29, 30, { seed: 7, n: 26, tex: (x, y, z) => { const q = Math.hypot(x, z), a = Math.abs(y) > 14; return a && Math.abs(q - 15) < 1.8 ? glyph : a && q < 12 && (Math.abs(x) < 1.8 || Math.abs(z) < 1.8) ? glyph : Math.abs(Math.sin(x * 0.2 + z * 0.11) * 5 + y * 0.4) < 0.5 ? -2 : grain(4, 0.12)(x, y, z); } });
    m.prims[0].planes = m.prims[0].planes.slice(1); for (const [a, v] of [[0.6, 0.5], [2.5, -0.3], [4.4, 0.2], [5.4, -0.6]]) { const q = Math.sqrt(1 - v * v); m.ball(mat('#7c9a4c'), Math.cos(a) * q * 26, Math.sin(a) * q * 25, 28 + v * 26, 6, 6, 5); }
    m.group('obj');
  }, pose: (f) => ({ roll: pose([0, 0, 28], f * 360, 0, 0) }) },
  medusa: { n: 8, fps: 8, angles: 1, rest: 0, ppu: 2, build(m, f) {
    const p = Math.sin(f * TAU), b = mat('#f08ad0', { glow: 2, contrast: 0.8 }), l = mat('#ffd8f4', { glow: 3 }), v = mat('#a86ae0', { glow: 2 }), z = 44 + p * 3, w = 21 - p * 2;
    for (let i = 0; i < 7; i++) { const a = i * TAU / 7, s = Math.sin(f * TAU + i * 1.7) * 4; m.chain(i % 2 ? v : l, [[Math.cos(a) * 12, Math.sin(a) * 8, z - 3, 1.8], [Math.cos(a) * 11 + s, Math.sin(a) * 8, z - 17, 1.5], [Math.cos(a) * 12 - s, Math.sin(a) * 8, z - 31, 0.8]]); }
    for (const x of [-5, 0, 5]) m.chain(l, [[x, 0, z, 3.4], [x + p * 2, 0, z - 12, 2.8], [x - p * 2, 0, z - 22, 1.6]]);
    m.ball(b, 0, 0, z, w, w * 0.9, 18, { cut: [[0, 0, -1, 2]], tex: (x, y, q) => ((x - 7) ** 2 + (q - 11) ** 2 < 10 || (x + 9) ** 2 + (q - 8) ** 2 < 7 || (x + 1) ** 2 + (q - 14) ** 2 < 6 ? l : q < 1 ? v : 0) });
    for (let i = 0; i < 10; i++) { const a = i * TAU / 10; m.ball(v, Math.cos(a) * w * 0.9, Math.sin(a) * w * 0.82, z - 1, 4, 4, 3.2); }
    m.pair((s) => { m.ball(black(), s * 6, -w * 0.8, z + 5, 2.4, 1.6, 3.4); m.ball(white(), s * 6 - 0.8, -w * 0.8 - 1.5, z + 6.4, 0.9); }); m.ball(mat('#c0408a'), 0, -w * 0.88, z + 1.6, 2, 1, 1.4);
  } },
  // Carrello di servizio col lampeggiante: guarda in avanti (y).
  carrellino: { n: 4, fps: 8, angles: 16, rest: 4, ppu: 1.9, build(m, f) {
    const y = mat('#ffc22e', { shiny: 1 }), k = mat('#2f2d3b', { shiny: 1 }), o = mat('#e8602c', { shiny: 1 }), on = f < 0.5;
    m.box(k, 0, 0, 9, 36, 54, 6, { b: 1 }); m.box(y, 0, 0, 15, 40, 58, 8, { b: 1.6, tex: (a, b, c, q) => (q < 2 ? 0 : (((a + b + c) % 14) + 14) % 14 < 7 ? k : 0) });
    m.pair((s) => { for (const v of [17, -17]) { m.cyl(steel(), s * 16, v, 6.4, 6.4, 4, { axis: 'x' }); m.cyl(k, s * 18.4, v, 6.4, 2.6, 1.4, { axis: 'x' }); } m.box(mat('#fff4b8', { glow: 4 }), s * 12, 29.4, 16, 7, 2, 5, { b: 0.6 }); m.box(mat('#ff4a3a', { glow: 4 }), s * 12, -29.4, 16, 6, 2, 4); });
    m.box(o, 0, 8, 26, 30, 24, 15, { b: 2.4, tex: (a, b, c, q) => (q > 1 && Math.abs(c) < 4 && Math.floor((a + b + 60) / 3) % 2 ? -2 : 0) }); m.box(mat('#c08a4e'), 0, -15, 26, 26, 20, 14, { b: 1, tex: (a, b, c) => (Math.abs(c) < 0.8 || Math.abs(Math.abs(a) - 9) < 0.8 ? -2 : 0) });
    m.cyl(k, 0, 8, 39, 1.8, 12); m.cyl(mat(on ? '#ffb02a' : '#a85a1e', { glow: on ? 4 : 0 }), 0, 8, 47, 4.4, 6); m.ball(mat(on ? '#ffe6a0' : '#c06a28', { glow: on ? 4 : 0 }), 0, 8, 50, 4.2, 4.2, 3);
  } },
  slitta: { n: 4, fps: 9, angles: 16, rest: 6, ppu: 2, build(m, f) {
    const w = mat('#b87842'), d = mat('#7c4a2a'), r = mat('#d8403c'), g = mat('#3f8f5a'), q = Math.sin(f * TAU);
    m.group('jolt', [0, 0, 1 + Math.max(0, q) * 1.6]);
    m.pair((s) => { m.chain(mat('#d8dce8', { shiny: 2 }), [[s * 13, -26, 2, 1.7], [s * 13, 14, 2, 1.7], [s * 13, 26, 6, 1.7], [s * 13, 30, 14, 1.7], [s * 13, 25, 19, 1.7]]); for (const y of [-18, 0, 14]) m.cyl(d, s * 13, y, 8, 1.6, 12); });
    m.box(w, 0, -3, 15, 34, 50, 3.6, { b: 0.6, tex: (x) => (Math.abs(((x + 40) % 8.5) - 4) > 3.4 ? -2 : 0) }); m.box(r, 0, -21, 24, 34, 4, 16, { b: 1.4 }); m.box(d, 0, 22, 20, 30, 3, 8, { b: 1 });
    // Il carico: sacchi, un pacco e una pila di legna.
    m.ball(mat('#c8a468'), -7, -10, 25, 9, 9, 10, { tex: grain(2.4, 0.14) }); m.ball(r, 8, -9, 24, 9, 9, 9, { tex: (x, y, z) => (Math.abs(x) < 1.6 || Math.abs(y) < 1.6 ? mat('#ffd23a') : 0) }); m.box(g, 0, 8, 23, 24, 14, 13, { b: 1, tex: (x) => (Math.abs(x) < 2 ? mat('#ffe9a8') : 0) });
    for (const x of [-6, 0, 6]) { m.cyl(d, x, 5, 32, 3, 22, { axis: 'y' }); m.cyl(mat('#f0d8a8'), x, -6.4, 32, 2.2, 1, { axis: 'y' }); }
    m.group('obj', [0, 0, 0]); for (let i = 0; i < 6; i++) m.ball(mat('#ffffff', { contrast: 0.5 }), (i - 2.5) * 7, -30 - ((i * 7 + f * 12) % 12), 3 + ((i * 5 + f * 9) % 9), 2.6 - (i % 2));
  } },
  asteroide: { n: 12, fps: 8, angles: 1, rest: 0, ppu: 2, build(m) {
    const seams = mat('#c86aff', { glow: 3 });
    m.group('roll'); rock(m, '#8a7a96', 0, 0, 26, 28, 24, 25, { seed: 5, n: 22, tex: (x, y, z) => { for (const [a, b, c, r] of CRATERS) { const d = Math.hypot(x - a, y - b, z - c); if (d < r) return d > r - 1.8 ? 1 : -2; } return Math.abs(Math.sin(x * 0.21 + z * 0.13) * 6 + y * 0.4) < 0.55 ? seams : 0; } });
    m.prims[0].planes = m.prims[0].planes.slice(1); // vola: niente taglio a terra
    m.group('obj');
  }, pose: (f) => ({ roll: pose([0, 0, 26], 0, f * 360, 0) }) },
};
const CRATERS = [[10, -16, 8, 7], [-13, -15, -4, 6], [4, -19, -11, 5], [-8, 14, 12, 7], [14, 14, -6, 6], [-20, 2, 10, 6], [20, -3, -2, 5]];
export const HAZARD_KINDS = Object.keys(H);

const cache = new Map();
/** Fotogrammi [angolo][fase]; l'angolo è calcolato alla prima richiesta. */
export function hazardFrame(kind, t, rel) {
  const d = H[kind] || H.palladineve;
  const na = d.angles, ai = na === 1 ? 0 : rel === undefined ? d.rest * na / 16 | 0 : ((Math.round(rel / TAU * na) % na) + na) % na;
  const key = `${kind}|${ai}`;
  let set = cache.get(key);
  if (!set) {
    set = cropAll(Array.from({ length: d.n }, (_, i) => {
      const m = new Model().group('obj', [0, 0, 0]);
      d.build(m, i / d.n);
      return render(bake(m, d.pose ? d.pose(i / d.n) : {}), { w: 190, h: 220, ax: 95, ay: 180, ppu: d.ppu, yaw: ai * 360 / na, pitch: 16, edge: Math.max(1.8, 4 / d.ppu), light: FRONT_LIGHT });
    }));
    cache.set(key, set);
  }
  return set[d.n === 1 ? 0 : ((Math.floor(t * d.fps) % d.n) + d.n) % d.n];
}
