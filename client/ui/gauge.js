// Il tachimetro di una cilindrata: nella scelta e nelle schede che la spiegano.
import { C, rect, chip } from './kit.js';

/** Dove sta la lancetta, da 0 a 1, e di che colore è l'arco. */
export const NEEDLE = Object.freeze({ 50: 0.12, 100: 0.38, 150: 0.66, 200: 0.97, specchio: 0.66 });
export const TINT = Object.freeze({ 50: C.green, 100: C.blue, 150: C.orange, 200: C.red, specchio: C.pink });

export function drawGauge(ctx, cx, cy, v, color) {
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI * (1 + i / 24), on = i / 24 <= v;
    for (let r = 25; r < 31; r++) rect(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2, on ? color : C.violet);
  }
  const a = Math.PI * (1 + v);
  for (let r = 0; r < 22; r++) rect(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2, C.cream);
  chip(ctx, cx - 3, cy - 3, 8, 8, C.red, 2);
}
