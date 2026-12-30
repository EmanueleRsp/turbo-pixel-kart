// Procione: mascherina scura bordata di bianco, orecchie bordate di bianco, muso corto, coda folta ad anelli e fazzoletto rosso al collo.
import { mat } from './solid.js';
import { shade, hex } from './pix.js';
import { addEyes } from './looks.js';
import { BLACK, WHITE, arms, bare, eyes } from './pilot-parts-own.js';

// Orecchio a punta tonda: bordo bianco, interno scuro davanti e dietro, senza macchie che da dietro sembrino occhi.
const EAR = [[-2.8, -1.8], [2.8, -1.8], [2.1, 1.1], [0.6, 2.8], [-0.6, 2.8], [-2.1, 1.1]];
function ear(m, w, k, f, x, z, tilt) {
  const side = Math.sign(x), turn = side * 28 * Math.PI / 180; // girate un po' in fuori: di lato si vede la faccia, non il taglio
  const at = (mm, d, n, th, tex) => m.prism(mm, x + Math.sin(turn) * d, -0.6 + Math.cos(turn) * d, z, EAR.map(([u, v]) => [u * n, v * n]), th, { rot: [0, tilt, -side * 28], tex });
  m.ball(f, x, -0.6, z - 0.9, 1.9, 1.5, 1.6);
  // Di taglio l'orecchio è grigio come il pelo (le prime due facce sono davanti e dietro): il bianco resta solo sul bordo.
  at(w, 0, 1, 2, (px, py, pz, face) => (face > 1 ? f : 0)); at(k, -1, 0.66, 0.6); at(k, 1, 0.58, 0.6);
}

export const procione = {
  z: 13, hat: { at: [0, 0, 5.4], k: 0.82, halo: 2 },
  neck: [8, 4.5, 8, 12], shine: { turn: 215, grey: [0.07, 65, 0.04] },
  body(m, [a, b, c]) {
    const f = mat(a), w = mat(b), k = mat(shade(hex(a), -0.3)), red = mat(c);
    m.ball(f, 0, 0, 3.4, 4.5, 3.9, 4.8);
    m.ball(w, 0, 1.6, 3.3, 3.1, 2.8, 4);
    arms(m, f, k, { r: 1.35 });
    // Fazzoletto: giro al collo, punta sul petto, nodo con due capi sulla schiena.
    m.cyl(red, 0, 0.1, 7, 4.2, 1.8, { flat: 0.95 });
    m.prism(red, 0, 3.9, 5.6, [[-3, 1.2], [3, 1.2], [0, -2.6]], 1.1, { rot: [12, 0, 0] });
    m.ball(red, 0, -4, 6.8, 1.3);
    m.pair((s) => m.cone(red, s * 1.5, -4.6, 4.6, 1.4, 4.4, { rot: [-8, 180 - s * 28, 0], flat: 0.5 }));
    // Coda ad anelli.
    const tail = [[-0.6, -3.6, 1.4, 1.7], [-3, -6.2, 1.2, 2.3], [-6, -7.4, 1.6, 2.8], [-8.7, -6.8, 2.8, 3.1], [-10.3, -5.6, 4.8, 3], [-10.8, -4.6, 7.2, 2.5], [-10.4, -4, 9.4, 1.4]];
    m.chain((t) => (Math.floor(t * (tail.length - 1) + 0.1) % 2 ? k : w), tail);
  },
  head(m, [a, b], look) {
    const f = mat(a), w = mat(b), k = mat(shade(hex(a), -0.3));
    const face = (x, y, z) => {
      if (y < 0.5) return 0; // la nuca resta liscia
      const u = Math.abs(x) - 3.2, v = z - 0.5 + u * 0.4, d = (u / 3.05) ** 2 + (v / 2.5) ** 2;
      if (d < 1) return k;
      if (d < 1.75 && Math.abs(x) > 0.8) return w;
      return Math.abs(x) < 0.9 && z > 0 && y > 2.5 ? k : 0; // punta scura sulla fronte
    };
    m.ball(f, 0, 0, 0, 7, 6.2, 5.8, { tex: face });
    m.pair((s) => {
      // Col cappello le orecchie scendono di lato e gli fanno posto.
      if (bare(look)) ear(m, w, k, f, s * 4.6, 5.3, s * 22);
      else ear(m, w, k, f, s * 6.3, 2.9, s * 62);
      // Ciuffi sulle guance.
      m.cone(f, s * 6.5, 0.6, -2, 2.4, 4.6, { flat: 0.6, rot: [0, s * 106, 0] });
      m.cone(w, s * 5.4, 1.8, -3.2, 1.8, 3.8, { flat: 0.6, rot: [0, s * 118, 0] });
    });
    m.ball(w, 0, 5.2, -2.6, 3.2, 2.7, 2.2);
    m.ball(BLACK(), 0, 7.8, -1.7, 1.3, 0.8, 0.95);
    m.box(mat('#4a2a35'), 0, 7.6, -3.1, 0.6, 0.8, 1.2);
    if (look.eyes === 'dot') eyes(m, { x: 2.9, y: 5, z: 0.8, r: 1.55, tall: 1.2, iris: '#8a5a2b' });
    else {
      // Alone chiaro largo: senza, gli occhi scuri si perdono nella mascherina.
      m.pair((s) => m.ball(WHITE(), s * 3.1, 4.4, 0.9, 2.8, 1.5, 2.8, { rot: [0, 0, -s * 24] }));
      addEyes(m, look.eyes, { on: [0, 5.6, 0.9, 60, 0.6, 60], x: 3.1, z: 0, r: 1.3, flat: true });
    }
  },
};
