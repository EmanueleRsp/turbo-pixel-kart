// Scenario della Coppa Bussola: rovine sospese, laguna, scalo merci e crinale. Misure in unità di mondo, origine al suolo.
import { mat } from './solid.js';
import { hash2 } from './pix.js';
import { rock, grain, snow } from './scenery-nature.js';

const TAU = Math.PI * 2;
const steel = () => mat('#a4aebf', { shiny: 2 }), dark = () => mat('#35343f', { shiny: 1 }), white = () => mat('#f6f2e8'), leaf = () => mat('#6a9a48');
const STONE = '#dcc398', WORN = '#c6a878', GOLD = '#f0b63a', WOOD = '#8f6440';
/** Tavole: fughe scure lungo un asse. */
const boards = (w, axis = 'z') => (x, y, z) => { const v = axis === 'z' ? z : axis === 'x' ? x : y; return ((v % w) + w) % w < 0.9 ? -2 : hash2(Math.floor(v / w), Math.floor((axis === 'x' ? z : x) / 6), 4) < 0.16 ? -1 : 0; };
/** Lamiera grecata con lo spigolo e una fascia. */
const corrugated = (w) => (x, y, z, f) => (f < 2 ? 0 : (((f < 4 ? y : x) % w) + w) % w < w * 0.34 ? -1 : 0);
/** Edera: ciuffi appesi lungo una linea. */
const ivy = (m, pts, r = 3.4) => pts.forEach(([x, y, z], i) => { m.ball(leaf(), x, y, z, r * (0.8 + hash2(i, 3) * 0.5), r * 0.7, r, { tex: grain(1.8, 0.24) }); });
/** Lume appeso con l'alone acceso al centro. */
const lamp = (m, x, y, z, r = 4.6, col = '#ffc24a') => { m.ball(mat(col, { glow: 3 }), x, y, z, r, r, r * 1.15); m.ball(mat('#fff4c4', { glow: 4 }), x, y - r * 0.72, z, r * 0.52, r * 0.4, r * 0.62); };

/** Cassa mobile da 60 unità: colore, spigoli, porte. */
function container(m, col, x, y, z, w = 60, l = 24, h = 26) {
  const c = mat(col, { shiny: 1 });
  m.box(c, x, y, z + h / 2, w, l, h, { tex: (a, b, d, f) => (Math.abs(Math.abs(d) - h / 2 + 1) < 1 || Math.abs(Math.abs(a) - w / 2 + 1.4) < 1.4 ? 1 : corrugated(4.4)(a, b, d, f)) });
  m.box(white(), x - w * 0.24, y - l / 2 - 0.3, z + h * 0.66, w * 0.24, 0.8, h * 0.2);
}

export const BUSSOLA = {
  // ---------- rovine ----------
  capitello: { ppu: 1.5, build(m) {
    const s = mat(STONE), d = mat(WORN), flute = (x, y, z) => (Math.sin(Math.atan2(y, x) * 9) < -0.35 ? -1 : hash2(Math.floor(z / 3), Math.floor(Math.atan2(y, x) * 5), 8) < 0.06 ? -2 : 0);
    m.box(d, 0, 0, 4, 34, 32, 8, { b: 1.4, tex: grain(3, 0.14) }); m.cyl(s, 0, 0, 11, 14, 6, { r2: 12 });
    m.cyl(s, 0, 0, 31, 10.6, 35, { r2: 9.6, tex: flute }); m.cyl(s, 0.7, 0, 60, 9.6, 21, { r2: 9, tex: flute });
    // Capitello a volute, un po' scivolato di lato.
    m.cyl(d, 1.4, 0, 73, 10, 4); m.box(s, 1.4, 0, 82, 30, 22, 7, { b: 1.2, rot: [0, 3, 0], tex: grain(2.4, 0.12) }); m.pair((k) => m.cyl(s, 1.4 + k * 13, -9, 77, 5, 5, { axis: 'y', tex: (x, y) => (Math.abs(Math.sin(Math.hypot(x, y) * 1.5)) < 0.35 ? -2 : 0) }));
    ivy(m, [[-9, -8, 9], [-11, -7, 16], [-9, -9, 23], [-6, -10, 29], [-3, -10, 35], [12, -9, 78], [13, -10, 71], [12, -10, 65]]);
    rock(m, WORN, 25, -8, 5, 9, 8, 8, { seed: 4 });
  } },
  statua: { ppu: 1.3, build(m) {
    const s = mat(STONE), d = mat('#b79b70'), g = mat(GOLD, { shiny: 1 }), wear = grain(3, 0.1);
    m.box(d, 0, 0, 6, 44, 36, 12, { b: 2, tex: grain(4, 0.14) }); m.box(s, 0, 0, 16, 34, 28, 10, { b: 1.4, tex: (x, y, z) => (Math.abs(z) < 1 ? -2 : 0) });
    // Guardiano in tunica che regge una bussola d'oro.
    m.cyl(s, 0, 0, 44, 13.6, 48, { r2: 9.4, flat: 0.8, tex: (x, y, z) => (Math.sin(Math.atan2(y, x) * 11 + z * 0.02) < -0.45 ? -2 : wear(x, y, z)) });
    m.ball(s, 0, 0, 75, 14, 9.6, 12, { tex: wear }); m.cyl(g, 0, 0, 65, 10.6, 3.4, { flat: 0.8 });
    m.pair((k) => m.chain(s, [[k * 13, 0, 80, 5.4], [k * 17, -7, 68, 4.4], [k * 8, -14, 64, 3.8]]));
    m.cyl(s, 0, 0, 88, 4.6, 8); m.ball(s, 0, 0, 98, 9, 9, 10.6, { tex: wear }); m.ball(d, 0, 3, 101, 9.8, 8.4, 9.4, { cut: [[0, -1, 0, 2]] });
    m.box(d, 0, -8.6, 100, 11, 2, 2); m.box(s, 0, -9.6, 97, 2.4, 3, 6, { b: 0.6 }); m.pair((k) => m.ball(dark(), k * 3.6, -8.4, 98, 1.5, 1, 1.1)); m.box(d, 0, -8.4, 91.6, 5, 1.4, 1.2);
    for (let i = -2; i <= 2; i++) m.cone(g, i * 3.8, -1, 109 - Math.abs(i), 2.2, 8, { rot: [0, i * 12, 0] });
    m.cyl(g, 0, -17, 65, 10, 3, { axis: 'y', tex: (x, y) => { const q = Math.hypot(x, y); return q > 8 ? 0 : (Math.abs(x) + Math.abs(y) * 0.32 < 2 || Math.abs(y) + Math.abs(x) * 0.32 < 2) ? mat('#c23a34') : mat('#fff2d0'); } });
    ivy(m, [[-13, -12, 13], [-15, -13, 20], [-11, -13, 27], [13, -13, 10], [9, -12, 32]], 3);
  } },
  anfora: { ppu: 2.4, build(m) {
    const t = mat('#c8683c', { shiny: 1 }), k = mat('#3c2a30'), band = (x, y, z) => (Math.abs(z - 1) < 2.6 ? (Math.sin(Math.atan2(y, x) * 10) > 0 === z > 1 ? k : 0) : Math.abs(z - 5) < 0.6 || Math.abs(z + 3) < 0.6 ? k : 0);
    m.ball(t, 0, 0, 16, 11, 11, 13, { cut: [[0, 0, -1, 14]], tex: band }); m.cyl(t, 0, 0, 30, 4.4, 8, { r2: 5 }); m.cyl(t, 0, 0, 34.6, 6.6, 2.6); m.cyl(k, 0, 0, 36, 4.6, 0.8); m.cyl(t, 0, 0, 2, 6.4, 4, { r2: 5 });
    m.pair((s) => m.chain(t, [[s * 5, 0, 33, 1.3], [s * 11, 0, 31, 1.3], [s * 10, 0, 23, 1.3]]));
    m.ball(t, 21, -5, 7.4, 13, 8, 8, { tex: (x, y, z) => (Math.abs(x - 1) < 1.6 ? k : 0), cut: [[1, 0, 0.3, 9]] }); m.ball(k, 32, -6, 8, 1.6, 5.6, 5.6); m.prism(t, 33, -14, 0, [[-4, 0], [5, 0], [1, 5]], 2);
  } },
  braciere: { ppu: 1.8, build(m) {
    const b = mat('#7a5a44', { shiny: 1 }), s = mat(STONE);
    m.cyl(s, 0, 0, 3, 11, 6, { r2: 9, tex: grain(2.4, 0.12) }); m.cyl(s, 0, 0, 18, 5.4, 26, { r2: 4.6, tex: (x, y) => (Math.sin(Math.atan2(y, x) * 7) < -0.3 ? -1 : 0) });
    m.cyl(b, 0, 0, 34, 7, 9, { r2: 15 }); m.cyl(mat(GOLD, { shiny: 1 }), 0, 0, 39, 15.6, 2.4); m.cyl(mat('#ff8a2a', { glow: 3 }), 0, 0, 40.4, 12.4, 1);
    for (const [col, k, y] of [['#f0561e', 1, 0], ['#ff9a2a', 0.72, -5], ['#ffd84a', 0.46, -9], ['#fff6c0', 0.24, -11]]) { const c = mat(col, { glow: 3, contrast: 0.5 }); m.chain(c, [[0, y, 42, 9.6 * k], [1.6, y, 50 + 3 * k, 8 * k], [-1.6, y, 55 + 9 * k, 4.6 * k], [1, y, 57 + 19 * k, 1.2 * k]]); }
    m.pair((q) => m.chain(b, [[q * 14, 0, 38, 1.4], [q * 19, 0, 35, 1.4], [q * 16, 0, 30, 1.2]]));
  } },
  rampicante: { ppu: 2, build(m) {
    const s = mat(WORN), t = grain(3, 0.14);
    m.box(s, -8, 2, 12, 30, 12, 24, { b: 1, tex: (x, y, z, f) => (Math.abs((z + 24) % 8) < 0.9 || Math.abs((x + (Math.floor((z + 24) / 8) & 1) * 6 + 60) % 12) < 0.9 ? -2 : t(x, y, z)) }); m.box(mat(STONE), -14, 2, 28, 18, 12, 9, { b: 1, tex: t }); rock(m, WORN, 17, -1, 6, 10, 8, 9, { seed: 3 });
    ivy(m, [[-20, -6, 31], [-15, -7, 33], [-9, -7, 30], [-19, -7, 24], [-22, -6, 17], [-12, -7, 25], [-5, -7, 24], [-20, -7, 9], [-10, -7, 18], [2, -7, 20], [4, -7, 13], [14, -8, 12], [19, -8, 10], [-3, -7, 9], [-15, -7, 3], [9, -8, 3]], 4.2);
    for (const [x, z, c] of [[-19, 28, '#ff8a6a'], [-8, 27, '#fff0d0'], [3, 17, '#ff8a6a'], [-21, 12, '#fff0d0'], [17, 14, '#ff8a6a']]) { m.ball(mat(c), x, -11, z, 2.3, 1.6, 2.3); m.ball(mat('#ffd23a'), x, -12.6, z, 0.9); }
  } },
  // Scheggia di santuario che galleggia nel vuoto: la punta sta in basso, il verde sopra.
  isolotto: { ppu: 1.4, build(m) {
    const r = mat('#a88a68'), d = mat('#8a6e58'), g = mat('#8fae58'), t = grain(4, 0.2);
    m.cyl(d, 2, 0, 14, 3, 26, { r2: 15, tex: t }); m.cyl(r, -9, -3, 27, 6, 24, { r2: 17, tex: t }); m.cyl(r, 11, 1, 30, 9, 18, { r2: 20, tex: t }); m.cyl(d, 0, 0, 40, 26, 8, { r2: 32, flat: 0.7, tex: t });
    m.ball(g, 0, 0, 44, 33, 23, 5, { tex: grain(3, 0.2) }); for (const x of [-26, -14, 3, 19, 28]) m.ball(g, x, -14 + Math.abs(x) * 0.3, 40, 4, 3, 6 + (x & 3), { tex: grain(2, 0.24) });
    const s = mat(STONE), fl = (x, y) => (Math.sin(Math.atan2(y, x) * 7) < -0.35 ? -1 : 0);
    m.cyl(s, -13, 0, 60, 5, 28, { r2: 4.6, tex: fl }); m.cyl(s, 11, 2, 65, 5, 38, { r2: 4.6, tex: fl }); m.box(s, 13, 2, 86, 15, 12, 5, { b: 0.8 }); m.box(s, -13, 0, 75, 13, 11, 3.6, { b: 0.8, rot: [0, -8, 0] }); rock(m, WORN, 0, -8, 48, 7, 6, 6, { seed: 8 });
  } },
  // ---------- laguna ----------
  faro: { ppu: 0.9, build(m) {
    const w = mat('#fbf3e4'), r = mat('#d8403c'), t = mat('#5c4a4c'), k = dark();
    rock(m, '#8c8478', 0, 0, 10, 42, 36, 18, { seed: 3, n: 20 }); m.cyl(mat('#c8bca8'), 0, 0, 20, 27, 12, { r2: 25, tex: grain(5, 0.14) });
    m.cyl(w, 0, 0, 86, 21, 124, { r2: 13, tex: (x, y, z) => (Math.floor((z + 62) / 25) % 2 ? r : 0) });
    for (const z of [52, 92, 126]) { m.box(k, 0, -19 + z * 0.055, z, 6, 4, 9, { b: 1 }); m.box(mat('#ffdc7a', { glow: 3 }), 0, -21 + z * 0.055, z, 3.4, 3, 6); }
    m.box(mat(WOOD), 0, -24, 34, 11, 5, 18, { b: 1, tex: boards(3, 'x') });
    m.cyl(k, 0, 0, 150, 18, 4, { r2: 20 }); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; m.cyl(k, Math.cos(a) * 18.6, Math.sin(a) * 18.6, 157, 0.9, 12); } m.cyl(k, 0, 0, 163, 19.4, 1.4, { tex: (x, y) => (Math.hypot(x, y) < 17 ? null : 0) });
    m.cyl(mat('#ffe27a', { glow: 4 }), 0, 0, 165, 10, 24, { tex: (x, y, z) => (Math.abs(Math.sin(Math.atan2(y, x) * 4)) < 0.16 ? k : Math.abs(z) < 6 ? mat('#fffbe0', { glow: 4 }) : 0) });
    m.cone(r, 0, 0, 185, 16, 16); m.ball(mat(GOLD, { shiny: 1 }), 0, 0, 194, 3); m.cyl(t, 0, 0, 177, 14, 2);
  } },
  lampara: { ppu: 1.8, build(m) {
    const w = mat(WOOD), t = (x, y, z) => (Math.sin(Math.atan2(y, x) * 4 + z * 0.2) > 0.6 ? -1 : 0), rope = mat('#d8c090');
    m.cyl(w, 0, 0, 34, 3.4, 68, { r2: 2.8, tex: t }); m.cyl(mat('#6a4830'), 0, 0, 2, 6, 4, { r2: 4 }); m.chain(w, [[0, 0, 62, 2], [18, 0, 68, 1.8]]); m.chain(w, [[0, 0, 52, 1.4], [10, 0, 64, 1.2]]);
    for (const z of [18, 21, 60]) m.cyl(rope, 0, 0, z, 4, 1.8);
    m.cyl(dark(), 17, 0, 63, 0.7, 8); m.cyl(dark(), 17, 0, 58, 5.4, 3, { r2: 1.6 }); lamp(m, 17, 0, 50, 6.4); m.cyl(dark(), 17, 0, 42.4, 4.6, 2);
    m.ball(mat('#e8583c', { shiny: 1 }), -4.6, -3, 30, 4.4, 3.4, 5); m.box(white(), -4.6, -6.2, 30, 6, 1, 1.6);
  } },
  boa: { ppu: 2.1, build(m) {
    const r = mat('#e8483a', { shiny: 1 }), w = white();
    m.ball(mat('#c8f0f0', { contrast: 0.6 }), 0, 0, 0.6, 21, 17, 1.6); m.ball(r, 0, 0, 7, 16, 16, 9, { cut: [[0, 0, -1, 7]], tex: (x, y, z) => (Math.abs(z - 1) < 2.2 ? w : 0) }); m.cyl(r, 0, 0, 24, 9, 22, { r2: 5, tex: (x, y, z) => (Math.abs(z) < 4 ? w : 0) });
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 - 0.5; m.chain(dark(), [[Math.cos(a) * 5, Math.sin(a) * 5, 35, 1], [0, 0, 45, 1]]); } lamp(m, 0, 0, 46, 4.2, '#ff8a3a');
  } },
  canne: { ppu: 2, build(m) {
    for (let i = 0; i < 17; i++) {
      const x = (hash2(i, 1) - 0.5) * 38, y = (hash2(i, 2) - 0.5) * 18, h = 22 + hash2(i, 3) * 28, l = (hash2(i, 4) - 0.5) * 14, c = mat(['#a8a850', '#8c9a44', '#c4b464'][i % 3]);
      m.chain(c, [[x, y, 0, 1.3], [x + l * 0.35, y, h * 0.55, 1.1], [x + l, y, h, 0.6]]);
      if (i % 3 === 0) m.chain(mat('#7a4c30'), [[x + l * 0.82, y, h * 0.84, 2.1], [x + l * 1.05, y, h * 1.06, 1.9]]);
      else if (i % 3 === 1) m.chain(c, [[x + l * 0.3, y, h * 0.4, 1], [x + l * 0.3 + 8 * Math.sign(l), y, h * 0.62, 0.8], [x + l * 0.3 + 14 * Math.sign(l), y, h * 0.56, 0.3]]);
    }
    m.ball(mat('#8a9048'), 0, 0, 0, 21, 12, 3.4, { tex: grain(2, 0.24) });
  } },
  pontile: { ppu: 1.6, build(m) {
    const w = mat('#a87850'), d = mat('#6c4c38');
    for (const x of [-28, 0, 28]) for (const y of [-9, 9]) { m.cyl(d, x, y, 14, 3, 28 + (x === 28 ? 16 : 0), { r2: 2.6, tex: (a, b, z) => (z < -6 ? mat('#5a7a58') : 0) }); m.cyl(mat('#e8dcc4'), x, y, 28.6 + (x === 28 ? 8 : 0), 3, 1.6); }
    m.box(w, 0, 0, 22, 66, 25, 3.4, { b: 0.5, tex: boards(6, 'x') }); m.box(d, 0, -12, 19, 66, 2, 3); m.chain(mat('#e0cc98'), [[-28, -10, 27, 0.9], [-14, -12, 22, 0.9], [0, -10, 27, 0.9], [14, -12, 23, 0.9], [28, -10, 32, 0.9]]);
    m.ball(mat('#e8583c', { shiny: 1 }), -20, -14, 15, 4, 3, 4.6);
  } },
  // Costole di una nave: la strada ci passa sotto, quindi l'arco resta aperto in basso.
  relitto: { ppu: 1, build(m) {
    const w = mat('#7c5c48'), d = mat('#5c4238'), g = mat('#5a8a64'), tex = (x, y, z) => (Math.sin(z * 0.5) > 0.86 ? -2 : hash2(Math.floor(z / 5), Math.floor(x), 3) < 0.14 ? -1 : 0);
    for (const s of [-1, 1]) { m.chain(w, [[s * 100, 0, 0, 8], [s * 103, 0, 34, 7.4], [s * 94, 0, 68, 6.6], [s * 70, 0, 96, 6], [s * 38, 0, 110, 5.4], [0, 0, 114, 5.4]], { tex });
      for (const [z, x] of [[16, 101], [42, 101], [66, 93]]) m.box(d, s * x, 5, z, 9, 14, 8, { b: 0.8, rot: [0, s * (z - 40) * -0.5, 0], tex: boards(4) });
      for (const [x, z, r] of [[100, 58, 6], [86, 84, 7], [54, 103, 6], [103, 8, 8], [20, 109, 5]]) m.ball(g, s * x, -6, z - 4, r * 0.8, r * 0.6, r, { tex: grain(2.4, 0.26) }); rock(m, '#a08c74', s * 108, -4, 5, 11, 9, 9, { seed: 5 + s }); }
    m.box(d, 0, 4, 114, 22, 12, 10, { b: 1.4, tex: boards(4, 'x') }); m.cyl(dark(), 0, -4, 103, 0.8, 10); lamp(m, 0, -4, 94, 6);
  } },
  // ---------- scalo ----------
  vagone: { ppu: 1.35, build(m) {
    const k = dark(), r = mat('#7c5848');
    m.box(mat('#5c5668'), 0, 0, 1.4, 118, 30, 2.8, { b: 0.6, tex: (x) => (((x + 80) % 12) < 5 ? mat('#6e5440') : 0) }); for (const y of [-10, 10]) m.box(steel(), 0, y, 4, 118, 2, 2.4);
    m.box(r, 0, 0, 14, 96, 26, 5, { b: 0.8 }); m.pair((s) => { for (const x of [25, 40]) for (const y of [-11, 11]) { m.cyl(k, s * x, y, 9.4, 6.4, 3, { axis: 'y' }); m.cyl(steel(), s * x, y - 1.8, 9.4, 3, 1, { axis: 'y' }); } m.cyl(k, s * 52, -6, 13, 3, 8, { axis: 'x' }); });
    container(m, '#e07a2c', -24.5, 0, 16.6, 46); container(m, '#3a8a94', 24.5, 0, 16.6, 46); container(m, '#c8453a', -6, 1, 43, 54);
  } },
  segnale: { ppu: 1.7, build(m) {
    const k = dark(), w = white();
    m.box(mat('#77727c'), 0, 0, 3, 14, 12, 6, { b: 1 }); m.cyl(steel(), 0, 0, 38, 1.8, 72); for (let z = 12; z < 60; z += 6) m.box(steel(), -4.6, 0, z, 6, 1.2, 1.2); m.cyl(steel(), -7.6, 0, 34, 1, 54);
    m.box(k, 0, -3, 66, 15, 7, 32, { b: 3 }); [['#ff4a3a', 75], ['#ffc22e', 66], ['#5ae87a', 57]].forEach(([c, z]) => { m.cyl(mat(c, { glow: 3 }), 0, -7, z, 3.6, 1.4, { axis: 'y' }); m.ball(k, 0, -7.6, z + 1.4, 4.8, 4, 4, { cut: [[0, 0, -1, -1.6]] }); });
    m.box(mat('#d8403c'), 12, -1, 44, 30, 2, 6.4, { b: 0.4, rot: [0, -16, 0], tex: (x) => (x > 6 && x < 11 ? w : 0) }); m.box(w, 0, -2.6, 20, 9, 1.4, 12, { b: 0.4, tex: (x, y, z) => (Math.abs(z - 2) < 1.4 || Math.abs(x) < 1 ? k : 0) });
  } },
  respingente: { ppu: 2, build(m) {
    const y = mat('#ffc22e', { shiny: 1 }), k = dark(), r = mat('#d8403c', { shiny: 1 });
    for (const x of [-13, 13]) { m.box(steel(), x, 0, 2, 3, 40, 3); m.box(k, x, 3, 13, 5, 6, 24, { b: 0.8 }); m.chain(k, [[x, 4, 22, 2], [x, 17, 4, 2]]); }
    m.box(mat('#6e5440'), 0, 8, 1.2, 40, 6, 2.4); m.box(mat('#6e5440'), 0, -10, 1.2, 40, 6, 2.4);
    m.box(y, 0, -1, 21, 46, 7, 13, { b: 1, tex: (x, a, z, f) => (f < 2 ? 0 : (((x + z) % 14) + 14) % 14 < 7 ? k : 0) }); for (const x of [-13, 13]) { m.cyl(steel(), x, -7, 21, 2.4, 8, { axis: 'y' }); m.cyl(r, x, -11, 21, 6, 2.6, { axis: 'y' }); } lamp(m, 0, -2, 31, 3.4, '#ff5a3a');
  } },
  gru: { ppu: 1, build(m) {
    const y = mat('#f0a62a', { shiny: 1 }), k = dark(), lattice = (x, a, z) => (Math.abs(((x + z * 0.9 + 200) % 14) - 7) < 1.4 || Math.abs(((x - z * 0.9 + 200) % 14) - 7) < 1.4 || Math.abs(z) > 4 ? 0 : -2);
    m.pair((s) => { for (const q of [-14, 14]) { m.box(k, s * 52, q, 5, 12, 9, 10, { b: 2 }); m.box(y, s * 50, q * 0.7, 74, 6.4, 6.4, 132, { rot: [0, -s * 2, 0], tex: (x, a, z) => (((z + 80) % 22) < 2 ? -2 : 0) }); } for (const z of [36, 82]) m.box(y, s * 50, 0, z, 4, 22, 4); });
    m.box(y, 6, 0, 142, 176, 13, 13, { b: 1, tex: lattice }); m.box(k, 6, 0, 151, 170, 3, 2); m.box(mat('#d8d4dc'), 70, -4, 128, 24, 18, 18, { b: 1.6, tex: (x, a, z, f) => (f >= 4 && z > -2 && Math.abs(x) < 9 ? mat('#6cc4ec', { shiny: 1 }) : 0) });
    m.box(k, -14, 0, 132, 26, 16, 7, { b: 1 }); for (const x of [-26, -2]) m.cyl(k, x, 0, 108, 0.8, 44); m.box(steel(), -14, 0, 86, 50, 20, 3); container(m, '#4a78b8', -14, 0, 57, 62, 24, 27);
    m.ball(mat('#ff4a3a', { glow: 4 }), -80, 0, 153, 3); m.ball(mat('#ff4a3a', { glow: 4 }), 90, 0, 153, 3);
  } },
  balla: { ppu: 2, build(m) {
    const w = mat('#b88a54'), s = mat('#e8dcc0'), q = (x, y, z) => (Math.abs(Math.abs(x) - 6) < 0.9 || Math.abs(z) < 0.8 ? mat('#7a5638') : grain(2.6, 0.12)(x, y, z));
    m.box(mat('#8a6440'), 0, 0, 2.4, 52, 30, 4.8, { b: 0.4, tex: boards(8, 'x') });
    m.box(s, -13, 0, 14, 23, 24, 18, { b: 4, tex: q }); m.box(w, 12, 0, 14, 23, 24, 18, { b: 4, tex: q }); m.box(mat('#cda468'), -1, 1, 31, 25, 23, 17, { b: 4, rot: [0, 0, 8], tex: q });
  } },
  // ---------- crinale ----------
  abete: { ppu: 1.35, build(m) {
    m.cyl(mat('#6a4630'), 0, 0, 9, 4.6, 20, { tex: (x, y, z) => (Math.sin(Math.atan2(y, x) * 5) > 0.5 ? -1 : 0) }); const g = mat('#2f7a5a'), d = mat('#256650'), s = snow();
    for (let i = 0; i < 5; i++) { const z = 24 + i * 20, r = 30 - i * 5.4; m.cone(i % 2 ? d : g, 0, 0, z + 8, r, 34 - i * 2, { tex: (x, y, zz) => (Math.sin(Math.atan2(y, x) * 9 + i) * 2.4 + zz < -11 + i ? -2 : grain(2.4, 0.2)(x, y, zz)) });
      for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + i * 0.4; m.ball(k % 3 === i % 3 ? s : i % 2 ? d : g, Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84, z - 5, r * 0.26, r * 0.22, 3.6, { tex: grain(2, 0.2) }); } }
    m.ball(s, -1, -1, 122, 3, 3, 5);
  } },
  baita: { ppu: 1.15, build(m) {
    const w = mat('#9a6238'), k = mat('#6c4028'), lit = mat('#ffd06a', { glow: 3 }), s = snow();
    m.box(mat('#8c8894'), 0, 0, 7, 84, 58, 14, { b: 2, tex: grain(6, 0.2) }); m.box(w, 0, 0, 32, 78, 52, 38, { tex: (x, y, z) => boards(6)(x, y, z) });
    m.prism(w, 0, 0, 50, [[-39, 0], [39, 0], [0, 27]], 52, { tex: boards(6) }); m.pair((q) => { m.box(k, q * 23, 0, 64, 62, 66, 4.6, { rot: [0, q * 35, 0] }); m.box(s, q * 22.4, 0, 68.4, 57, 67, 5.6, { b: 1.8, rot: [0, q * 35, 0] }); });
    m.box(mat('#8c8894'), 22, 8, 80, 11, 11, 26, { b: 1, tex: grain(4, 0.2) }); m.box(s, 22, 8, 94, 13, 13, 3.6, { b: 1.4 }); for (const [x, z, r] of [[23, 101, 5], [27, 109, 7], [35, 117, 8]]) m.ball(mat('#dfe6f0', { contrast: 0.6 }), x, 8, z, r);
    m.box(k, 0, -27, 27, 14, 3, 27, { b: 0.8, tex: boards(4, 'x') }); m.ball(mat(GOLD, { shiny: 1 }), 4, -29.4, 27, 1.2);
    for (const x of [-25, 25]) { m.box(k, x, -26.6, 34, 19, 2.4, 16); m.box(lit, x, -27.6, 34, 14, 2, 12, { tex: (a, b, c) => (Math.abs(a) < 0.9 || Math.abs(c) < 0.9 ? k : 0) }); m.box(mat('#6c4028'), x, -29, 24, 18, 5, 4); for (const q of [-5, 0, 5]) m.ball(mat('#e8484a'), x + q, -31, 27.4, 2.6); }
    m.box(lit, 0, -26.4, 60, 9, 1.6, 8); m.ball(s, 0, -26, 2, 46, 10, 4);
  } },
  funivia: { ppu: 1.05, build(m) {
    const g = mat('#5a708c', { shiny: 1 }), r = mat('#e0473c', { shiny: 1 }), k = dark();
    m.box(mat('#9a96a0'), 0, 4, 4, 34, 28, 8, { b: 1.6 }); m.box(g, 0, 4, 74, 9, 9, 136, { tx: 0.7, ty: 0.7, tex: (x, y, z) => (Math.abs(((z + x * 1.6 + 200) % 16) - 8) < 1.4 ? -2 : 0) }); m.box(g, 0, 4, 142, 92, 6, 5, { b: 0.8 }); m.box(g, 0, 4, 134, 40, 4, 4);
    m.pair((s) => { m.cyl(k, s * 42, 0, 138, 4, 5, { axis: 'y' }); m.cyl(k, s * 42, 4, 146, 0.9, 1, { axis: 'y' }); });
    m.chain(k, [[-42, -2, 146, 1], [-58, -2, 143, 1], [-112, -2, 150, 1]]); m.chain(k, [[-42, -2, 146, 1], [42, -2, 146, 1], [112, -2, 138, 1]]);
    m.chain(k, [[70, -2, 142, 1.4], [70, -2, 122, 1.4]]); m.box(r, 70, -2, 104, 36, 26, 34, { b: 4, tex: (x, y, z, f) => (f > 1 && z > -3 && z < 11 && (Math.abs(x) + 60) % 11 > 1.6 ? mat('#bfe8f8', { shiny: 1 }) : Math.abs(z + 6) < 1.4 ? white() : 0) }); m.box(white(), 70, -2, 122, 30, 22, 3, { b: 1 });
  } },
  bandierina: { ppu: 2.4, build(m) {
    m.cyl(mat('#d8403c'), 0, 0, 23, 1.3, 46, { rot: [0, 4, 0], tex: (x, y, z) => (Math.floor((z + 40) / 9) % 2 ? white() : 0) }); m.prism(mat('#f0563c'), 2, 0, 34, [[0, 0], [22, 5], [0, 12]], 1.6, { rot: [0, 4, 0], tex: (x, y, z) => (Math.abs(x - 6) < 1.8 ? white() : 0) });
    rock(m, '#96929e', 0, -1, 3, 9, 7, 6, { seed: 2 }); m.ball(snow(), -2, -3, 6, 5, 3, 2);
  } },
  spuntone: { ppu: 1.5, build(m) {
    const cap = { m: snow(), at: 0.34 };
    rock(m, '#7c7a8c', 0, 2, 26, 26, 21, 48, { seed: 5, n: 20, tex: grain(4, 0.16), cap }); rock(m, '#8c8a9c', -22, -4, 12, 16, 13, 26, { seed: 3, n: 16, tex: grain(4, 0.16), cap }); rock(m, '#8c8a9c', 21, -5, 8, 14, 12, 19, { seed: 9, n: 16, tex: grain(4, 0.16), cap });
    m.ball(leaf(), -8, -18, 2, 8, 4, 3.6, { tex: grain(2, 0.24) }); m.ball(snow(), 9, -17, 0.6, 13, 6, 3.4);
  } },
};
