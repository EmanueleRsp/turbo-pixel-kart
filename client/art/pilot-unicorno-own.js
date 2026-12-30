// Unicorno: bianco, corno dorato a spirale, muso allungato, criniera a ciocche rosa e celesti fin sulla schiena e coda colorata.
import { mat } from './solid.js';
import { shade, hex, mix } from './pix.js';
import { addEyes } from './looks.js';
import { bare, eyes } from './pilot-parts-own.js';

export const unicorno = {
  z: 13, hat: { at: [0, 0, 5.6], k: 0.8, halo: 2.4 },
  neck: [8, 4.4, 5.6, 12.6], shine: { turn: 150, grey: [0.07, 190, -0.04] },
  body(m, [a, b, c]) {
    const f = mat(a), pink = mat(b), blue = mat(c);
    m.ball(f, 0, 0, 3.5, 4.6, 4, 4.8);
    // Zampe anteriori bianche con lo zoccolo piatto in punta.
    const hoof = mat(c, { shiny: 1 });
    m.pair((s) => {
      m.chain(f, [[s * 4.3, 0.6, 6, 1.8], [s * 5.2, 3.8, 4.6, 1.5], [s * 3.4, 6.4, 5.2, 1.4]]);
      m.cyl(hoof, s * 3.3, 7.6, 5.2, 1.75, 2.2, { axis: 'y' });
    });
    // Coda: sale a ciuffo dietro lo schienale e ricade in punta.
    m.chain(pink, [[0.6, -3.8, 1.8, 1.4], [3.6, -8.4, 1.8, 2], [5.6, -10, 5, 2.4], [6.6, -10.4, 8.4, 2], [8.6, -10.4, 9.4, 1.4], [10, -10.2, 7.6, 0.6]]);
    m.chain(blue, [[3.2, -8.8, 1.4, 1.2], [6.8, -10.4, 2.8, 1.7], [8.4, -10.8, 5.6, 1.5], [9.8, -10.6, 4.4, 0.6]]);
  },
  head(m, [a, b, c], look) {
    const f = mat(a), pink = mat(b), blue = mat(c), soft = mat(mix(hex(a), hex(b), 0.3)), gold = mat('#ffc62e', { shiny: 1 });
    m.ball(f, 0, 0, 0, 6.6, 6, 5.8);
    // Muso lungo e stretto, inclinato in basso.
    m.chain(f, [[0, 3, -0.8, 3.9], [0, 6.8, -2.8, 3], [0, 9.4, -4, 2.6]]);
    m.ball(soft, 0, 10, -4.3, 2.8, 2.4, 2.3);
    m.pair((s) => {
      m.ball(mat(shade(hex(b), -0.25)), s * 1.2, 12, -3.7, 0.55, 0.5, 0.65);
      // Col cappello le orecchie si abbassano di lato, sotto la tesa.
      const [x, z, tilt] = bare(look) ? [4.7, 6.5, 26] : [6.5, 1.6, 92];
      m.cone(f, s * x, -0.6, z, 2.1, bare(look) ? 5.6 : 4.4, { flat: 0.6, rot: [0, s * tilt, 0] });
      m.cone(pink, s * x, 0.2, z - 0.2, 1.2, bare(look) ? 3.8 : 2.8, { flat: 0.5, rot: [0, s * tilt, 0] });
    });
    m.chain(mat('#8a4a78'), [[-1.5, 11.2, -5.2, 0.35], [0, 11.9, -5.7, 0.4], [1.5, 11.2, -5.2, 0.35]]);
    // Il corno: col cappello (o l'aureola) esce corto dalla fronte, sotto la tesa.
    const ridges = (x, y, z) => (Math.sin(z * 2.8 + Math.atan2(y, x)) < -0.35 ? -2 : 0);
    if (!look.hat) m.cone(gold, 0, 4.8, 8, 1.9, 7.6, { rot: [-22, 0, 0], tex: ridges });
    else m.cone(gold, 0, 7.2, 3.7, 1.6, 6.6, { rot: [-58, 0, 0], tex: ridges });
    // Criniera: tre file di ciocche dalla sommità alla schiena, più quelle che cadono di lato.
    if (bare(look)) {
      m.chain(pink, [[-0.6, 0.6, 5.8, 2.1], [-2.6, 2.6, 5.6, 1.6], [-4.6, 3.6, 4, 0.8]]);
      m.chain(blue, [[0.6, -0.8, 6.2, 1.9], [2.6, 1.6, 6.4, 1.2], [4, 2.6, 5.6, 0.6]]);
    }
    const top = look.hat && look.hat !== 'halo' ? 1.8 : 0; // col cappello le ciocche partono più in basso
    m.chain(pink, [[0, -2.6 - top, 5.2 - top, 2.4], [-0.6, -5.8, 2.6, 2.7], [0.6, -7, -1.4, 2.6], [-0.8, -7.1, -5.4, 2], [0.6, -7.4, -8, 1]]);
    m.chain(blue, [[-2.4, -2 - top, 4.8 - top, 2], [-4.6, -4.4, 2, 2.3], [-4, -5.8, -2.4, 2.1], [-6.6, -5.5, -5.4, 0.8]]);
    m.chain(blue, [[2.4, -2 - top, 4.8 - top, 1.8], [3.8, -5, 1.6, 2], [3, -6.4, -2.8, 1.9], [5.6, -6.4, -6.3, 0.7]]);
    m.chain(pink, [[-4.6, -1, 3.8, 1.7], [-6.8, -1.6, 0.6, 1.8], [-7.4, -0.9, -4.2, 0.7]]);
    if (look.eyes === 'dot') eyes(m, { x: 3, y: 4.8, z: 1.3, r: 1.75, tall: 1.3, iris: '#7a55d0' });
    else addEyes(m, look.eyes, { on: [0, 0.3, 0, 6.7, 6.2, 6], x: 3.1, z: 1.5, r: 1.6 });
  },
};
