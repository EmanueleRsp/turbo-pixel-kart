// I premi del Grande Giro in grande, per la scena in cui si ritirano: solidi che girano su sé stessi, un fotogramma per angolo.
import { Model, bake, mat, render, FRONT_LIGHT } from './solid.js';
import { hex, shade, trim } from './pix.js';
import { star } from './objects.js';

export const PRIZE_FRAMES = 24;
const W = 128, H = 150, PPU = 1.7;
const facet = (n, lo = -0.5, hi = 0.3) => (x, y) => { const v = Math.sin(Math.atan2(y, x) * n); return v > hi ? 1 : v < lo ? -1 : 0; };
const wood = () => mat('#4a3050', { shiny: 1 });

const KINDS = {
  trofeo(m, color) {
    const g = mat(color, { shiny: 2 }), dark = mat(shade(hex(color), -0.34));
    m.box(wood(), 0, 0, 5, 34, 30, 10, { b: 2 }); m.box(g, 0, -15.4, 5, 18, 1, 5, { b: 0.4 }); m.box(g, 0, 15.4, 5, 18, 1, 5, { b: 0.4 });
    m.cyl(g, 0, 0, 12, 11, 4, { r2: 7 }); m.cyl(g, 0, 0, 19, 3.4, 12); m.ball(g, 0, 0, 21, 5.6, 5.6, 3.4);
    m.ball(g, 0, 0, 47, 19, 19, 23, { cut: [[0, 0, 1, 0.6]] }); m.cyl(g, 0, 0, 48, 20.6, 3.8); m.cyl(dark, 0, 0, 49.4, 17.6, 1.4);
    m.pair((s) => { const pts = []; for (let i = 0; i <= 12; i++) { const a = -1.5 + i * 0.27; pts.push([s * (17.6 + Math.cos(a) * 11.4), 0, 38 + Math.sin(a) * 9.6, 2.3]); } m.chain(g, pts); });
    m.pair((s) => star(m, '#fff6cc', 0, s * 18.4, 36, 8.4, 3.8, 2.2, { glow: 2 }));
  },
  reliquia(m, color) {
    const g = mat(color, { shiny: 2 }), glass = mat('#bfe6f6', { shiny: 1, glow: 1 }), sand = mat(shade(hex(color), 0.12), { glow: 1 });
    for (const z of [4, 66]) { m.cyl(g, 0, 0, z, 21, 7, { r2: 21 }); m.cyl(mat(shade(hex(color), -0.3)), 0, 0, z + (z < 30 ? 4 : -4), 18, 1.6); }
    // Vetro sopra e sotto, con la sabbia già mezza scesa: la fascia piena cambia materiale secondo l'altezza.
    m.cyl(glass, 0, 0, 20, 15, 26, { r2: 2.6, tex: (x, y, z) => (z < -1 ? sand : facet(3)(x, y)) });
    m.cyl(glass, 0, 0, 50, 2.6, 26, { r2: 15, tex: (x, y, z) => (z < 3 ? sand : facet(3)(x, y)) });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4, x = Math.cos(a) * 18, y = Math.sin(a) * 18; m.cyl(g, x, y, 35, 2, 56); m.ball(g, x, y, 35, 3.2); }
  },
  gettone(m, color) {
    const g = mat(color, { shiny: 1, glow: 2 }), rim = mat(shade(hex(color), 0.16), { shiny: 2 }), t = mat('#1d1433');
    m.cyl(rim, 0, 0, 36, 30, 9, { axis: 'y', tex: (x, y) => (Math.hypot(x, y) > 29.4 && Math.sin(Math.atan2(y, x) * 18) > 0.2 ? -2 : 0) }); m.cyl(g, 0, 0, 36, 24.6, 10.6, { axis: 'y' });
    // La T sta su tutte e due le facce: in gara si raccolgono T, P e K.
    m.pair((s) => { m.box(t, 0, s * 5.8, 46, 27, 1.6, 7.4, { b: 0.6 }); m.box(t, 0, s * 5.8, 33, 8, 1.6, 26, { b: 0.6 }); });
  },
  chiave(m, color) {
    const g = mat(color, { shiny: 2 }), pts = [];
    for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2; pts.push([Math.cos(a) * 13, 0, 58 + Math.sin(a) * 13, 4.6]); }
    m.chain(g, pts); m.cyl(g, 0, 0, 24, 4.2, 44); m.cyl(g, 0, 0, 43, 7, 5); m.cyl(g, 0, 0, 36, 5.6, 3);
    m.box(g, 9, 0, 6, 15, 6.4, 7, { b: 1.2 }); m.box(g, 7.4, 0, 17, 12, 6.4, 6, { b: 1.2 }); m.ball(g, 0, 0, 2.4, 4.6);
    star(m, '#fff6cc', 0, 0, 58, 7.4, 3.4, 3, { glow: 2 });
  },
  gemma(m, color) {
    const g = mat(color, { shiny: 1, glow: 1 }), top = mat(shade(hex(color), 0.2), { shiny: 2, glow: 2 });
    m.cyl(g, 0, 0, 22, 0.6, 42, { r2: 31, tex: facet(5, -0.2, 0.45) }); m.cyl(g, 0, 0, 44, 31, 3, { tex: facet(10) });
    m.cyl(top, 0, 0, 51, 31, 12, { r2: 19, tex: facet(5, -0.45, 0.2) }); m.cyl(mat('#ffffff', { glow: 3 }), 0, 0, 57.4, 14, 1);
  },
};
export const hasPrize = (kind) => !!KINDS[kind];

/** Fotogramma `i` (0..PRIZE_FRAMES-1) di un premio; i piedi stanno al centro in basso. */
export function prizeFrame(kind, color, i) {
  const m = new Model(); KINDS[kind](m, color);
  const sp = render(bake(m), { w: W, h: H, ax: W / 2, ay: H - 14, ppu: PPU, yaw: (i / PRIZE_FRAMES) * 360, pitch: 14, edge: 2.8, light: FRONT_LIGHT });
  return trim({ ...sp, ax: W / 2, ay: H - 14, ppu: PPU });
}
