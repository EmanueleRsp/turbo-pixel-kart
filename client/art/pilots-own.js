// I 16 piloti di Turbo Pixel Kart come solidi: ognuno si riconosce dalla sagoma anche visto da dietro.
// Origine del pilota = seduta; y avanti. Gruppi: 'pilot' (busto e braccia) e 'head' (testa e ciò che le sta attaccato).
// Ogni pilota: z = altezza della testa sulla seduta, hat = appoggio del cappello, body e head = costruttori.
// neck = collo sulla seduta [z, raggio, spessore della schiena (ali e code comprese), larghezza del mantello]; shine = tinte shiny:
// turn = gradi di rotazione; grey = [croma, tinta in gradi, scarto di luce] per chi è grigio e ruotando non cambierebbe.
// Con gli occhi 'dot' restano quelli di ognuno; gli altri stili li mette addEyes (looks.js).
import { mat, Model } from './solid.js';
import { shade, hex } from './pix.js';
import { addEyes } from './looks.js';
import { BLACK, WHITE, arms, bare, buttons, eyes, keep } from './pilot-parts-own.js';
import { squalo } from './pilot-squalo-own.js';
import { elefante } from './pilot-elefante-own.js';
import { scimmia } from './pilot-scimmia-own.js';
import { unicorno } from './pilot-unicorno-own.js';
import { dinosauro } from './pilot-dinosauro-own.js';
import { procione } from './pilot-procione-own.js';
import { mucca } from './pilot-mucca-own.js';
import { alieno } from './pilot-alieno-own.js';

export const PILOTS = {
  gatto: {
    z: 13, hat: { at: [0, 0.6, 5.1], k: 0.82, halo: 2 },
    neck: [8, 4.7, 4.6], shine: { turn: 150 },
    body(m, [a, b, c]) {
      const f = mat(a), suit = mat(c);
      m.ball(suit, 0, 0, 3.6, 4.7, 4, 4.8);
      m.ball(mat(b), 0, 1.4, 5.8, 3, 2.9, 2.4);
      m.pair((s) => m.box(mat(shade(hex(c), 0.1)), s * 2.2, -3.2, 5.4, 1.2, 1.4, 5, { rot: [-14, s * -8, 0] }));
      arms(m, f, mat(b));
      m.chain((t) => (t > 0.8 ? mat(b) : f), [[0.6, -3.6, 1.6, 1.3], [3, -7, 1.6, 1.35], [6.4, -8.4, 4, 1.35], [8.2, -8, 8.2, 1.35], [7, -7.6, 11.6, 1.4], [8.4, -7.6, 14, 1.2]]);
    },
    head(m, [a, b], look) {
      const f = mat(a), cream = mat(b), dark = mat(shade(hex(a), -0.17)), pink = mat('#f08a94');
      const stripes = (x, y, z) => (y < 2.6 && z > -1.5 && Math.abs(Math.sin(z * 1.35 + Math.abs(x) * 0.42)) > 0.8 && Math.abs(x) < 5.4 ? dark : 0);
      m.ball(f, 0, 0, 0, 7.2, 6.3, 6, { tex: stripes });
      m.pair((s) => {
        m.cone(f, s * 4.6, -0.2, 6.2, 2.9, 6.2, { flat: 0.62, rot: [0, s * 20, 0] });
        m.cone(pink, s * 4.5, 0.75, 5.8, 1.7, 4.4, { flat: 0.5, rot: [0, s * 20, 0] });
        m.cone(f, s * 6.7, 1.6, -1.8, 1.6, 4, { flat: 0.6, rot: [0, s * 100, 0] });
        m.ball(cream, s * 1.7, 5.5, -2.1, 2.3, 1.7, 1.7);
        for (const k of [0, 1]) m.box(WHITE(), s * 5.7, 5.2, -1.5 - k * 1.5, 4.6, 0.35, 0.42, { rot: [0, s * (k * 14 - 8), s * -14] });
      });
      m.ball(cream, 0, 5, -3.4, 2.2, 1.5, 1.4);
      m.ball(pink, 0, 7.2, -1.1, 0.95, 0.7, 0.7);
      if (look.eyes === 'dot') eyes(m, { x: 3, y: 5, z: 0.9, r: 1.85, iris: '#57b04a' });
      else addEyes(m, look.eyes, { on: [0, 0, 0, 7.2, 6.3, 6], x: 3, z: 0.9, r: 1.85 });
    },
  },
  rana: {
    z: 12, hat: { at: [0, -0.6, 7], k: 0.7 },
    neck: [7.6, 3.6, 4.4], shine: { turn: 200 },
    body(m, [a, b, c]) {
      const f = mat(a);
      m.ball(f, 0, 0, 3.4, 4.6, 4, 4.4); m.ball(mat(b), 0, 1.4, 3.2, 3.6, 3.2, 3.8);
      m.cyl(mat(c, { shiny: 1 }), 0, 0.2, 6.6, 3.6, 1.5, { flat: 0.9 });
      arms(m, f, mat(shade(hex(a), 0.08)), { r: 1.15 });
      m.pair((s) => m.chain(f, [[s * 3.6, 1, 1.4, 1.9], [s * 6.2, 4.4, 3.2, 1.6], [s * 5.4, 7.4, 0.6, 1.2]]));
    },
    head(m, [a, b, c], look) {
      const f = mat(a), belly = mat(b), dark = mat(shade(hex(a), -0.16));
      const spots = (x, y, z) => (y < 1 && ((x - 2.6) ** 2 + (z - 1.6) ** 2 < 2.2 || (x + 3) ** 2 + (z + 0.4) ** 2 < 1.7 || (x - 0.2) ** 2 + (z + 2) ** 2 < 1.2) ? dark : 0);
      m.ball(f, 0, 0, -0.6, 7.7, 6.3, 5, { tex: spots });
      m.ball(belly, 0, 0.7, -2.5, 7, 6.1, 3.2);
      m.box(mat('#7a2338'), 0, 6, -1.6, 7.4, 1.6, 0.6);
      m.pair((s) => {
        m.ball(f, s * 4, 0.6, 4.7, 3.1, 2.9, 3.1);
        m.ball(WHITE(), s * 4.1, 2, 5.1, 2.4, 2.2, 2.4);
        if (look.eyes === 'dot') {
          m.ball(BLACK(), s * 4, 3.8, 5.1, 1.35, 0.8, 1.5);
          m.ball(mat('#ffffff', { glow: 4 }), s * 4 - 0.5, 4.5, 5.8, 0.5);
        }
        m.ball(mat('#f29a8c'), s * 5.6, 3.9, -1, 1.1, 0.7, 0.8);
      });
      if (look.eyes !== 'dot') addEyes(m, look.eyes, { on: [0, 2, 5.1, 60, 2.3, 60], x: 4.1, z: 0, r: 1.35, flat: true });
      // Fiocco sulla nuca: accento di colore anche da dietro.
      m.ball(mat(c, { shiny: 1 }), 0, -5.9, 2.1, 1.1);
      m.pair((s) => m.cone(mat(c, { shiny: 1 }), s * 2.1, -5.8, 2.1, 1.9, 3.2, { rot: [0, -s * 90, 0], flat: 0.55 }));
    },
  },
  robot: {
    z: 14, hat: { at: [-1.2, -0.6, 5.5], k: 0.95, halo: 1.6 },
    neck: [7.7, 4.6, 4.8, 12.6], shine: { turn: 200, grey: [0.13, 85, 0.02] },
    body(m, [a, b, c]) {
      const f = mat(a, { shiny: 2 }), dk = mat('#5c6b80', { shiny: 2 }), r = mat(c, { shiny: 1 });
      m.box(f, 0, 0, 3.2, 9.6, 7.6, 7.4, { b: 1.2, tex: (x, y, z) => (y < -3 && Math.abs(x) < 2.8 && Math.abs(z) < 2 ? (Math.abs(x) < 2.1 && Math.abs(z) < 1.3 ? mat(b, { glow: 3 }) : dk) : 0) });
      m.cyl(dk, 0, 0, 7.4, 2.4, 1.6);
      m.pair((s) => { m.ball(r, s * 5.7, 0, 5.2, 2.3); });
      arms(m, dk, r, { w: 5.7, r: 1.3, z: 5 });
    },
    head(m, [a, b, c], look) {
      const f = mat(a, { shiny: 2 }), scr = mat('#17324a', { shiny: 1 }), eye = mat(b, { glow: 4 }), red = mat(c, { shiny: 1 }), dk = mat('#5c6b80', { shiny: 2 });
      const rivets = (x, y, z) => (y < -5 && ((Math.abs(x) - 5) ** 2 + (Math.abs(z) - 3.8) ** 2 < 0.8) ? -2 : y < -5 && Math.abs(x) < 3.2 && Math.abs(z) < 2.4 && Math.abs((z * 0.8) % 1) > 0.52 ? dk : 0);
      m.box(f, 0, 0, 0, 13.4, 11.4, 11, { b: 1.5, tex: rivets });
      // Lo schermo ha il centro di quello della testa: con le facce complanari, anche chi ordina i solidi li lascia in quest'ordine.
      const [face] = new Model().box(scr, 0, 5.6, 0.3, 10.6, 1.4, 6.8, { b: 0.7 }).prims;
      m.hull(scr, 0, 0, 0, [5.3, 6.3, 3.7], face.planes.map(([i, j, k, d]) => [i, j, k, d + j * 5.6 + k * 0.3]));
      m.pair((s) => {
        if (look.eyes === 'dot') keep(m, () => m.box(eye, s * 2.7, 6.1, 1, 2.1, 0.9, 3));
        m.cyl(red, s * 7.4, 0, 0, 2.7, 2.2, { axis: 'x' });
        m.cyl(dk, s * 8.7, 0, 0, 1.4, 0.9, { axis: 'x' });
      });
      if (look.eyes !== 'dot') addEyes(m, look.eyes, { on: [0, 6, 0.3, 60, 0.7, 60], x: 2.7, z: 0.7, r: 1.35, tall: 1.35, ink: b, flat: true });
      m.box(eye, 0, 6.1, -1.9, 4, 0.8, 0.7);
      const x = look.hat ? 5 : 0; // col cappello l'antenna si fa da parte
      m.cyl(dk, x, -1, 7.4, 0.65, 5); m.ball(mat(c, { shiny: 1, glow: 3 }), x, -1, 10.6, 1.8);
      m.box(dk, x, -1, 5.8, 4, 4, 1.2, { b: 0.4 });
    },
  },
  volpe: {
    z: 12.6, hat: { at: [0, 0, 5.4], k: 0.75, halo: 3 },
    neck: [7.8, 4.1, 8, 13], shine: { turn: 265 },
    body(m, [a, b, c]) {
      const f = mat(a), w = mat(b), k = mat(c);
      m.ball(f, 0, 0, 3.4, 4.3, 3.8, 4.8); m.ball(w, 0, 1.6, 3.6, 3, 2.8, 4);
      m.cyl(k, 0, 0.2, 7, 4.1, 1.9, { flat: 0.95 });
      m.cone(k, -2.6, -4.2, 5, 1.5, 6, { rot: [20, 200, 0], flat: 0.45 });
      arms(m, f, k, { r: 1.35 });
      m.chain((t) => (t > 0.72 ? w : f), [[-0.8, -3.6, 1.6, 1.6], [-4, -7, 1.8, 2.6], [-7.6, -8.6, 5, 3.4], [-8.6, -8.6, 9.6, 3.2], [-7.2, -8.2, 13.6, 2.1], [-6, -8, 16.4, 0.8]]);
    },
    head(m, [a, b, c], look) {
      const f = mat(a), w = mat(b), k = mat(c);
      m.ball(f, 0, 0, 0, 6.6, 6, 5.7);
      m.pair((s) => {
        m.cone(f, s * 4.2, -0.4, 7, 2.9, 8.6, { flat: 0.6, rot: [0, s * 13, 0], tex: (x, y, z) => (z > 0.9 ? k : 0) });
        m.cone(w, s * 4.1, 0.6, 6, 1.6, 5.4, { flat: 0.5, rot: [0, s * 13, 0] });
        m.cone(w, s * 5.2, 2, -2.3, 2.5, 5.6, { flat: 0.75, rot: [12, s * 118, 0] });
      });
      m.ball(w, 0, 3.4, -2.7, 4.6, 3.4, 2.5);
      m.cone(f, 0, 7, -0.7, 2.9, 6.4, { axis: 'y', flat: 0.8, r2: 0.7 });
      m.cone(w, 0, 6.6, -2, 2.7, 6, { axis: 'y', flat: 0.7, r2: 0.6 });
      m.ball(BLACK(), 0, 10, -0.8, 1.15, 0.9, 0.95);
      if (look.eyes === 'dot') eyes(m, { x: 3.1, y: 4.8, z: 1.4, r: 1.7, tall: 1.2, iris: '#3f7fc4' });
      else addEyes(m, look.eyes, { on: [0, 0, 0, 6.6, 6, 5.7], x: 3.1, z: 1.4, r: 1.7 });
    },
  },
  polpo: {
    z: 13, hat: { at: [0, -0.8, 8.5], k: 1.05 },
    neck: [6, 5, 7.6, 13], shine: { turn: 170 },
    body(m, [a, b, c]) {
      const f = mat(a, { shiny: 1 });
      m.ball(f, 0, 0, 3, 4.8, 4.2, 4); m.cyl(mat(c, { shiny: 1 }), 0, 0, 1.6, 4.9, 1.7, { flat: 0.9 });
      m.pair((s) => m.chain((t) => (t > 0.85 ? mat(b) : f), [[s * 4, 1, 4.6, 1.7], [s * 6.4, 4, 4.4, 1.5], [s * 3.6, 7.4, 5.4, 1.3]]));
    },
    head(m, [a, b, c], look) {
      const f = mat(a, { shiny: 1 }), lt = mat(b), y = mat(c, { shiny: 1 });
      const dots = (x, yy, z) => ((x - 3) ** 2 + (z - 4) ** 2 < 2.6 || (x + 3.4) ** 2 + (z - 2.6) ** 2 < 1.8 || (x + 0.4) ** 2 + (z - 5.6) ** 2 < 1.5 ? lt : 0);
      m.ball(f, 0, -0.8, 2.2, 7.2, 7, 7.2, { tex: dots });
      m.ball(f, 0, 0.4, -2, 6.2, 5.6, 4.2);
      // Tentacoli arricciati a corona sotto la testa.
      for (const [ang, up] of [[20, 1], [62, 1.6], [118, 1.9], [160, 1], [205, 1.4], [245, 1.9], [295, 1.9], [335, 1.4]]) {
        if (ang > 60 && ang < 120) continue;
        const p = ang * Math.PI / 180, cx = Math.cos(p), sy = Math.sin(p);
        m.chain((t) => (t > 0.86 ? lt : f), [[cx * 4.6, sy * 4, -4, 1.8], [cx * 7.8, sy * 6.8, -5.6, 1.5], [cx * 9.9, sy * 8.6, -3.8, 1.15], [cx * 9.6, sy * 8.4, -1.9 + up * 0.5, 0.85]]);
      }
      // Occhialoni da corsa col cinturino.
      m.cyl(y, 0, -0.7, 0.9, 7.3, 1.7, { flat: 0.97 });
      m.pair((s) => {
        m.cyl(y, s * 3.1, 6, 0.9, 2.9, 1.8, { axis: 'y' });
        m.ball(WHITE(), s * 3.1, 6.7, 0.9, 2.2, 0.9, 2.2);
        if (look.eyes === 'dot') m.ball(BLACK(), s * 2.7, 7.4, 0.8, 1.15, 0.5, 1.4);
      });
      if (look.eyes !== 'dot') addEyes(m, look.eyes, { on: [0, 6.7, 0.9, 60, 0.9, 60], x: 3.1, z: 0, r: 1.25, flat: true });
      m.ball(mat('#5b2f96'), 0, 6, -3, 1.3, 0.8, 1);
    },
  },
  orso: {
    z: 14, hat: { at: [0, 0, 5.8], k: 0.95 },
    neck: [8.6, 5.6, 6, 15], shine: { turn: 180, boost: 1.3 },
    body(m, [a, b, c]) {
      const f = mat(a), g = mat(c);
      m.ball(f, 0, -0.2, 3.6, 6.1, 5, 5.4); m.ball(mat(b), 0, 1.6, 3.2, 4.4, 3.9, 4.2);
      m.pair((s) => { m.ball(f, s * 5.4, 0.2, 5.8, 2.6); m.box(g, s * 3.8, -1.8, 3.4, 3.2, 7.6, 8, { b: 1.6 }); });
      m.box(g, 0, -4, 3.6, 7, 2.4, 8, { b: 0.9 });
      m.ball(f, 0, -5.4, 0.6, 1.8);
      arms(m, f, f, { w: 5.8, r: 2, z: 5.6 });
    },
    head(m, [a, b, c], look) {
      const f = mat(a), tan = mat(b), g = mat(c);
      m.ball(f, 0, 0, 0, 7.6, 6.7, 6.6);
      m.pair((s) => {
        m.ball(f, s * 5.6, -0.6, 5.4, 2.7, 1.7, 2.7);
        m.ball(tan, s * 5.5, 0.6, 5.3, 1.6, 1, 1.6);
        m.ball(f, s * 5, 1.6, -3, 2.9, 3, 2.7);
      });
      m.ball(tan, 0, 5.4, -2.1, 3.7, 2.9, 2.9);
      m.ball(BLACK(), 0, 8, -0.8, 1.6, 1, 1.1);
      m.box(mat('#4a2a1c'), 0, 8, -3, 0.5, 0.8, 1.5);
      // Bandana annodata dietro.
      m.cyl(g, 0, 0, 3.4, 6.95, 2, { r2: 6, flat: 0.9 });
      m.ball(g, 0, -6.3, 3.2, 1.4);
      m.pair((s) => m.cone(g, s * 1.5, -7.3, 1, 1.4, 4.6, { rot: [0, 180 - s * 24, 0], flat: 0.5 }));
      if (look.eyes === 'dot') buttons(m, 3, 5.7, 1, 1.3, 1.6);
      else addEyes(m, look.eyes, { on: [0, 0, 0, 7.6, 6.7, 6.6], x: 3, z: 1, r: 1.3 });
    },
  },
  drago: {
    z: 12.8, hat: { at: [0, 0.8, 5.6], k: 0.8, halo: 2 },
    neck: [8.2, 4.8, 5.4], shine: { turn: 150 },
    body(m, [a, b, c]) {
      const f = mat(a), y = mat(b), bl = mat(c);
      m.ball(f, 0, 0, 3.4, 4.6, 4, 4.8);
      m.ball(y, 0, 1.6, 3.2, 3.4, 3, 4.2, { tex: (x, yy, z) => (Math.abs((z + 20) % 1.8) < 0.5 ? -1 : 0) });
      m.pair((s) => { // ali: una membrana sola con le nervature
        const wing = (x, y, z) => (Math.abs(x - z * 0.32) < 0.45 || Math.abs(x - z * 0.95) < 0.55 ? 1 : 0);
        const pts = [[0, 0], [4.6, -1.4], [9.4, 1.6], [8.6, 7.4], [3.4, 10.6]].map(([x, z]) => [s * x, z]);
        m.prism(bl, s * 1.8, -4.4, 4.4, pts, 0.9, { rot: [8, 0, s * 12], tex: (x, y, z) => wing(s * x, y, z) });
        m.chain(f, [[s * 2, -4.4, 4.6, 0.9], [s * 5.4, -5.6, 14.6, 0.6]]);
      });
      arms(m, f, f, { r: 1.4 });
      m.chain(f, [[0.4, -3.6, 0.6, 2], [3.4, -7.6, 0.2, 1.7], [7.4, -9.4, 1.6, 1.3], [10.4, -9.6, 4.8, 0.9]]);
      m.prism(y, 11.2, -9.6, 6.6, [[-2.2, -0.6], [2.2, -0.6], [0, 3.4]], 1.3, { rot: [0, 16, 0] });
    },
    head(m, [a, b, c], look) {
      const f = mat(a), y = mat(b, { shiny: 1 }), bl = mat(c);
      m.ball(f, 0, 0, 0.3, 6.5, 6.2, 5.8);
      m.ball(f, 0, 5.4, -1.9, 4.4, 4.6, 3.1);
      m.ball(y, 0, 5, -3.4, 3.9, 4.4, 2);
      m.pair((s) => {
        m.ball(mat('#7c1d3c'), s * 1.7, 9.4, -0.8, 0.65, 0.6, 0.6);
        m.chain(y, [[s * 3.4, -1.6, 4.9, 1.6], [s * 5.4, -3.6, 7.8, 1.15], [s * 5.7, -4.2, 10.4, 0.55]]);
        m.cone(bl, s * 7.6, -0.8, 0.6, 2.7, 5, { flat: 0.4, rot: [-14, s * 72, 0] });
        m.ball(WHITE(), s * 1.9, 8.8, -3.7, 0.6, 0.6, 1);
      });
      // Col cappello le prime due creste gli lasciano il posto.
      for (const [yy, z, r] of [[1.6, 7, 1.7], [-2.6, 6.9, 2.1], [-5.6, 4, 2.1], [-7, 0.2, 1.8]].slice(bare(look) ? 0 : 2)) {
        m.prism(bl, 0, yy, z, [[-r * 1.3, -1.6], [r * 1.3, -1.6], [0, 2.6]], 2, { rot: [0, 0, 90] });
        m.prism(y, 0, yy, z, [[-1.4, -1.6], [1.4, -1.6], [0, 1.6]], 1.4, { rot: [Math.max(0, -yy * 9), 0, 0] });
      }
      if (look.eyes === 'dot') eyes(m, { x: 3, y: 4.7, z: 1.9, r: 1.75, tall: 1.3, iris: '#e0982a' });
      else addEyes(m, look.eyes, { on: [0, 0, 0.3, 6.5, 6.2, 5.8], x: 3, z: 1.6, r: 1.75 });
    },
  },
  pinguino: {
    z: 13, hat: { at: [0, -0.3, 5.4], k: 0.95, halo: 3.6 },
    neck: [8, 4.6, 5.6, 12.6], shine: { turn: 105, boost: 2, lift: 0.08 },
    body(m, [a, b, c]) {
      const f = mat(a);
      m.ball(f, 0, 0, 3.4, 5.4, 4.6, 5); m.ball(mat(b), 0, 1.5, 3.2, 4.2, 3.7, 4.6);
      m.cyl(mat(c), 0, 0, 7.2, 4.4, 1.6, { flat: 0.95 });
      m.box(mat(c), 2.4, -4.4, 4.8, 1.9, 1, 4.8, { b: 0.3, rot: [8, 10, 0] });
      m.pair((s) => {
        m.ball(f, s * 5.8, 2.8, 5, 1.6, 4.6, 1.9, { rot: [6, 0, s * 26] });
        m.ball(mat(c, { shiny: 1 }), s * 3.6, 6.2, 0.8, 1.8, 2.4, 1);
      });
      m.cone(f, 0, -5, 0.6, 2.2, 3.6, { rot: [100, 0, 0], flat: 0.5 });
    },
    head(m, [a, b, c], look) {
      const f = mat(a), w = mat(b), o = mat(c, { shiny: 1 }), wool = mat(c);
      m.ball(f, 0, 0, 0, 6.9, 6.3, 6.1);
      m.pair((s) => m.ball(w, s * 2.4, 2.2, -0.6, 3.6, 4.4, 4.2));
      m.ball(w, 0, 2.2, -2.6, 4.6, 4.3, 3); m.ball(w, 0, 3.2, 0, 3, 3.5, 3.4);
      m.cone(o, 0, 7.4, -1.7, 2.3, 4.2, { axis: 'y', flat: 0.62 });
      m.pair((s) => m.ball(mat('#f7a9a0'), s * 4.6, 4.9, -2.2, 1, 0.7, 0.7));
      // Berretto di lana col pompon: lo toglie per un altro cappello.
      if (bare(look)) {
        const knit = (x, y, z) => (Math.abs(Math.sin(Math.atan2(y, x) * 9)) < 0.38 ? -1 : 0);
        m.ball(wool, 0, -0.3, 2.4, 6.9, 6.4, 5.6, { cut: [[0, 0, -1, 0]], tex: knit });
        m.cyl(w, 0, -0.2, 2.5, 7.3, 2.3, { flat: 0.92 });
        m.ball(w, 0, -0.5, 9, 2.4, 2.4, 2.2);
      }
      if (look.eyes === 'dot') buttons(m, 2.9, 5.9, 0.1, 1.35, 1.75);
      else addEyes(m, look.eyes, { on: [0, 0.6, 0, 6.9, 6.3, 6.1], x: 2.9, z: 0.1, r: 1.35 });
    },
  },
  squalo, elefante, scimmia, unicorno, dinosauro, procione, mucca, alieno,
};

/** Fin dove arriva, sopra al punto d'appoggio, il pilota più alto col cappello più alto su ogni kart: i menu ne ricavano una scala uguale per tutti (client/ui/kart-stand.js). */
export const TALLEST = {
  classico: 94, freccia: 91, bolla: 97, carro: 100, moto: 109, fuoristrada: 102, tinozza: 105, fornace: 115, gommone: 104, rullo: 129, carrello: 107, girevole: 110,
};
