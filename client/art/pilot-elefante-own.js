// Elefante: orecchie a ventaglio con l'interno rosa, proboscide arricciata, due zanne, corpo largo col gilet rosso e codino col ciuffo.
import { mat } from './solid.js';
import { addEyes } from './looks.js';
import { arms, bare, eyes } from './pilot-parts-own.js';
import { shade, hex } from './pix.js';

export const elefante = {
  z: 13.4, hat: { at: [0, 0, 5.9], k: 0.9, halo: 2 },
  neck: [8.6, 5.4, 6.2, 14], shine: { turn: 230 },
  body(m, [a, , c]) {
    const f = mat(a), red = mat(c), gold = mat('#ffd23f', { shiny: 1 });
    // Il gilet è il busto stesso, aperto davanti sulla pancia.
    const vest = (x, y, z) => (y > 0 && Math.abs(x) < 1.5 + Math.max(0, -z) * 0.25 ? 0 : z > -3.4 ? red : 0);
    m.ball(f, 0, -0.2, 3.7, 6, 4.9, 5.2, { tex: vest });
    m.pair((s) => m.ball(gold, s * 2.1, 4.5, 3.4, 0.65));
    const dk = mat(shade(hex(a), -0.22));
    arms(m, f, dk, { w: 5.7, r: 1.7, z: 5.8 });
    m.pair((s) => m.ball(red, s * 5.2, 0.5, 6.4, 1.9, 2.2, 1.7)); // spalline del gilet
    // Codino corto e grosso, col ciuffo attaccato.
    m.chain(f, [[-1.5, -4, 2.6, 1.8], [-3.6, -6, 2.6, 1.5], [-4.8, -6.6, 3.4, 1.3]]);
    m.ball(dk, -5.1, -6.7, 4.3, 1.45, 1.35, 1.6);
  },
  head(m, [a, b], look) {
    const f = mat(a), pink = mat(b), dk = mat(shade(hex(a), -0.14)), ivory = mat('#fff3d6', { shiny: 1 }), lt = mat(shade(hex(a), 0.16));
    m.ball(f, 0, 0, 0, 6.9, 6.2, 6.2);
    m.pair((s) => {
      // Orecchie a ventaglio aperte all'indietro, così si vedono anche di lato; dietro lilla scuro con una piega.
      const turn = { rot: [0, s * 8, -s * 32] };
      const ear = (mm, u, v, z, rx, ry, rz) => m.ball(mm, s * (8.3 + u * 0.85 + v * 0.53), -2.5 - u * 0.53 + v * 0.85, z, rx, ry, rz, turn);
      ear(f, 0.1, 0, 0.9, 5, 1.2, 5.6); ear(f, -0.9, 0.1, -2.8, 3.5, 1.1, 3.4);
      ear(pink, 0.5, 0.75, 0.9, 3.6, 0.9, 4.2); ear(pink, -0.6, 0.8, -2.5, 2.3, 0.85, 2.3);
      ear(dk, 0.6, -0.55, 0.8, 3.3, 0.9, 3.9); ear(f, -0.4, -0.95, 0.6, 2.2, 0.8, 2.8);
      m.chain(ivory, [[s * 2.8, 5, -3, 0.95], [s * 3.8, 7, -4.4, 0.8], [s * 4.4, 8.6, -3.8, 0.35]]);
      m.ball(mat('#f08fa6'), s * 4.8, 4.2, -1.6, 1.2, 0.8, 0.8);
    });
    // Proboscide più chiara: scende in avanti, piega di lato e risale fuori dalle mani.
    const trunk = [[0, 4.8, -0.8, 2.1], [0, 7.4, -1.7, 1.8], [0.3, 9.2, -3.2, 1.55], [1.8, 10, -4.4, 1.35], [3.8, 10.2, -4.3, 1.2], [5.3, 10, -2.9, 1.05], [5.5, 9.8, -1.1, 0.95]];
    m.chain(lt, trunk);
    for (const [x, y, z, r, t] of [[0, 8, -2.2, 1.8, -50], [0.5, 9.4, -3.4, 1.55, -40]]) m.cyl(f, x, y, z, r, 0.5, { rot: [t, 0, 0] });
    m.ball(pink, 5.55, 9.9, -0.3, 0.75, 0.75, 0.55);
    // Tre ciuffetti, via col cappello.
    if (bare(look)) for (const k of [-1, 0, 1]) m.chain(dk, [[k * 0.7, 0.7, 5.8, 0.65], [k * 2.3, 1.6, 8.3 - Math.abs(k) * 0.3, 0.45]]);
    if (look.eyes === 'dot') eyes(m, { x: 3.3, y: 4.4, z: 1.8, r: 1.6, tall: 1.25, iris: '#8a5a2c' });
    else addEyes(m, look.eyes, { on: [0, 1, 0, 6.9, 6.2, 6.2], x: 3.2, z: 2, r: 1.5 });
  },
};
