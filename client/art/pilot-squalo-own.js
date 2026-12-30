// Squalo: muso a cuneo con la mandibola bianca e i denti, pinna dorsale a falce sulla nuca, coda a mezzaluna, branchie e fascia arancione.
import { mat } from './solid.js';
import { addEyes } from './looks.js';
import { arms, eyes, keep } from './pilot-parts-own.js';
import { shade, hex } from './pix.js';

export const squalo = {
  z: 13, hat: { at: [0, 0.4, 5.4], k: 0.88, halo: 2.4 },
  neck: [8, 4.7, 6.4], shine: { turn: 80 },
  body(m, [a, b, c]) {
    const f = mat(a), w = mat(b);
    m.ball(f, 0, 0, 3.5, 4.7, 4, 4.9);
    m.ball(w, 0, 1.5, 3.3, 3.5, 3.1, 4.3);
    m.cyl(mat(c), 0, 0, 7.2, 4.2, 1.5, { flat: 0.93 });
    arms(m, f, f, { r: 1.45 });
    m.pair((s) => m.ball(f, s * 6, 0.6, 3.8, 3.2, 1.9, 0.8, { rot: [0, s * 34, s * -24] })); // pinne pettorali
    // Coda: peduncolo grosso di fianco al sedile e mezzaluna in piedi, girata per vedersi anche da dietro.
    m.chain(f, [[0.5, -3.2, 2.4, 2.7], [4, -6.4, 2.6, 2.3], [7, -7.8, 4.2, 1.8], [8.2, -8.2, 5.8, 1.5]]);
    const moon = { rot: [0, 0, -30] };
    m.prism(f, 8.4, -8.3, 5.8, [[-1.8, -0.7], [1.6, -0.7], [3.2, 2.8], [4.1, 6.2], [1.8, 4.8], [-0.5, 2.5]], 2.2, moon);
    m.prism(f, 8.4, -8.3, 5.8, [[-1.8, 0.7], [1.6, 0.7], [0.7, -2], [3.4, -4.6], [0.4, -3.7], [-1.4, -1.8]], 2.2, moon);
  },
  head(m, [a, b, c], look) {
    const f = mat(a), w = mat(b), dk = mat(shade(hex(a), -0.2)), o = mat(c), tooth = mat('#ffffff', { glow: 3 }), lt = mat(shade(hex(a), 0.08), { glow: 3 });
    // Tre branchie ad arco dietro l'occhio; sotto, il bianco della gola.
    const gills = (x, y, z) => (Math.abs(x) > 4.4 && z < 0.9 && z > -1.9 && [1.1, -0.6, -2.3].some((g) => Math.abs(y - g + (z + 0.5) ** 2 * 0.45) < 0.34) ? dk : z < -1.7 + Math.max(0, y) * 0.07 && y > -2.5 ? w : 0);
    m.ball(f, 0, 0, 0, 6.9, 6.4, 5.9, { tex: gills });
    // Muso a cuneo: un solo cono largo quanto il cranio, fino alla punta tonda.
    m.cone(f, 0, 6.1, 0, 5.9, 9, { axis: 'y', flat: 0.6, r2: 1.9 });
    m.ball(f, 0, 10.5, 0, 1.95, 1.4, 1.16);
    m.pair((s) => m.ball(dk, s * 1.2, 9.6, 1.25, 0.45, 0.55, 0.35));
    // Mandibola bianca sotto il profilo: bocca scura e una fila di denti che pende dal muso.
    m.ball(w, 0, 2.6, -2.9, 5.5, 4.8, 3);
    keep(m, () => { // bocca e denti non cambiano tinta da shiny
      const red = mat('#7a2338');
      m.ball(red, 0, 5.6, -2.6, 3.7, 2.7, 1.35);
      m.pair((s) => m.ball(red, s * 3.3, 5.1, -1.9, 1, 1.3, 0.8));
      for (const [x, y] of [[0, 8.3], [1.5, 8], [2.9, 7.2]]) for (const s of x ? [-1, 1] : [1]) m.cone(tooth, s * x, y, -2.2, 0.75, 1.5, { rot: [180, 0, 0] });
    });
    m.ball(w, 0, 4.9, -4.1, 3.6, 3.5, 1.3);
    // Fascia arancione col nodo di lato.
    m.cyl(o, 0, -0.1, 4.1, 5.75, 1.5, { r2: 4.6, flat: 0.93 });
    m.ball(o, -5, -2.9, 3.6, 1.35);
    m.pair((s) => m.cone(o, -6.1, -3.8 + s * 0.4, 2.8 + s * 0.8, 1.1, 3.6, { rot: [0, -90 + s * 24, 35], flat: 0.55 }));
    // Pinna dorsale a falce, dietro la fascia; con un cappello (anche l'aureola) si corica all'indietro sulla nuca.
    const fin = { rot: [0, 0, 90], cut: [[0, 1, 0.24, 2.6], [0, -1, 0.24, 2.6]] };   // larga alla base e sottile in punta: si vede anche da dietro
    // Punti [y, z] rispetto all'attacco sulla nuca.
    const blade = !look.hat
      ? [[[4.4, -0.6], [2.2, 4], [-1, 6], [-2.6, -2]], [[2.2, 4], [-0.4, 6.3], [-3.6, 7.8], [-2.8, 4.6], [-2.4, 1]]]
      : [[[0, -1.4], [-4, -0.8], [-3, -4.4], [0, -4.4]], [[-2, -1], [-7.2, -1.6], [-4.4, -3.2], [-2.8, -4]]];
    for (const pts of blade) m.prism(lt, 0, -4, 4, pts, 5.6, fin);
    if (look.eyes === 'dot') eyes(m, { x: 3.5, y: 4.3, z: 2.2, r: 1.6, tall: 1.15, iris: '#2f6fb0' });
    else addEyes(m, look.eyes, { on: [0, 0.6, 0, 6.9, 6.4, 5.9], x: 3.3, z: 2.3, r: 1.45 });
  },
};
