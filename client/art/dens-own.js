// Le tane dei boss: casa sullo stagno, fucina con le ali, batiscafo, fortezza di tronchi. Ognuna si riconosce dalla sagoma e parla del suo mondo.
// Ciò che hanno in comune sta in dens.js.
import { Model, mat } from './solid.js';
import { hash2 } from './pix.js';
import { grain } from './scenery-nature.js';
import { ring } from './objects.js';
import { GOLD, steel, dark, wood, every, inside } from './dens.js';

const gold = () => mat(GOLD, { shiny: 2 });
/** Cornice del ritratto: d'oro a boss battuto. */
const frame = (m, won, rim, z, size, y) => { m.box(won ? gold() : mat(rim, { shiny: 1 }), 0, y, z, size + 9, 5, size + 9, { b: 3 }); m.box(dark(), 0, y - 3, z, size + 3, 2, size + 3); };
/** Punti di un tondo (centro a quota `z`), tagliato sotto `floor`. */
const round = (z, r, floor) => { const a0 = Math.asin(Math.max(-1, (floor - z) / r)), n = 18; return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (Math.PI - 2 * a0) * i / n; return [Math.cos(a) * r, z + Math.sin(a) * r]; }); };
/** Goccia di miele, fiore e simili: un vaso panciuto col coperchio. */
const pot = (m, x, y, r) => { m.ball(mat('#c96f34', { shiny: 1 }), x, y, r, r, r, r * 1.05); m.cyl(mat('#f0d9a8'), x, y, r * 2, r * 0.72, r * 0.34); m.ball(mat('#ffb21e', { shiny: 2, glow: 2 }), x, y - r * 0.4, r * 2.2, r * 0.68, r * 0.6, r * 0.3); m.chain(mat('#ffb21e', { shiny: 2, glow: 2 }), [[x - r * 0.3, y - r, r * 2, r * 0.16], [x - r * 0.32, y - r * 1.04, r * 1.35, r * 0.2]]); m.box(mat('#fff0c8'), x, y - r, r * 0.95, r * 1.1, 1, r * 0.7, { b: 0.8 }); };

/** Mondo 1: una capanna di canne su palafitte, col tetto a ninfea e il fiore in cima. */
function stagno({ open, won }) {
  const m = new Model(), leaf = mat('#2e9c54'), rim = mat('#8fd45a'), reed = mat('#d9ac55'), post = wood('#6e4630'), plank = wood('#b07c48'), lip = mat('#e0567a', { shiny: 1 }), water = mat('#3f9fd8', { shiny: 1 });
  m.ball(water, 0, -2, 0, 96, 32, 5, { tex: (x, y, z) => (every(z + Math.sin(x * 0.09) * 1.6 + 40, 2.6, 0.7) ? 1 : 0) });
  for (const x of [-52, -31, 31, 52]) m.cyl(post, x, -16, 7, 4, 16);
  m.box(plank, 0, 2, 15, 120, 44, 6, { b: 1.4, tex: (x) => (every(x + 200, 10, 1.2) ? -2 : 0) });
  m.box(plank, 0, -27, 9, 40, 10, 4, { b: 1 }); m.box(plank, 0, -32, 3.4, 48, 10, 4, { b: 1 });
  // La capanna tonda: canne in piedi, legate due volte.
  m.cyl(reed, 0, 10, 45, 52, 56, { flat: 0.6, tex: (x, y, z) => { if (Math.abs(Math.abs(z) - 17) < 2) return post; const u = Math.atan2(y, x) * 52; return every(u, 6.4, 1.5) ? -2 : every(u - 1.5, 12.8, 2) ? 1 : every(z + Math.floor(u / 6.4) * 13 + 200, 23, 1.4) ? -1 : 0; } });
  // La bocca tonda: labbro di bambù rosa attorno al buio o alla luce.
  const dz = 38, R = 23;
  inside(m, round(dz, R, 18), open, '#ffcf6a', -23);
  if (open) { // dentro: il cuscino a ninfea e le lucciole
    m.ball(mat('#49b86a'), 0, -25, 22, 18, 5, 6.4); m.ball(mat('#8fd45a'), 0, -27, 26, 13, 4, 2.6); for (const [x, z] of [[-6, 29], [0, 31.4], [6, 29]]) m.ball(mat('#ff9ac0', { shiny: 1 }), x, -30, z, 3.6, 2.4, 4.2); m.ball(mat('#ffe27a', { glow: 3 }), 0, -33, 29, 2.4);
    for (const [x, z] of [[-13, 44], [9, 52], [14, 36], [-6, 33]]) m.ball(mat('#ffffff', { glow: 5 }), x, -26, z, 1.3);
  } else {
    for (let i = -3; i <= 3; i++) { const x = i * 6.6, h = dz + Math.sqrt(R * R - x * x); m.cyl(mat('#c2a04c', { shiny: 1 }), x, -26, (h + 20) / 2, 2.5, h - 20, { tex: (a, b, z) => (every(z + i * 5 + 100, 12, 1.6) ? -2 : 0) }); m.cone(mat('#c2a04c', { shiny: 1 }), x, -26, 18, 2.5, 5, { rot: [180, 0, 0] }); }
    for (const z of [28, 48]) m.box(post, 0, -29, z, 44, 2, 4.6, { b: 1, tex: (x) => (every(x + 203.3, 6.6, 1.6) ? mat('#e8d6a0') : 0) });
  }
  m.chain(lip, round(dz, R + 2, 18).map(([x, z]) => [x, -27, z, 3.6]));
  // Il tetto a ninfea: una foglia a cupola con le nervature.
  m.ball(leaf, 0, 8, 65, 77, 41, 40, { cut: [[0, 0, -1, 0]], tex: (x, y, z) => { const a = Math.atan2(x, 46 - z); return Math.abs(Math.sin(a * 8.5)) < 0.13 && z < 36 ? rim : hash2(Math.floor(x / 6), Math.floor(z / 5), 3) > 0.86 ? 1 : 0; } });
  for (let i = 0; i < 30; i++) { const a = Math.PI + i * Math.PI / 30, b = a + Math.PI / 30, p = (t, k) => [Math.cos(t) * 76, 8 + Math.sin(t) * 41, 65 + (k % 2) * 2.6, 2.8]; m.chain(rim, [p(a, i), p(b, i + 1)]); }
  // Il fiore in cima.
  for (const [a, l, c, y] of [[-80, 25, '#f27fae', 6], [80, 25, '#f27fae', 6], [-50, 27, '#ffb3d0', 4], [50, 27, '#ffb3d0', 4], [-22, 27, '#f27fae', 3], [22, 27, '#f27fae', 3], [0, 24, '#ffd9e8', 0]]) { const s = Math.sin(a * Math.PI / 180), c2 = Math.cos(a * Math.PI / 180); m.chain(mat(c, { shiny: 1 }), [[s * 4, y, 104 + c2 * 2, 3.4], [s * l * 0.55, y, 104 + c2 * l * 0.55, 6.2], [s * l, y, 104 + c2 * l, 0.8]]); }
  m.ball(mat('#ffd23e', { glow: 2 }), 0, -5, 108, 8, 5, 6, { tex: grain(1.8, 0.3) });
  frame(m, won, '#8a5a34', 85, 36, -32);
  m.pair((s) => {
    // Lanterne appese all'orlo.
    m.chain(dark(), [[s * 66, -18, 66, 0.7], [s * 66, -20, 52, 0.7]]);
    m.box(wood('#5a3a2a'), s * 66, -20, 52, 13, 8, 3.4, { b: 1 }); m.ball(open ? mat('#ffd23e', { glow: 4 }) : mat('#b4562e'), s * 66, -20, 44, 7.4, 6, 8.4, { tex: (x) => (every(x + 40, 5, 1) ? -2 : 0) }); m.box(wood('#5a3a2a'), s * 66, -20, 36, 9, 7, 3, { b: 1 });
    // Giunchi, ninfee e il loro fiore.
    for (let i = 0; i < 6; i++) { const x = s * (70 + i * 4.6), h = 26 + hash2(i, s + 7) * 26 + (i === 2 ? 8 : 0); m.chain(mat(i % 2 ? '#5f8c34' : '#88ac42'), [[x, -6 - (i % 3) * 5, 0, 1.7], [x + s * 2, -6 - (i % 3) * 5, h, 1]]); if (i % 2 === 0) m.chain(mat('#8a4f2c'), [[x + s * 1.6, -7 - (i % 3) * 5, h - 9, 3.1], [x + s * 2.1, -7 - (i % 3) * 5, h + 2, 2.9]]); }
    m.ball(mat('#5cc04a'), s * 58, -34, 3.4, 16, 8, 3); m.ball(mat('#ffffff'), s * 54, -36, 8, 4, 3, 3.4); m.ball(mat('#ffd23e'), s * 54, -38, 9.6, 1.8);
  });
  return { m, z: 85, size: 36, sign: { x: 31, z: 103, q: 5, lock: 37 } };
}

/** Mondo 2: la fucina di Scintilla. Tetto a squame rosse, corna chiare, ali spiegate e il fuoco dentro. */
function fucina({ open, won }) {
  const m = new Model(), red = mat('#d23a5e', { shiny: 1 }), deep = mat('#8c2448'), horn = mat('#fff0cc', { shiny: 1 }), stone = mat('#8474a8'), low = mat('#5e5282'), trim = gold(), rough = grain(3, 0.12, 1.6);
  const blocks = (x, y, z) => (every(z + 200, 11, 1.3) || every(x + (Math.floor((z + 200) / 11) & 1) * 9 + 200, 18, 1.3) ? -2 : rough(x, y, z));
  // Le ali: una membrana a smerli fra le dita d'oro.
  m.pair((s) => {
    const E = [66, 101], P = [[44, 62], [58, 44], [69, 58], [84, 47], [89, 68], [106, 64], [97, 82], [112, 100]];
    for (let i = 0; i + 1 < P.length; i++) m.prism(red, 0, 18, 0, [E, P[i], P[i + 1]].map(([x, z]) => [s * x, z]), 4, { lum: i % 2 ? -1 : 0 });
    m.prism(red, 0, 18, 0, [[s * 40, 40], [s * E[0], E[1]], [s * 44, 62]], 4);
    m.chain(trim, [[s * 42, 12, 54, 4.6], [s * E[0], 12, E[1], 3.8], [s * 112, 14, 100, 1.6]]);
    for (const [x, z] of [[58, 44], [84, 47], [106, 64]]) m.chain(trim, [[s * E[0], 14, E[1], 2.4], [s * x, 14, z, 1]]);
    m.cone(horn, s * E[0], 12, 108, 3.4, 11);
  });
  // Il corpo di pietra, con le colonne e il cornicione.
  m.box(low, 0, 8, 3, 116, 38, 8, { b: 1.6, tex: rough });
  m.box(stone, 0, 12, 33, 90, 32, 60, { b: 2, tex: blocks });
  m.pair((s) => {
    m.cyl(low, s * 47, -2, 32, 10, 60, { tex: rough }); for (const z of [10, 47]) m.cyl(trim, s * 47, -2, z, 11.2, 4); m.cyl(trim, s * 47, -2, 63, 12, 5);
    m.cyl(dark(), s * 47, -2, 69, 7, 7, { r2: 10 });
    if (open) { m.chain(mat('#ffb02e', { glow: 3 }), [[s * 47, -4, 74, 6], [s * 48, -4, 82, 3.8], [s * 45.6, -4, 89, 0.4]]); m.ball(mat('#fff3a8', { glow: 4 }), s * 47, -10, 74, 3, 2, 3.6); } else m.ball(mat('#5c3a3c'), s * 47, -3, 72, 7, 6, 3, { tex: grain(2, 0.4) });
  });
  // Il tetto a squame.
  const scales = (x, y, z) => { const row = Math.floor((z + 200) / 9), u = (((x + (row & 1) * 6.5) % 13) + 13) % 13 - 6.5, v = (z + 200) % 9; return v < 1.2 + u * u / 11 ? -2 : v > 6 ? 1 : 0; };
  m.prism(red, 0, 6, 0, [[-60, 60], [60, 60], [31, 108], [-31, 108]], 26, { tex: scales });
  m.box(trim, 0, -6, 61, 126, 10, 6, { b: 2 }); m.box(trim, 0, -4, 108, 68, 14, 7, { b: 2.4 });
  for (const x of [-18, 0, 18]) m.cone(trim, x, -3, 115, 5, x ? 10 : 13);
  m.pair((s) => {
    m.chain(trim, [[s * 61, -8, 60, 3], [s * 46, -9, 84, 2.6], [s * 32, -9, 108, 2.6]]);
    m.chain((t) => (t > 0.14 && t < 0.3 ? deep : horn), [[s * 27, -8, 108, 9], [s * 43, -9, 110, 7.6], [s * 53, -9, 117, 5.4], [s * 54, -9, 124, 3], [s * 49, -9, 128.5, 0.8]]);
  });
  // La bocca della fucina: arco d'oro, fuoco oppure due battenti di ferro.
  const jaw = [[-32, 0], [32, 0], [32, 27], [24, 42], [10, 48], [-10, 48], [-24, 42], [-32, 27]];
  inside(m, jaw, open, '#e8531c', -6);
  if (open) {
    for (const [x, h, r] of [[-19, 27, 9], [-6, 40, 10], [9, 33, 10], [21, 23, 8]]) for (const [k, y, c] of [[1, -8, '#ffa024'], [0.62, -12, '#ffe45e'], [0.32, -15, '#fffbe0']]) m.chain(mat(c, { glow: 3, contrast: 0.4 }), [[x, y, 5, r * k], [x + 2.4, y, h * k * 0.5, r * k * 0.74], [x - 2, y, h * k * 0.78, r * k * 0.4], [x + 1.6, y, h * k, 0.4]]);
    m.ball(mat('#ff6a1e', { glow: 3 }), 0, -12, 5, 29, 6, 5, { tex: grain(2.4, 0.4) });
  } else {
    const iron = mat('#4a4560', { shiny: 1 });
    m.prism(iron, 0, -9, 0, jaw.map(([x, z]) => [x * 0.96, z * 0.98]), 2, { tex: (x, y, z) => (Math.abs(x) < 1 ? -3 : every(x + 204, 8, 1) ? -2 : 0) });
    for (const z of [10, 33]) m.box(mat('#8a7a4a', { shiny: 2 }), 0, -12, z, 62, 2, 6, { b: 1, tex: (x) => (every(x + 205, 10, 2) ? 2 : 0) });
    m.pair((s) => ring(m, mat('#8a7a4a', { shiny: 2 }), s * 9, -14, 21, 5, 1.4, { n: 10 }));
  }
  m.chain(trim, [[-36, -12, 0, 4.4], [-36, -12, 28, 4.4], [-27, -12, 45, 4.4], [-11, -12, 52.4, 4.6], [11, -12, 52.4, 4.6], [27, -12, 45, 4.4], [36, -12, 28, 4.4], [36, -12, 0, 4.4]]);
  m.pair((s) => m.cone(horn, s * 29, -16, 40, 3.4, 12, { rot: [0, s * -128, 0] }));
  frame(m, won, '#a4284c', 84, 36, -12);
  // Davanti: l'incudine col martello e la coda che gira attorno alla fucina.
  m.cyl(wood('#7a5038'), -62, -22, 6, 9, 12); m.box(steel(), -62, -22, 15, 10, 7, 7, { tx: 1.4 }); m.box(steel(), -63, -22, 21, 24, 9, 6, { b: 1 }); m.cone(steel(), -79, -22, 21.4, 3, 9, { rot: [0, -90, 0] });
  m.chain(wood('#c89458'), [[-58, -24, 26, 1.6], [-51, -24, 40, 1.6]]); m.box(mat('#8a93a8', { shiny: 2 }), -50.5, -24, 41, 12, 8, 7, { b: 1.4, rot: [0, -30, 0] });
  m.chain(red, [[48, 6, 9, 9], [64, -12, 8, 8], [80, -18, 8, 6.6], [92, -18, 16, 5.2], [95, -18, 29, 3.8], [92, -18, 39, 2.6]]);
  m.ball(trim, 92, -18, 39.4, 4); m.cone(trim, 90, -18, 47, 7, 16, { rot: [0, -20, 0], flat: 0.8 });
  for (const [x, z] of [[68, 17], [81, 16]]) m.cone(horn, x, -17, z, 2.8, 8);
  return { m, z: 84, size: 36, sign: { x: 30, z: 104, q: 5, lock: 22 } };
}

/** Mondo 3: il batiscafo di ottone di Tentacolo, arenato, coi tentacoli che escono. */
function batiscafo({ open, won }) {
  const m = new Model(), brass = mat('#d29a34', { shiny: 2 }), bright = mat('#f4c95a', { shiny: 2 }), teal = mat('#23707e', { shiny: 1 }), skin = mat('#8a4fd0', { shiny: 1 }), cup = mat('#f0b8ff'), glass = open ? mat('#fff0a8', { glow: 4 }) : mat('#24486a', { shiny: 2 });
  const tentacle = (pts) => { m.chain(skin, pts); pts.forEach(([x, y, z, r], i) => { const n = pts[i + 1]; if (n) for (const k of [0.15, 0.65]) m.ball(cup, x + (n[0] - x) * k, y - r * 0.86, z + (n[2] - z) * k, (r + (n[3] - r) * k) * 0.44); }); };
  // Il pallone di ottone, con le fasce chiodate; davanti è spianato.
  m.ball(brass, 0, 12, 57, 66, 40, 57, { cut: [[0, -1, 0, 24]], tex: (x, y, z, f) => { const b = Math.abs(Math.abs(z) - 31); return b < 4.6 ? (b < 1.6 && every(Math.atan2(y, x) * 63 + x * 0.2, 11, 3.4) ? bright : teal) : f < 0 && every(Math.atan2(y, x) * 63, 26, 1) ? -2 : 0; } });
  // La torretta col boccaporto e il periscopio.
  m.cyl(teal, 6, 6, 112, 22, 12, { tex: (x, y, z) => (every(Math.atan2(y, x) * 22, 9, 2) && Math.abs(z) < 2 ? bright : 0) }); m.cyl(brass, 6, 6, 119, 25, 4); m.ball(brass, 6, 6, 120, 17, 14, 7, { cut: [[0, 0, -1, 0]] });
  m.chain(brass, [[-19, 4, 104, 4.2], [-19, 4, 122, 4.2], [-30, -2, 123, 4.6]]); m.cyl(bright, -34, -3, 123, 6, 5, { axis: 'x' }); m.ball(glass, -37.4, -5, 123, 2, 4.4, 4);
  // Le zampe con le piastre.
  m.pair((s) => { m.chain(teal, [[s * 40, 0, 26, 5], [s * 56, -8, 5, 4]]); m.box(brass, s * 58, -9, 3, 24, 18, 6, { b: 2 }); });
  // Il portello tondo: chiuso col volantino, aperto e accostato di lato.
  const dz = 30, R = 25;
  inside(m, round(dz, R, 3), open, '#ffc45a', -15);
  if (open) {
    m.pair((k) => m.chain(wood('#8a5230'), [[9 + k * 6.4, -16.6, 5, 1.3], [9 + k * 6.4, -16.6, 49, 1.3]])); for (let z = 13; z < 50; z += 8) m.chain(wood('#8a5230'), [[2.6, -16.8, z, 1], [15.4, -16.8, z, 1]]);
    m.box(wood('#a8683c'), -9, -19, 11, 24, 5, 13, { b: 1, tex: (x) => (Math.abs(Math.abs(x) - 7) < 1.6 ? bright : 0) }); m.box(teal, -9, -20, 18.6, 25, 5, 4, { b: 1.6 }); m.ball(bright, -9, -23, 14, 2.4);
    m.chain(dark(), [[-8, -17, 54, 0.7], [-8, -17, 44, 0.7]]); m.ball(mat('#ffffff', { glow: 5 }), -8, -18, 40, 4.4);
    m.ball(brass, -34, -26, dz, 8, 5, 24, { tex: (x, y, z) => (Math.abs(x) < 1.2 ? -2 : 0) }); m.ball(glass, -36, -31, dz, 3, 2, 8);
  } else {
    m.cyl(teal, 0, -17, dz, R, 3, { axis: 'y' }); ring(m, bright, 0, -19, dz, R - 4.6, 1.4, { n: 24 });
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + 0.3; m.ball(bright, Math.cos(a) * (R - 9), -20, dz + Math.sin(a) * (R - 9), 1.8); }
    ring(m, steel(), 0, -22, dz, 11, 2.4, { n: 16 }); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + 0.5; m.chain(steel(), [[-Math.cos(a) * 11, -22, dz - Math.sin(a) * 11, 1.5], [Math.cos(a) * 11, -22, dz + Math.sin(a) * 11, 1.5]]); }
  }
  const hatch = round(dz, R + 3, 2);
  m.chain(bright, hatch.map(([x, z]) => [x, -18, z, 4.2]));
  for (let i = 1; i < hatch.length; i += 2) m.ball(dark(), hatch[i][0], -23, hatch[i][1], 1.2);
  frame(m, won, '#b87c24', 82, 36, -16);
  for (const [x, z] of [[-21.5, 61], [21.5, 61], [-21.5, 103], [21.5, 103]]) m.ball(dark(), x, -22, z, 1.3);
  // Due oblò ai lati.
  m.pair((s) => { m.cyl(brass, s * 41, -13, 60, 12.6, 6, { axis: 'y' }); ring(m, bright, s * 41, -17, 60, 10.6, 2.2, { n: 14 }); m.cyl(glass, s * 41, -16, 60, 9, 2, { axis: 'y' }); m.ball(mat('#ffffff', { glow: 4 }), s * 41 - 3.4, -19, 63.6, 1.6, 0.8, 2.2); });
  // I tentacoli: due salgono dalla sabbia, uno esce dal boccaporto.
  tentacle([[46, -2, 2, 10], [70, -10, 8, 9.2], [80, -10, 30, 8], [76, -8, 52, 6.6], [78, -8, 74, 5.4], [90, -8, 87, 4.4], [101, -8, 82, 3.4], [100, -8, 72, 2.6], [93, -8, 72, 1.8]]);
  tentacle([[-46, -2, 2, 10], [-72, -10, 7, 9], [-84, -10, 24, 7.6], [-80, -8, 44, 6.4], [-72, -8, 58, 5.4], [-76, -8, 76, 4.4], [-87, -8, 80, 3.2], [-92, -8, 72, 2.4], [-87, -8, 68, 1.6]]);
  tentacle([[12, 2, 119, 6.4], [30, -6, 123, 5.6], [46, -8, 119, 4.6], [52, -10, 109, 4], [60, -10, 103, 3], [65, -10, 108, 2], [62, -10, 112, 1.4]]);
  // La sabbia, una stella di mare, una conchiglia e le bolle.
  m.ball(mat('#e8c886'), 0, -6, 0, 88, 26, 5, { tex: grain(3, 0.14, 2) });
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 + Math.PI / 2; m.chain(mat('#ff7a4a', { shiny: 1 }), [[46, -30, 9, 3.6], [46 + Math.cos(a) * 10, -30, 9 + Math.sin(a) * 9, 1.4]]); }
  m.ball(mat('#ffd9e0', { shiny: 1 }), -42, -30, 5, 10, 6, 8, { tex: (x, y, z) => (Math.abs(Math.sin(Math.atan2(x, z + 6) * 8)) < 0.3 ? -2 : 0) });
  return { m, z: 82, size: 36, sign: { x: 30, z: 101, q: 5, lock: 30 } };
}

/** Il finale, sul piazzale del prato: la fortezza di tronchi di Brunone. Le orecchie, la corona, gli stendardi e il miele. `keys`: quante serrature sono accese. */
function fortezza({ open, won, keys = 0 }) {
  const m = new Model(), bark = mat('#9a5f34'), bark2 = mat('#84502c'), cut = mat('#e6bd82'), green = mat('#2f9e6b'), deep = mat('#1f6e50'), tan = mat('#e6c79a'), stone = mat('#a8a4ae'), trim = gold();
  const grow = grain(2.6, 0.16, 0.5, 3), rings = (x, y, z) => { const r = Math.hypot(x, y, z); return Math.abs(r - 2.6) < 0.8 ? -2 : 0; };
  /** Tronco coricato, con le teste chiare segnate dagli anelli. */
  const log = (x0, x1, y, z, r, i) => { m.cyl(i % 2 ? bark : bark2, (x0 + x1) / 2, y, z, r, x1 - x0, { axis: 'x', tex: grow }); for (const x of [x0, x1]) { m.cyl(cut, x, y - r - 0.4, z, r * 0.96, 3, { axis: 'y', tex: (a, b) => (Math.abs(Math.hypot(a, b) - r * 0.5) < 0.9 ? -2 : Math.hypot(a, b) < 1.2 ? -2 : 0) }); } };
  // Le mura basse, fino alle palizzate estreme.
  m.pair((s) => { for (let i = 0; i < 3; i++) { const x = s * (87 + i * 10), h = 50 - (i % 2) * 7; m.cyl(i % 2 ? bark : bark2, x, 12, h / 2, 5.4, h, { tex: grow }); m.cone(cut, x, 12, h + 5, 5.4, 11); } m.box(dark(), s * 97, 5, 30, 30, 3, 5, { b: 1 }); });
  // Il corpo centrale a tronchi.
  for (let i = 0; i < 6; i++) log(-58, 58, 6, 6 + i * 11.4, 6.2, i);
  m.box(bark2, 0, 18, 66, 100, 18, 20, { tex: grow });
  // La torre di mezzo: un muso d'orso di tronchi, con le orecchie tonde.
  m.box(bark2, 0, 18, 90, 74, 20, 52, { b: 2, tex: (x, y, z) => (every(x + 203, 11, 1.6) ? -2 : grow(x, y, z)) });
  m.pair((s) => { m.cyl(bark, s * 35, 10, 109, 19, 10, { axis: 'y', tex: grain(2, 0.2) }); m.cyl(tan, s * 35.4, 3.6, 109.6, 11, 4, { axis: 'y' }); m.ball(mat('#d99a7a'), s * 35.4, 1.6, 108, 6, 2, 6); });
  log(-56, 56, 2, 66, 5, 0);
  // La corona.
  m.box(trim, 0, -4, 114, 40, 12, 8, { b: 1 }); for (const [x, h] of [[-16, 8], [-8, 6], [0, 9.6], [8, 6], [16, 8]]) { m.cone(trim, x, -4, 118 + h / 2, 4.6, h); m.ball(trim, x, -4, 118 + h, 1.9); }
  for (const [x, c] of [[-12, '#4a8ad8'], [0, '#ff4a6a'], [12, '#4a8ad8']]) m.ball(mat(c, { shiny: 2 }), x, -11, 114, 2.8, 2, 2.8);
  // Le torri laterali, coi tetti verdi e gli stendardi con l'impronta.
  m.pair((s) => {
    m.cyl(bark, s * 68, 2, 39, 19, 78, { tex: (x, y, z) => (every(Math.atan2(y, x) * 19, 8.6, 1.6) ? -2 : grow(x, y, z)) });
    for (const z of [8, 68]) m.cyl(dark(), s * 68, 2, z, 20, 4);
    m.cyl(cut, s * 68, 2, 80, 23, 6, { r2: 24 }); m.cone(green, s * 68, 2, 99, 26, 33, { tex: (x, y, z) => (every(z + 60, 7, 1.3) ? -2 : 0) });
    m.cyl(dark(), s * 68, 2, 118, 1.4, 14); m.prism(trim, s * 68 + 6 * s, 2, 122, [[-6, -4], [6, 0], [-6, 4]].map(([x, z]) => [s * x, z]), 2);
    m.box(trim, s * 68, -20, 63, 29, 3, 3.6, { b: 0.8 });
    m.prism(deep, s * 68, -19, 46, [[-12, 16], [12, 16], [12, -17], [0, -25], [-12, -17]], 2);
    m.prism(green, s * 68, -20, 46, [[-9.6, 14], [9.6, 14], [9.6, -15], [0, -21], [-9.6, -15]], 2);
    m.ball(trim, s * 68, -22, 42, 6.4, 1.4, 5.4); for (const [x, z] of [[-7.4, 49], [-2.6, 53], [2.6, 53], [7.4, 49]]) m.ball(trim, s * 68 + x, -22, z, 2.3, 1.4, 2.9);
  });
  // L'ingresso: arco di pietra; dentro il trono di miele, chiuso il portone di tronchi ferrati.
  const jaw = [[-30, 0], [30, 0], [30, 27], [22, 39], [9, 44], [-9, 44], [-22, 39], [-30, 27]];
  inside(m, jaw, open, '#ffd27a', -4);
  if (open) {
    m.box(mat('#d8402e'), 0, -11, 3, 52, 6, 6, { tex: (x) => (Math.abs(Math.abs(x) - 20) < 2 ? trim : 0) });
    m.box(mat('#7a3a8c', { shiny: 1 }), 0, -6, 23, 30, 3, 26, { b: 7 }); m.pair((s) => { m.ball(mat('#7a3a8c', { shiny: 1 }), s * 10, -7, 34, 6.4, 2, 6.4); m.ball(mat('#e6a0c0'), s * 10, -9, 34.4, 3, 1.4, 3); }); m.box(mat('#a04cae'), 0, -9, 13, 30, 6, 9, { b: 2.4 }); m.pair((s) => { m.box(trim, s * 18, -9, 12, 7, 8, 18, { b: 2 }); m.ball(trim, s * 18, -10, 23, 4.4); });
    pot(m, 0, -13, 6.4);
  } else {
    for (let i = -3; i <= 3; i++) { const x = i * 8.4, h = 44 - Math.max(0, Math.abs(x) - 8) * 0.7; m.cyl(i % 2 ? wood('#6e4226') : wood('#5c3820'), x, -7, h / 2, 4.4, h, { tex: grow }); }
    for (const z of [9, 31]) m.box(mat('#4a4658', { shiny: 2 }), 0, -12.6, z, 60, 2, 5.4, { b: 1, tex: (x) => (every(x + 204.2, 8.4, 2) ? 2 : 0) });
  }
  const way = [[-34, 0], [-34, 28], [-25, 42], [-10, 48], [10, 48], [25, 42], [34, 28], [34, 0]];
  m.chain(stone, way.map(([x, z]) => [x, -9, z, 5]), { tex: grain(4, 0.24) });
  // Tre serrature sopra all'arco: una chiave, una luce.
  for (let i = -1; i <= 1; i++) { const on = i + 1 < keys, x = i * 19, z = 55 - Math.abs(i) * 4; m.cyl(on ? trim : mat('#6a6480', { shiny: 1 }), x, -16, z, 7.6, 5, { axis: 'y' }); const hole = on ? mat('#fff3b0', { glow: 4 }) : mat('#1c1828'); m.ball(hole, x, -19, z + 1.6, 2.7, 1.2, 2.7); m.box(hole, x, -19, z - 2.4, 2.4, 1.6, 5.4); }
  frame(m, won, '#5c3820', 87, 36, -8);
  // Ai piedi i vasi di miele e i favi.
  const comb = (x, y, z, r) => { m.prism(mat('#ffb21e', { shiny: 1, glow: 1 }), x, y, z, Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * r, Math.sin(i * Math.PI / 3) * r]), 4); m.prism(mat('#c97a12'), x, y - 2.4, z, Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * r * 0.55, Math.sin(i * Math.PI / 3) * r * 0.55]), 2); };
  m.pair((s) => { for (const [x, z] of [[43, 33], [43, 45], [53.4, 39]]) comb(s * x, -9, z, 6.8); pot(m, s * 48, -24, 10); pot(m, s * 91, -16, 7.6); pot(m, s * 106, -12, 5.6); });
  return { m, z: 87, size: 36, sign: { x: 30, z: 106, q: 5, lock: 22 } };
}

/** Le tane per id del rivale: ({open, won, keys}) → { m: il modello, z, size: altezza del centro e lato del ritratto, sign: dove va il segno dello stato {x, z, q: pixel per punto, lock: altezza del lucchetto} }. */
export const DENS = { rana: stagno, drago: fucina, polpo: batiscafo, orso: fortezza };
