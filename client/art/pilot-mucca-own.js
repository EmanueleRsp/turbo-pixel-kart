// La mucca: bianca a chiazze nere grandi (anche sulla nuca), muso rosa largo, corna corte, orecchie pendenti, campanaccio e codino col ciuffo.
import { mat } from './solid.js';
import { addEyes } from './looks.js';
import { arms, bare, eyes } from './pilot-parts-own.js';

const INK = '#2b2633', IVORY = '#f3dfae', GOLD = '#ffc93a';
/** Chiazze dal contorno mosso: ognuna è [x, y, z, raggio] nel riferimento del solido. */
const patches = (list, m) => (x, y, z) => (list.some(([px, py, pz, r]) =>
  Math.hypot(x - px, y - py, z - pz) < r * (1 + 0.16 * Math.sin(x * 1.7 + z * 0.9) + 0.13 * Math.sin(z * 2.1 - y * 1.3))) ? m : 0);

export const mucca = {
  z: 13.6, hat: { at: [0, 0.2, 5.3], k: 0.82, halo: 2 },
  neck: [8, 4.7, 4.8], shine: { turn: 320, grey: [0.14, 85, -0.09] }, // shiny: manto dorato
  body(m, [a, b, c]) {
    const f = mat(a), k = mat(INK), blue = mat(c, { shiny: 1 }), gold = mat(GOLD, { shiny: 2 });
    m.ball(f, 0, 0, 3.5, 4.8, 4.1, 4.8, { tex: patches([[-3.4, -2.6, 1.6, 2.7], [3.8, -1.4, -1.6, 2.4], [2.2, -3.6, 2.4, 1.6], [4.6, 1.6, 1.4, 1.7]], k) });
    m.ball(mat(b), 0, 2.2, 2.4, 2.8, 2.2, 2.4); // pancia rosa
    arms(m, f, k, { r: 1.45 });
    m.cyl(blue, 0, 0.3, 7.2, 4.3, 1.7, { flat: 0.95 });
    // Campanaccio, alto sotto il mento perché il volante non lo copra
    m.cyl(gold, 0, 6, 6.7, 2.9, 3.4, { r2: 1.7 });
    m.cyl(gold, 0, 6, 5, 3.2, 1);
    m.ball(k, 0, 6.6, 4.3, 1.1);
    // Codino: sale sopra lo schienale, col contorno scuro perché non si perda
    const tail = mat(a, { line: INK });
    m.chain(tail, [[0.4, -3.6, 2.6, 1.6], [3.4, -6.4, 4.4, 1.5], [5.8, -7, 7, 1.35], [6.6, -6.8, 9.4, 1.25]]);
    m.ball(k, 6.7, -6.8, 10.6, 1.8, 1.7, 2);
    m.cone(k, 6.7, -6.8, 12.6, 1.3, 2.4);
  },
  head(m, [a, b], look) {
    const f = mat(a), k = mat(INK), pink = mat(b), rose = mat('#d9707f'), horn = mat(IVORY, { shiny: 1 });
    const spots = patches([[-4.3, 2.2, 4.4, 2.9], [5, -2.6, 4, 3], [-2.8, -5.4, 2, 3.4], [2.8, -5.2, -2.4, 2.7], [-4.4, -4.4, -2.6, 2]], k);
    m.ball(f, 0, 0, 0, 7, 6.2, 6, { tex: spots });
    // Muso largo e sporgente, si legge anche di fianco
    m.ball(pink, 0, 5.7, -2.9, 4.6, 4, 2.9);
    m.pair((s) => m.ball(rose, s * 1.9, 9.4, -2.3, 0.85, 0.6, 1));
    m.box(mat('#8d3550'), 0, 9.2, -4.4, 2.6, 0.9, 0.65);
    m.pair((s) => {
      // Orecchie orizzontali che pendono
      const ear = s > 0 ? k : f;
      m.ball(ear, s * 8.2, -2.4, 2.1, 3.1, 1.3, 1.75, { rot: [0, s * 24, 0] });
      m.ball(pink, s * 8.5, -1.4, 2, 2.15, 0.7, 1.05, { rot: [0, s * 24, 0] });
      // Le corna lasciano il posto al cappello
      if (bare(look)) m.chain(horn, [[s * 3.6, -0.4, 4.8, 1.35], [s * 5, -0.4, 6.8, 1.05], [s * 4.8, -0.2, 8.4, 0.55]]);
    });
    if (bare(look)) for (const [x, z, r] of [[-1.2, 6, 1.2], [0.2, 6.4, 1.4], [1.4, 5.9, 1.1]]) m.ball(k, x, 1, z, r);
    if (look.eyes === 'dot') eyes(m, { x: 3.55, y: 5.4, z: 1.8, r: 1.95, tall: 1.28, look: -0.35 });
    else addEyes(m, look.eyes, { on: [0, 0, 0, 7, 6.2, 6], x: 3.2, z: 1.6, r: 1.7 });
  },
};
