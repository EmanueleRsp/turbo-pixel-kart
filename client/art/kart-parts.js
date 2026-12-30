// Pezzi comuni a tutti i kart: gomme, sterzo, marmitte, fanali.
// Gruppi del modello: 'body' (cassa), 'wfl'/'wfr' (ruote anteriori sterzanti), 'wr' (posteriori).
import { mat } from './solid.js';

export const tyre = () => mat('#3a3846', { contrast: 0.8 });
export const steel = () => mat('#aab4c4', { shiny: 2 });
export const dark = () => mat('#4a4c5e', { shiny: 1 });
export const GOLD = '#f4c33c';

/** Ruota con spalla arrotondata, cerchio e mozzo. knob = tasselli da fuoristrada. */
export function wheel(m, g, x, y, r, w, hub, knob = 0) {
  const s = Math.sign(x) || 1;
  m.group(g);
  const tread = (px, py, pz) => (Math.abs(px) < w * 0.36 && Math.sin(Math.atan2(pz, py) * (knob ? 8 : 11)) > (knob ? 0.1 : 0.45) ? (knob ? 1 : -1) : 0);
  m.ball(tyre(), x, y, r, w * 0.86, r, r, { cut: [[1, 0, 0, w / 2], [-1, 0, 0, w / 2]], tex: tread });
  if (knob) for (let i = 0; i < 9; i++) { const a = i * 40 * Math.PI / 180; m.box(tyre(), x, y + Math.cos(a) * r, r + Math.sin(a) * r, w * 0.95, 1.5, 1.5, { rot: [i * 40, 0, 0], b: 0.2 }); }
  for (const k of [s, -s]) {
    m.cyl(hub, x + k * w * 0.42, y, r, r * 0.6, w * 0.24, { axis: 'x', tex: (lx, ly) => (lx * lx + ly * ly > r * r * 0.09 && Math.cos(Math.atan2(ly, lx) * 5) < -0.35 ? -2 : 0) });
    m.cyl(dark(), x + k * w * 0.5, y, r, r * 0.2, w * 0.22, { axis: 'x' });
  }
  m.group('body');
}
export function steering(m, y, z, tilt = -35) {
  m.group('body');
  m.cyl(dark(), 0, y + 1.6, z - 1.6, 0.6, 5, { rot: [tilt + 20, 0, 0] });
  m.cyl(mat('#33313f'), 0, y, z, 3.5, 0.9, { rot: [tilt, 0, 0] });
  m.cyl(mat(GOLD), 0, y - 0.3, z + 0.4, 1.3, 0.8, { rot: [tilt, 0, 0] });
}
export const exhaust = (m, x, y, z, r = 1.5, l = 4, up = 14) => {
  m.cyl(steel(), x, y, z, r * 0.9, l, { rot: [up, 0, 0], axis: 'y', r2: r * 0.8 });
  m.cyl(steel(), x, y - l * 0.52, z - l * 0.12, r * 1.15, 1, { rot: [up, 0, 0], axis: 'y', tex: (a, b, c, f) => (f >= 0 && a * a + b * b < r * r * 0.72 ? mat('#1d1822') : 0) });
};
export const lamp = (m, x, y, z, r, col, back) => m.ball(mat(col, { glow: 3, shiny: 1 }), x, y, z, r, r * 0.6, r, { cut: back ? [[0, 1, 0, 0.1]] : undefined });
