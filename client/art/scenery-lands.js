// Cose che stanno solo nelle terre: ciò che si travolge e ciò che si guarda.
import { mat } from './solid.js';
import { hash2 } from './pix.js';

const TAU = Math.PI * 2, GOLD = '#ffc933';
const dark = () => mat('#35343f', { shiny: 1 }), steel = () => mat('#a4aebf', { shiny: 2 }), white = () => mat('#fbf6ea', { shiny: 1 });
const grain = (c, k) => (x, y, z) => { const h = hash2(Math.floor(x / c), Math.floor(z / c), Math.floor(y / c)); return h < k ? -1 : h > 1 - k * 0.6 ? 1 : 0; };
const flutes = (n) => (x, y) => (Math.sin(Math.atan2(y, x) * n) < -0.4 ? -1 : 0);

export const LANDS = {
  // Pesce che zampilla in cima a due vasche.
  fontana: { ppu: 1.25, pitch: 16, build(m) {
    const s = mat('#d4c8b4'), d = mat('#b0a490'), w = mat('#58b8ec', { glow: 1, shiny: 1 }), f = mat('#e8f8ff', { glow: 2 }), t = grain(3, 0.12);
    m.cyl(d, 0, 0, 5, 50, 10, { r2: 48, tex: t }); m.cyl(s, 0, 0, 12, 48, 6, { tex: t }); m.cyl(w, 0, 0, 15, 43, 1.4, { tex: (x, y) => (Math.sin(Math.hypot(x, y) * 0.7) > 0.7 ? 1 : 0) });
    m.cyl(s, 0, 0, 32, 8, 36, { r2: 6, tex: flutes(8) }); m.cyl(d, 0, 0, 49, 12, 6, { r2: 25 }); m.cyl(s, 0, 0, 53, 26, 3, { tex: t }); m.cyl(w, 0, 0, 55, 22, 1.2);
    m.cyl(s, 0, 0, 62, 5, 14, { tex: flutes(6) });
    m.ball(mat('#ff9a3c', { shiny: 1 }), 0, 0, 78, 8, 7, 11, { rot: [-18, 0, 0], tex: (x, y, z) => (Math.abs((z + 20) % 5) < 1 ? -1 : 0) }); m.prism(mat('#ffb85a'), 0, 4, 66, [[-9, -5], [9, -5], [4, 5], [-4, 5]], 2); m.pair((k) => { m.ball(white(), k * 4.6, -4.6, 82, 2.4); m.ball(dark(), k * 5, -6.6, 82.4, 1.2); });
    m.chain(f, [[0, -2, 90, 2.2], [0, -2, 100, 1.8], [0, -2, 105, 2.6]]);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3, c = Math.cos(a), q = Math.sin(a); m.chain(f, [[c * 2, q * 2, 103, 1.6], [c * 9, q * 9, 100, 1.4], [c * 16, q * 16, 84, 1.1], [c * 19, q * 19, 58, 0.9]]); m.chain(f, [[c * 25, q * 25, 55, 1.3], [c * 32, q * 32, 44, 1.2], [c * 36, q * 36, 17, 1]]); }
  } },
  birillo: { ppu: 2.6, build(m) {
    const w = white(), r = mat('#e2323c', { shiny: 1 });
    m.ball(w, 0, 0, 11, 6.6, 6.6, 10, { cut: [[0, 0, -1, 10.4]] }); m.cyl(w, 0, 0, 21, 3.6, 8, { r2: 3 }); m.ball(w, 0, 0, 27, 4.4, 4.4, 5); m.cyl(r, 0, 0, 20, 3.9, 1.6); m.cyl(r, 0, 0, 22.8, 3.7, 1.4); m.cyl(mat('#d4c8b0'), 0, 0, 1, 4.6, 2);
  } },
  palla: { ppu: 2.4, build(m) {
    const cols = ['#ff5a5a', '#fbf6ea', '#4ab0f0', '#fbf6ea', '#ffd23a', '#fbf6ea'].map((c) => mat(c, { shiny: 1 }));
    m.ball(cols[1], 0, 0, 12, 12, 12, 12, { rot: [30, 24, 0], tex: (x, y, z) => (z > 10.6 ? cols[0] : cols[Math.floor(((Math.atan2(y, x) / TAU + 1) * 6)) % 6]) });
  } },
  barile: { ppu: 2.2, build(m) {
    const c = mat('#d8402e', { shiny: 1 }), y = mat('#ffc933'), k = dark();
    m.cyl(c, 0, 0, 14, 10, 28, { tex: (x, q, z) => (Math.abs(z) < 4.4 ? ((((x + z) % 7) + 7) % 7 < 3.5 ? y : k) : 0) }); for (const z of [1, 9, 19, 27]) m.cyl(k, 0, 0, z, 10.6, 1.8); m.cyl(steel(), 0, 0, 28.4, 8.6, 0.8); m.cyl(k, 4, -3, 29, 1.8, 0.8);
  } },
  // Palla di neve e blocco di ghiaccio per la terra fredda, luce al neon che ruzzola per la città.
  pallaneve: { ppu: 2.2, build(m) { m.ball(mat('#f4faff'), 0, 0, 13, 14, 14, 13, { tex: grain(3, 0.16) }); m.ball(mat('#dceaf8'), -8, -8, 5, 5, 5, 4); } },
  cubo: { ppu: 2.2, build(m) {
    m.box(mat('#241e50', { shiny: 1 }), 0, 0, 11, 21, 21, 21, { b: 1.6, tex: (x, y, z, f) => { const a = f < 2 ? x : f < 4 ? y : x, b = f < 2 ? y : z; return Math.max(Math.abs(a), Math.abs(b)) > 8 ? mat('#48e8f8', { glow: 4 }) : Math.abs(Math.abs(a) - Math.abs(b)) < 1 ? mat('#ff5ac0', { glow: 3 }) : 0; } });
  } },
  // Salvagente, forma di formaggio di mare: rotola che è un piacere.
  salvagente: { ppu: 2.2, build(m) {
    const r = mat('#e8483a', { shiny: 1 }), w = white();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, b = ((i + 1) / 16) * TAU; m.chain(i % 4 < 2 ? r : w, [[Math.cos(a) * 10, 0, 15 + Math.sin(a) * 10, 4], [Math.cos(b) * 10, 0, 15 + Math.sin(b) * 10, 4]]); }
  } },
  // Obelisco con una stella: segna il centro delle terre lontane.
  obelisco: { ppu: 1, build(m) {
    const s = mat('#8a78d8'), g = mat(GOLD, { glow: 3, shiny: 1 }), t = grain(4, 0.12);
    m.box(mat('#6a58b8'), 0, 0, 7, 62, 56, 14, { b: 2, tex: t }); m.box(s, 0, 0, 20, 44, 40, 14, { b: 2, tex: t }); m.box(s, 0, 0, 84, 28, 26, 116, { b: 2, tx: 0.5, ty: 0.5, tex: (x, y, z) => (Math.abs(x) < 1.6 && Math.abs(((z + 80) % 20) - 10) < 6 ? g : t(x, y, z)) });
    m.cone(g, 0, 0, 152, 11, 20, { r2: 0.4 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + Math.PI / 2; m.chain(g, [[0, 0, 172, 5], [Math.cos(a) * 17, 0, 172 + Math.sin(a) * 17, 0.8]]); }
  } },
  // Rosa dei venti in pietra, con un ago d'oro.
  meridiana: { ppu: 1.3, pitch: 18, build(m) {
    const s = mat('#c8a87c'), d = mat('#a4845c'), g = mat(GOLD, { shiny: 1, glow: 1 }), t = grain(3, 0.14);
    m.cyl(d, 0, 0, 4, 56, 8, { r2: 53, tex: t }); m.cyl(s, 0, 0, 10, 48, 5, { tex: (x, y, z, f) => { const a = Math.atan2(y, x), r = Math.hypot(x, y); return r > 43 || r < 9 ? -1 : Math.abs(Math.sin(a * 4)) < 0.24 - r * 0.004 ? mat('#c23a34') : t(x, y, z); } });
    m.cyl(s, 0, 0, 26, 9, 30, { r2: 7, tex: flutes(8) }); m.box(d, 0, 0, 43, 22, 20, 5, { b: 1 }); m.ball(g, 0, 0, 52, 7); m.cone(g, 0, 0, 74, 6, 40); m.pair((k) => m.cone(g, k * 15, 0, 53, 4, 22, { rot: [0, k * 90, 0] }));
  } },
  // Rottame di navicella piantato a terra, con una lucina che resiste.
  navicella: { ppu: 1.2, build(m) {
    const w = mat('#e4e2f0', { shiny: 1 }), r = mat('#ff5a7a', { shiny: 1 }), k = dark();
    m.cyl(w, 0, 0, 46, 21, 60, { r2: 15, rot: [0, 16, 0], tex: (x, y, z) => (Math.abs(z + 16) < 3 ? r : Math.abs(((z + 60) % 15) - 7) > 6.4 ? -1 : 0) }); m.cone(r, 13, 0, 91, 15, 34, { rot: [0, 16, 0] }); m.ball(mat('#5ad8ff', { glow: 2, shiny: 1 }), -4, -18, 54, 8, 4, 8); m.cyl(k, -4, -17, 54, 10, 3, { axis: 'y' });
    m.pair((s) => m.prism(r, s * 24 + 6, 0, 16, [[-6, -16], [14 * s, -16], [2, 22]], 4)); m.ball(mat('#54408c'), 4, 0, 2, 44, 24, 9, { tex: grain(4, 0.2) }); m.ball(mat('#ffd23a', { glow: 4 }), 18, 0, 109, 3);
  } },
};
