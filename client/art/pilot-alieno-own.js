// L'alieno: verde lime, testa a pera rovesciata con due enormi occhi a mandorla, antenne luminose, tuta spaziale e due razzi sulla schiena.
import { mat } from './solid.js';
import { shade, hex } from './pix.js';
import { addEyes } from './looks.js';
import { arms, keep } from './pilot-parts-own.js';

const STEEL = '#c3cfe0', YELLOW = '#ffd23c';

export const alieno = {
  z: 13.6, hat: { at: [0, -0.2, 6], k: 0.95, halo: 1.2 },
  neck: [8, 5.4, 7, 13], shine: { turn: 180 },
  body(m, [a, b, c]) {
    const skin = mat(a), suit = mat(c, { shiny: 1 }), pale = mat(b), steel = mat(STEEL, { shiny: 2 }), dark = mat('#4a5270', { shiny: 2 });
    m.ball(suit, 0, 0, 3.5, 4.5, 3.9, 4.8);
    m.cyl(pale, 0, 0, 2.2, 4.5, 1.1, { flat: 0.88 }); // cintura
    m.ball(mat(a, { glow: 3 }), 0, 4, 3.8, 1.1, 0.7, 1.1);
    m.cyl(steel, 0, 0, 7.3, 5.3, 1.6, { flat: 0.85 }); // collare
    arms(m, suit, skin, { r: 1.4 });
    m.box(dark, 0, -4, 4.2, 4.6, 2, 3.6, { b: 0.5 });
    // Due razzi argento con la punta gialla, tenuti insieme da una fascia
    const tipY = mat(YELLOW, { shiny: 1 });
    m.pair((s) => {
      m.cyl(steel, s * 3.5, -5.4, 3.8, 2.2, 5.6);
      m.cone(tipY, s * 3.5, -5.4, 7.7, 2.2, 2.4, { r2: 0.5 });
      m.cyl(dark, s * 3.5, -5.4, 0.6, 1.8, 1, { r2: 1.4 });
      m.prism(tipY, s * 5.8, -5.4, 2.4, [[0, -1.8], [s * 1.8, -2.2], [0, 1.8]], 0.9);
    });
    m.box(dark, 0, -5.4, 4, 9.6, 4.8, 1.5, { b: 0.5 });
  },
  head(m, [a, b, c], look) {
    const f = mat(a), lt = mat(b), ink = mat('#1d1a30', { shiny: 1 }), tip = mat(c, { shiny: 1, glow: 3 });
    // Sulla nuca due strisce a freccia
    const dk = mat(shade(hex(a), -0.2));
    const spots = (x, y, z) => (y < -3 && Math.abs(x) < 4.2 && [3.2, 0].some((h) => Math.abs(z - h - Math.abs(x) * 0.55) < 0.75) ? dk : 0);
    m.ball(f, 0, 0, 1.4, 7.7, 6.4, 5.6, { tex: spots });
    m.ball(f, 0, 1, -2.4, 4.4, 4.7, 3.9);
    // Antenne sfalsate una avanti e una indietro; con un cappello escono dai fianchi, con lo stelo in vista
    m.pair((s) => {
      const y = s * 1.6 - 0.6;
      const pts = !look.hat ? [[s * 2.6, y, 5.8, 0.85], [s * 3.4, y, 8.6, 0.7], [s * 5, y, 10, 0.65]]
        : [[s * 6.4, y, 1.4, 0.9], [s * 8.9, y, 2.2, 0.75], [s * 9.5, y, 4.9, 0.7]];
      m.chain(f, pts);
      const [x, , z] = pts[2];
      m.ball(tip, x, y, z + 0.7, look.hat ? 1.35 : 1.6);
    });
    // Bocca aperta che ride, con la linguetta
    m.ball(ink, 0, 5.2, -2.9, 1.9, 0.9, 1.25, { cut: [[0, 0, 1, 0.35]] });
    m.ball(mat('#f0708a'), 0, 5.85, -3.55, 1, 0.5, 0.55);
    m.pair((s) => m.ball(mat(shade(hex(b), -0.04)), s * 4, 4, -2, 0.9, 0.6, 0.6));
    if (look.eyes === 'dot') keep(m, () => m.pair((s) => {
      // Occhioni lucidi appena a mandorla, girati un po' sui fianchi
      m.ball(ink, s * 4.4, 4.7, 0.6, 2.25, 1.45, 2.7, { rot: [0, s * 22, s * -44] });
      m.ball(mat('#ffffff', { glow: 4 }), s * 4.2 - 0.7, 6.25, 1.6, 0.95, 0.5, 1);
      m.ball(mat('#ffffff', { glow: 4 }), s * 4.2 + 0.8, 6.15, -0.6, 0.5);
    }));
    else addEyes(m, look.eyes, { on: [0, 0, 1.4, 7.7, 6.4, 5.6], x: 3.3, z: -0.4, r: 1.9 });
  },
};
