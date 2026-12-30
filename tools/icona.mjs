// L'icona del gioco, nella scheda del browser e sulla schermata del telefono: un pezzo del titolo sulla targa viola, tra due file di scacchi.
// uso: node tools/icona.mjs    riscrive client/icona-*.png. Il segno al centro è di ogni gioco: icona-own.mjs.
import '../test/art/loader.mjs';
import { writePng } from '../test/art/png.js';
import { BANDS, SIDE, SIGN } from './icona-own.mjs';
const { bmp, get, hex, rect, set } = await import('../client/art/pix.js');

const DARK = '#150f2b', PLATE = '#3d2d70', LIGHT = '#fffbe0', CHECKS = ['#2c2350', '#fff1d6'].map(hex);

/** `size` è il lato in punti; `c` quello di uno scacco; `cut` lo smusso degli angoli, 0 per il telefono che li arrotonda da sé. */
function icon(size, sign, c, cut) {
  const b = bmp(size, size), edge = cut ? 1 : 0, w = sign[0].length, x0 = (size - w) >> 1, y0 = (size - sign.length) >> 1, on = (x, y) => sign[y - y0]?.[x - x0] === '#';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = Math.min(x, size - 1 - x), v = Math.min(y, size - 1 - y);
    if (u + v >= cut) set(b, x, y, hex(edge && (!u || !v || u + v === cut) ? DARK : PLATE));
  }
  for (const top of [edge, size - edge - 2 * c]) for (let y = 0; y < 2 * c; y++) for (let x = edge; x < size - edge; x++) if (get(b, x, top + y) === hex(PLATE)) set(b, x, top + y, CHECKS[(Math.floor(x / c) + Math.floor(y / c)) & 1]);
  // Il segno: contorno, spessore, poi le fasce di colore con un filo di luce in cima, come le lettere del titolo.
  const each = (f) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (on(x, y)) f(x, y); };
  each((x, y) => rect(b, x - 1, y - 1, 3, SIDE ? 4 : 3, DARK));
  if (SIDE) each((x, y) => set(b, x, y + 1, hex(SIDE)));
  each((x, y) => set(b, x, y, hex(on(x, y - 1) ? BANDS[Math.floor((y - y0) / sign.length * BANDS.length)] : LIGHT)));
  return b;
}

const file = (n) => new URL(`../client/icona-${n}.png`, import.meta.url).pathname;
writePng(file(16), icon(16, SIGN[16], 1, 2));
writePng(file(32), icon(32, SIGN[32], 2, 4));
writePng(file(180), icon(36, SIGN[32], 2, 0), 5);
