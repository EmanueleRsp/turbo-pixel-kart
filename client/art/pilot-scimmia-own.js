// Scimmia: muso crema a cuore su pelo rossiccio, orecchie tonde ai lati, ciuffo in cima e coda sottile arricciata a spirale dietro.
import { mat } from './solid.js';
import { shade, hex } from './pix.js';
import { addEyes } from './looks.js';
import { arms, eyes } from './pilot-parts-own.js';

// Coda: esce dal bacino e si avvolge a spirale in un piano a 45 gradi, così si legge da dietro e di lato.
const TAIL = [[0.6, -3.4, 2, 1.5], [3.6, -7, 1.6, 1.25], [6.8, -8.4, 1.6, 1.15]];
for (let i = 0; i <= 14; i++) {
  const t = i / 14, a = (-95 + t * 500) * Math.PI / 180, r = 4.2 - t * 2.9;
  TAIL.push([9.6 + Math.cos(a) * r * 0.78, -8.6 - Math.cos(a) * r * 0.62, 5.2 + Math.sin(a) * r, 1 - t * 0.15]);
}

export const scimmia = {
  z: 13, hat: { at: [0, 0, 5.4], k: 0.85, halo: 1.2 },
  neck: [8, 4.5, 4.8], shine: { turn: 150 },
  body(m, [a, b, c]) {
    const f = mat(a), shirt = mat(c);
    m.ball(shirt, 0, 0, 3.6, 4.7, 4, 4.8);
    arms(m, f, mat(b), { r: 1.35 });
    m.pair((s) => m.ball(shirt, s * 4.6, 0.7, 5.9, 2.1));
    m.chain(f, TAIL);
  },
  head(m, [a, b], look) {
    const f = mat(a), cream = mat(b), dark = mat(shade(hex(a), -0.3));
    m.ball(f, 0, 0, 0, 7, 6.3, 6);
    m.pair((s) => {
      // Orecchie girate un poco in avanti, col bordo crema anche sul retro.
      const turn = { rot: [0, 0, -s * 28] };
      m.ball(f, s * 7.6, -0.6, 0.4, 3.3, 1.7, 3.5, turn);
      m.ball(cream, s * 7.9, 0.45, 0.4, 2.1, 1.1, 2.4, turn);
      m.ball(cream, s * 7.9, -1.75, 0.4, 2, 0.9, 2.3, turn);
      m.ball(f, s * 7.8, -2.4, 0.4, 0.9, 0.7, 1.1, turn);
      m.ball(cream, s * 2.5, 3.2, 0.9, 3.1, 3.7, 3.4);
    });
    m.ball(cream, 0, 4.8, -2.5, 4.8, 4.2, 2.9);
    m.pair((s) => m.ball(dark, s * 0.85, 8.85, -1.5, 0.6, 0.55, 0.55));
    m.chain(mat('#6e2420'), [[-1.9, 8.1, -3, 0.4], [0, 8.75, -3.7, 0.45], [1.9, 8.1, -3, 0.4]]);
    // Ciuffo: col cappello gli lascia il posto.
    if (!look.hat) {
      m.chain(f, [[0, 0.4, 5.4, 1.7], [0.2, 0.6, 7.6, 1.1], [1.6, 1, 9, 0.55]]);
      m.chain(f, [[-0.8, 0, 5.4, 1.4], [-2, -0.2, 7.4, 0.6]]);
    }
    if (look.eyes === 'dot') eyes(m, { x: 2.5, y: 5.9, z: 1.2, r: 1.7, tall: 1.3, iris: '#6b3a1c' });
    else addEyes(m, look.eyes, { on: [0, 1, 0.9, 6.4, 6.6, 6], x: 2.6, z: 0.3, r: 1.6 });
  },
};
