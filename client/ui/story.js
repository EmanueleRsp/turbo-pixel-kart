// La storia dell'Avventura in una striscia: gare, boss, chiave, boss finale. Un simbolo e poche parole per passo, così lo scopo si vede invece di leggerlo.
import { CUPS, LANDS, FINAL_NAME } from '/shared/constants.js';
import { C, chip, rect } from './kit.js';
import { prizeIcon } from './prize-icons.js';

const small = { shadow: null, font: 'small' };
/** I passi: [simbolo, colore, due righe]. */
const STEPS = [
  ['trofeo', C.yellow, `Vinci ${CUPS[0].tracks.length} gare`, 'in un mondo'], ['boss', C.red, 'Batti il boss', 'in un duello'],
  ['chiave', C.orange, 'La chiave apre', 'il mondo dopo'], ['finale', '#ff9a4a', `Con ${LANDS.length} chiavi sfidi`, `${FINAL_NAME} nel Mondo 1`],
];

/** Il segno del boss, 20×18. */
export function bossSign(ctx, art, x, y, on = true) {
  chip(ctx, x - 1, y, 20, 18, C.ink, 3); chip(ctx, x, y + 1, 18, 16, on ? C.red : '#5a5278', 2);
  art.text(ctx, 'VS', x + 9, y + 4, { ...small, color: on ? C.white : '#a79fc8', align: 'center' });
}
/** Freccia verso destra, da `x` lunga `w`, col centro in `y`. */
export function arrow(ctx, x, y, w, color) { rect(ctx, x, y - 1, w - 4, 2, color); for (let i = 0; i < 5; i++) rect(ctx, x + w - 5 + i, y - 5 + i, 1, 10 - i * 2, color); }

/** La striscia, larga `w` e alta 20. `shown`: quanti passi si vedono già. */
export function drawStory(ctx, art, x0, y, w, shown = STEPS.length) {
  const wide = STEPS.map(([, , ...lines]) => 23 + Math.max(...lines.map((l) => Math.ceil(art.measure(l, small))))), gap = (w - wide.reduce((a, b) => a + b, 0)) / (STEPS.length - 1);
  let x = x0;
  STEPS.slice(0, shown).forEach(([kind, color, a, b], i) => {
    if (i) arrow(ctx, Math.round(x - gap / 2 - 7), y + 9, 14, C.yellow);
    if (kind === 'boss') bossSign(ctx, art, x, y);
    else { ctx.save(); ctx.translate(x, y); ctx.scale(2, 2); prizeIcon(ctx, kind, 0, 0, { color }); ctx.restore(); }
    art.text(ctx, a, x + 23, y, { ...small, color: C.cream }); art.text(ctx, b, x + 23, y + 10, { ...small, color: C.sand });
    x = Math.round(x + wide[i] + gap);
  });
}
