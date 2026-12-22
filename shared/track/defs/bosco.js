// Bosco Stregato: tornanti nel buio, passerelle di legno quasi senza sponde sopra il burrone, zucche e pipistrelli.
import { SURF } from '../../constants.js';

const BURRONE = [[1980, 0], [1900, 500], [1800, 1000], [1850, 1450], [1770, 1900], [1820, 2380], [1900, 2680]];

export default {
  hw: 94,
  points: [[2240, 3080], [1860, 3080], [1440, 3040], [1150, 2750], [1270, 2430], [1690, 2360, 84], [2150, 2400], [2430, 2210], [2280, 1945], [1860, 1900, 86],
    [1400, 1920], [1090, 1710], [1090, 1300], [1400, 1030], [1860, 1050, 84], [2230, 1300], [2650, 1380], [2980, 1630], [2960, 2030], [2820, 2380], [3050, 2710], [2920, 3020], [2620, 3085]],
  terrain: [
    { river: BURRONE, hw: 150, surf: SURF.VOID },
    { circle: [2060, 2150, 120], surf: SURF.MUD }, { circle: [2510, 1720, 140], surf: SURF.MUD }, { circle: [1420, 2720, 110], surf: SURF.MUD },
  ],
  jumps: [
    { u: 8.75, gap: 100, power: 215 },
    { u: 13.8, gap: 80, power: 200, cover: [-1.1, -0.1] },
  ],
  walls: [
    { from: 21.6, to: 4.5, side: 'l', off: 30, tex: 'wood', h: 26 }, { from: 22, to: 0.7, side: 'r', off: 26, tex: 'wood', h: 26 },
    { from: 5.75, to: 8.4, side: 'l', off: 28, tex: 'wood', h: 26 },
    { from: 9.7, to: 13.35, side: 'r', off: 28, tex: 'rock', h: 34 }, { from: 9.7, to: 11.4, side: 'l', off: 30, tex: 'rock', h: 34 },
    // Unica sponda delle passerelle: si esce dal tornante e la spinta porta tutti da quel lato, oltre la strada o dietro il muro.
    { from: 8.45, to: 9.9, side: 'r', off: 10, tex: 'wood', h: 22 },
    { from: 14.6, to: 21.6, side: 'l', off: 34, tex: 'wood', h: 26 }, { from: 18.3, to: 19.7, side: 'r', off: 30, tex: 'rock', h: 34 },
  ],
  fence: { tex: 'rock', h: 60 },
  shortcuts: [
    { pts: [{ u: 15.75, d: 0.5 }, [2660, 1620], [2790, 1850], { u: 18.1, d: 0.4 }], hw: 52, needsBoost: true, surf: SURF.OFFROAD },
    { pts: [{ u: 17.75, d: -0.4 }, [3010, 2230], [3035, 2470], { u: 20.15, d: -0.4 }], hw: 48, needsBoost: true, surf: SURF.MUD },
  ],
  pads: [{ u: 1.3, d: 0.2 }, { u: 8.4, d: 0.25 }, { u: 8.4, d: -0.35 }, { u: 13.35, d: 0.45 }, { u: 16.4, d: -0.2 }, { x: 2725, y: 1735, ang: 1.06 }],
  ramps: [{ u: 19.15, d: 0.4, w: 84, power: 185 }],
  via: [{ u: 1.3, d: 0.2 }, { u: 8.4, d: 0.25 }, { u: 13.35, d: 0.45 }, { u: 14, d: 0.5, reach: 8 }],
  lineMargin: 36,
  boxes: [{ u: 0.75, n: 5 }, { u: 5.95, n: 4 }, { u: 10.3, n: 5 }, { u: 14.75, n: 5 }, { u: 18.7, n: 5 }],
  coins: [
    { u: 1.8, n: 5, d: 0.3, d1: 0.6 }, { u: 3, n: 6, d: 0.6, step: 40 }, { u: 4.6, n: 6, d: 0, wave: 0.4 }, { u: 7, n: 4, d: -0.55, step: 40 }, { u: 11.2, n: 6, d: 0.5 },
    { u: 14.1, n: 4, d: 0.5, step: 36 }, { u: 17.2, n: 5, d: 0.5 }, { u: 19.15, ds: 130, n: 4, d: 0.35 },
  ],
  hazards: [
    { kind: 'pipistrello', a: { u: 4.4, d: -1.2 }, b: { u: 5.4, d: 1.1 }, period: 250 },
    { kind: 'pipistrello', a: { u: 6.6, d: 1.2 }, b: { u: 6.6, d: -1.2 }, period: 220, phase: 0.5 },
    { kind: 'pipistrello', a: { u: 11.6, d: -1.2 }, b: { u: 11.9, d: 1.2 }, period: 240, phase: 0.2 },
    { kind: 'pipistrello', a: { u: 12.6, d: 1.2 }, b: { u: 12.4, d: -1.2 }, period: 230, phase: 0.7 },
    { kind: 'pipistrello', a: { u: 15.5, d: -1.2 }, b: { u: 15.3, d: 1.2 }, period: 260, phase: 0.35 },
    { kind: 'pipistrello', a: { u: 20.2, d: -1.2 }, b: { u: 20.4, d: 1.2 }, period: 240, phase: 0.8 },
  ],
  decals: [{ kind: 'arrow', u: 3 }, { kind: 'arrow', u: 6.4 }, { kind: 'arrow', u: 11.3 }, { kind: 'arrow', u: 17 }, { kind: 'crack', u: 5.2, d: 0.3 }, { kind: 'crack', u: 9.1, ds: 60, d: -0.3 }, { kind: 'puddle', u: 19.6, d: -0.4 }],
  scenery: [
    ...[[2.4, -0.72], [10.9, 0.7], [16.8, -0.7], [20.6, 0.7]].map(([u, d]) => ({ kind: 'zucca', at: { u, d }, scale: 1.6, solid: true, r: 20 })),
    ...[4.75, 5.55, 9.6, 13.4, 14.5].flatMap((u) => [-1, 1].map((side) => ({ kind: 'lanterna', at: { u, side, off: 24 }, scale: 1 }))),
    { kind: 'zucca', at: [2560, 2720], scale: 4.5, solid: true, r: 56 }, { kind: 'zucca', at: [1420, 1480], scale: 4, solid: true, r: 50 },
  ],
  scatter: [
    { kinds: ['alberomorto'], n: 110, min: 60, max: 900, solid: true, r: 13, scale: [1.1, 1.8], gap: 85 },
    { kinds: ['lapide'], n: 34, min: 44, max: 360, solid: true, r: 15, scale: [0.8, 1.1], gap: 60 },
    { kinds: ['fungo'], n: 40, min: 24, max: 320, scale: [0.6, 1.1], gap: 45 },
    { kinds: ['zucca', 'lanterna'], n: 26, min: 40, max: 320, scale: [0.9, 1.3], gap: 100 },
  ],
};
