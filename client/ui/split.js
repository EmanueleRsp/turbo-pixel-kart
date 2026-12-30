// Divisione dello schermo tra i giocatori locali: riquadri e linee che li separano.
import { C, W, H, rect } from './kit.js';

const HW = W / 2, HH = H / 2;

/** Riquadri per `n` giocatori; in tre avanza il quarto, che mostra mappa e classifica. */
export function areasFor(n) {
  if (n <= 1) return [{ x: 0, y: 0, w: W, h: H }];
  if (n === 2) return [{ x: 0, y: 0, w: W, h: HH }, { x: 0, y: HH, w: W, h: HH }];
  return [0, 1, 2, 3].slice(0, n).map((i) => ({ x: (i % 2) * HW, y: (i >> 1) * HH, w: HW, h: HH }));
}
/** Lo stesso su più schermi: un giocatore a testa finché bastano, poi i primi schermi ne prendono uno in più. `screen`: 0 è il principale. */
export function areasOn(n, screens = 1) {
  const s = Math.max(1, Math.min(n, screens));
  return Array.from({ length: s }, (_, i) => areasFor(Math.floor(n / s) + (i < n % s ? 1 : 0)).map((a) => ({ ...a, screen: i }))).flat();
}
export const SPARE = Object.freeze({ x: HW, y: HH, w: HW, h: HH });

/** Binario scuro con un filo chiaro al centro e, negli incroci, un bullone. */
export function drawDividers(ctx, n) {
  if (n < 2) return;
  const quad = n > 2;
  rect(ctx, 0, HH - 2, W, 4, C.ink);
  if (quad) rect(ctx, HW - 2, 0, 4, H, C.ink);
  rect(ctx, 0, HH - 1, W, 1, C.violet); rect(ctx, 0, HH, W, 1, C.plum);
  if (!quad) return;
  rect(ctx, HW - 1, 0, 1, H, C.violet); rect(ctx, HW, 0, 1, H, C.plum);
  rect(ctx, HW - 5, HH - 5, 10, 10, C.ink); rect(ctx, HW - 4, HH - 4, 8, 8, C.violet);
  rect(ctx, HW - 4, HH - 4, 8, 1, C.lilac); rect(ctx, HW - 2, HH - 2, 4, 4, C.yellow); rect(ctx, HW - 2, HH + 1, 4, 1, C.amber);
}
