// Medaglie e titoli: gli stessi segni nella prova a tempo, nei risultati, nel Passaporto e nella scheda degli altri.
import { medalTimes, MASTER } from '/shared/progress/medals.js';
import { titleName } from '/shared/progress/feats.js';
import { fmtTime } from '../game/format.js';
import { C, rect, chip, fitText } from './kit.js';

/** Colori dal bronzo al maestro: disco, luce, nastro. */
export const MEDAL_COLORS = Object.freeze([['#d9834a', '#f3b98a', '#4a9bff'], ['#b9c4d6', '#f4f8ff', '#e8354a'], ['#ffc52e', '#fff0a0', '#4a9bff'], ['#b06cf5', '#ecd2ff', '#ffd23e']]);
const DISC = ['..####..', '.######.', '########', '########', '########', '########', '.######.', '..####..'];

/** Medaglia 10×13 in (x, y); `on` falso: il posto vuoto di quella che manca. */
export function drawMedal(ctx, x, y, grade, on = true) {
  const [body, light, ribbon] = MEDAL_COLORS[grade - 1];
  x = Math.round(x); y = Math.round(y);
  rect(ctx, x + 1, y, 3, 5, on ? ribbon : C.plum); rect(ctx, x + 6, y, 3, 5, on ? C.cream : C.plum);
  chip(ctx, x, y + 3, 10, 10, C.ink, 3);
  DISC.forEach((row, j) => { for (let i = 0; i < 8; i++) if (row[i] === '#') rect(ctx, x + 1 + i, y + 4 + j, 1, 1, on ? body : C.plum); });
  if (!on) return;
  rect(ctx, x + 3, y + 5, 3, 1, light); rect(ctx, x + 2, y + 6, 1, 3, light);
  // Il maestro si riconosce anche senza colori: ha una stella al centro.
  if (grade === MASTER) { rect(ctx, x + 4, y + 6, 2, 5, C.white); rect(ctx, x + 3, y + 7, 4, 2, C.white); }
}

/** Le quattro medaglie di una pista col loro tempo, su una riga larga `w`; accese quelle già prese. */
export function drawMedals(ctx, art, trackId, grade, x, y, w) {
  const step = w / MASTER;
  medalTimes(trackId).forEach((ticks, i) => {
    const on = grade > i, mx = Math.round(x + i * step);
    drawMedal(ctx, mx, y, i + 1, on);
    art.text(ctx, fmtTime(ticks), mx + 13, y + 3, { color: on ? C.cream : C.lilac, shadow: null, font: 'small' });
  });
}

/** Il titolo accanto a un nome, accorciato a `w`; se non ci sta nemmeno in parte non si scrive. */
export function drawTitle(ctx, art, id, x, y, color, w) {
  const text = titleName(id);
  if (text && w >= 24) art.text(ctx, fitText(art, text, w, { font: 'small' }), x, y, { color, shadow: null, font: 'small' });
}
