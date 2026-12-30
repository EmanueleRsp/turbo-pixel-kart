// Dinosauro cucciolo: testone col muso squadrato e lungo, pochi denti grandi, ventre crema, placche a triangolo dalla fronte alla coda grossa, braccine corte.
import { mat } from './solid.js';
import { shade, hex } from './pix.js';
import { addEyes } from './looks.js';
import { WHITE, arms, eyes } from './pilot-parts-own.js';

// Placca a punta, larga di traverso e un po' schiacciata: un triangolo da dietro, di fronte e di lato; lean = gradi verso la coda.
const plate = (m, col, x, y, z, r, lean = 15) => m.cone(col, x, y, z + r * 0.15, r * 1.1, r * 2.8, { flat: 0.75, rot: [lean, 0, 0] });

export const dinosauro = {
  z: 13, hat: { at: [0, -0.6, 5.8], k: 0.82, halo: 2 },
  neck: [8, 4.7, 5.4], shine: { turn: 150 },
  body(m, [a, b, c]) {
    const f = mat(a), belly = mat(b), o = mat(c, { glow: 3 });
    m.ball(f, 0, -0.2, 3.6, 4.8, 4.2, 4.8);
    m.ball(belly, 0, 1.5, 3.3, 3.5, 3.1, 4.3, { tex: (x, y, z) => (Math.abs((z + 20) % 2) < 0.5 ? -1 : 0) });
    arms(m, f, f, { w: 4.4, r: 1.15, grip: [3, 7, 5.4] });
    m.pair((s) => { // unghiette e piedoni
      m.ball(WHITE(), s * 2.5, 8.3, 5.3, 0.65);
      m.ball(WHITE(), s * 3.7, 8.2, 5.3, 0.65);
      m.ball(f, s * 4.2, 2.2, 0.9, 2, 3, 1.6);
    });
    // Coda bassa e grossa, girata sul fianco.
    m.chain(f, [[1, -3.4, 1.8, 3], [4.6, -6, 1.6, 2.7], [8, -5, 1.8, 2.2], [10, -2.2, 2.8, 1.5], [10.4, 0.4, 4.4, 0.8]]);
    plate(m, o, 0, -4.7, 6.2, 1.7, 25); plate(m, o, 0.6, -5, 2.8, 1.6, 45);
    plate(m, o, 4.8, -6.6, 4, 1.5, 30); plate(m, o, 8.2, -5.4, 3.9, 1.2, 25);
  },
  head(m, [a, b, c], look) {
    const f = mat(a), belly = mat(b), o = mat(c, { glow: 3 }), dark = mat(shade(hex(a), -0.3)), mouth = mat('#7a2338');
    m.ball(f, 0, -0.8, 1, 6.3, 5.6, 5.4);
    // Muso squadrato da tirannosauro; la mandibola crema sta tutta nella metà davanti.
    m.box(f, 0, 4.6, -1.1, 9, 8.6, 4.2, { b: 1.7 });
    m.box(mouth, 0, 4.2, -3.3, 8.2, 8, 0.8, { b: 0.3 });
    m.box(belly, 0, 3.9, -4.5, 9.2, 7.8, 2.4, { b: 0.9 });
    m.pair((s) => {
      m.box(f, s * 3.2, 2.6, 4.5, 4, 3.6, 1.5, { b: 0.6, rot: [0, s * 14, 0] }); // arcata sopra l'occhio
      m.ball(dark, s * 1.9, 8.2, 0.9, 0.8, 0.7, 0.7);
      m.ball(mat('#f29a8c'), s * 4.6, 5, -1.5, 0.6, 1.3, 0.85);
      // Due denti grandi per lato, dentro il profilo del muso.
      m.cone(WHITE(), s * 2.4, 8.5, -3.6, 1.05, 2, { rot: [180, 0, 0] });
      m.cone(WHITE(), s * 4.1, 6.4, -3.6, 1, 1.8, { rot: [180, 0, 0] });
    });
    // Sulla nuca due placche una sopra l'altra; le tre in cima lasciano il posto al cappello (aureola compresa).
    plate(m, o, 0, -6.6, 2.3, 2, 28); plate(m, o, 0, -6.5, -2.1, 1.7, 36);
    if (!look.hat) { plate(m, o, -1.7, 1.7, 6.3, 1.4, 6); plate(m, o, 0.6, -1.4, 7, 2.1, 14); plate(m, o, -0.2, -4.7, 5.6, 1.7, 30); }
    if (look.eyes === 'dot') eyes(m, { x: 2.9, y: 4.2, z: 2.3, r: 1.7, tall: 1.2, iris: '#d9731f' });
    else { // fondo bianco, così ogni stile si legge intero
      m.pair((sx) => m.ball(WHITE(), sx * 3, 3.8, 2.3, 2.3, 1.3, 2.3, { rot: [0, 0, -sx * 20] }));
      addEyes(m, look.eyes, { on: [0, 4.8, 2.3, 60, 0.6, 60], x: 3, z: 0, r: 1.3, flat: true });
    }
  },
};
