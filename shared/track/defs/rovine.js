// Rovine Sospese: un santuario di pietra appeso nel vuoto, che perde pezzi a ogni giro.
// Primo giro: l'acquedotto è intero. Secondo: si aprono due buchi da saltare o scansare e mezzo tornante cede.
// Terzo: dell'acquedotto restano due monconi e si plana dall'uno all'altro; il colosso, caduto, fa da ponte sopra la gola.
import { SURF } from '../../constants.js';

const { VOID, OFFROAD: GRASS, ROAD } = SURF;

/** I due buchi del secondo giro: uno a sinistra, uno a destra, mai tutta la strada. */
const HOLES = [{ u: 4.95, gap: 110, cover: [-1.1, 0.12], power: 188 }, { u: 5.62, gap: 110, cover: [-0.12, 1.1], power: 188 }];
/** Il tornante che cede: resta l'interno, e una rampa per chi arriva largo. */
const EDGE = { u: 8.15, gap: 120, cover: [-1.1, -0.12], power: 190 };
const FALLEN = [{ u: 11.75, d: -0.1 }, [2257, 1636], [2050, 1730], [1834, 1838], { u: 16.45, d: 0.2 }];

export default {
  base: VOID,
  hw: 125,
  points: [[536, 2210], [536, 1589], [630, 1100], [931, 800], [1373, 687, 140], [1909, 668, 108], [2473, 677, 108], [3015, 713, 130], [3356, 930, 135], [3442, 1323, 135], [3226, 1664, 130],
    [2833, 1750], [2416, 1589], [2059, 1279], [1636, 1232], [1354, 1514], [1467, 1909, 135], [1909, 2078], [2454, 2153], [2962, 2360], [3272, 2745, 133],
    [3159, 3159, 135], [2736, 3319, 130], [2285, 3150], [1909, 2830], [1476, 2755], [1063, 2952], [668, 2877], [536, 2557]],
  terrain: [
    { circle: [1373, 687, 207], surf: GRASS, wob: 0.1 },              // piazza prima dell'acquedotto
    { circle: [1072, 1505, 282], surf: GRASS, wob: 0.14 }, { circle: [1044, 2144, 254], surf: GRASS, wob: 0.16 },
    { circle: [2943, 1241, 197], surf: GRASS, wob: 0.1 },             // tempietto nel tornante
    { circle: [1815, 1533, 141], surf: GRASS, wob: 0.12 },            // basamento del colosso
    { circle: [2971, 2539, 122], surf: GRASS, wob: 0.08 }, { circle: [2915, 3084, 160], surf: GRASS, wob: 0.08 }, { circle: [2792, 2811, 235], surf: GRASS, wob: 0.1 },             // cavea
    { circle: [2172, 2586, 179], surf: GRASS, wob: 0.16 }, { circle: [1486, 2341, 169], surf: GRASS, wob: 0.14 }, { circle: [2473, 1138, 122], surf: GRASS, wob: 0.16 },
    { circle: [3469, 2059, 160], surf: GRASS, wob: 0.16 }, { circle: [1345, 3244, 160], surf: GRASS, wob: 0.15 }, { circle: [2050, 367, 103], surf: GRASS, wob: 0.15 },
  ],
  bands: [
    { from: 6.7, to: 12, side: 'both', w: 40, surf: GRASS }, { from: 12.6, to: 23.4, side: 'both', w: 40, surf: GRASS },
    { from: 24.2, to: 3.6, side: 'both', w: 40, surf: GRASS },
  ],
  walls: [
    { from: 26.9, to: 1.6, side: 'both', off: 18, tex: 'rock', h: 26 },                               // viale delle statue
    { from: 1.6, to: 4.55, side: 'l', off: 30, tex: 'rock', h: 26 },
    { from: 4.55, to: 6.5, side: 'both', off: 10, tex: 'rock', h: 16, id: 'spallette' },
    { from: 6.5, to: 11.3, side: 'l', off: 34, tex: 'rock', h: 26 },
    { from: 12.9, to: 16.6, side: 'r', off: 34, tex: 'rock', h: 26 }, { from: 13.3, to: 15.6, side: 'l', off: 44, tex: 'rock', h: 18 },
    { from: 17.2, to: 23, side: 'l', off: 34, tex: 'rock', h: 26 },
    { from: 23.4, to: 26.9, side: 'r', off: 34, tex: 'rock', h: 26 }, { from: 25.2, to: 26.9, side: 'l', off: 34, tex: 'rock', h: 26 },
  ],
  shortcuts: [
    { pts: [{ u: 1.45, d: 0.25 }, [724, 1176], [931, 997], [1147, 865], { u: 4.1, d: 0.3 }], hw: 44, needsBoost: false, surf: ROAD },
    { pts: [{ u: 18.75, d: 0.4 }, [2952, 2576], [2943, 2830], [2839, 3065], { u: 22.35, d: 0.35 }], hw: 62, needsBoost: true, surf: SURF.MUD },
  ],
  pads: [{ u: 1.35, d: 0 }, { u: 4.5, d: 0.35 }, { u: 4.5, d: -0.35 }, { u: 11.2, d: 0.2 }, { u: 17.4, d: 0 }, { u: 24.3, d: -0.3 }],
  ramps: [{ u: 13.35, d: -0.45, w: 105, power: 185 }, { u: 18.55, d: 0.42, w: 110, power: 188 }, { x: 2937, y: 2849, ang: 1.75, w: 90, power: 185 }],
  via: [{ u: 1.35, d: 0 }, { u: 11.2, d: 0.2 }, { u: 17.4, d: 0 }, { u: 24.3, d: -0.3 }],
  lineMargin: 38,
  boxes: [{ u: 0.8, n: 5 }, { u: 4.15, n: 5 }, { u: 7.45, n: 5 }, { u: 12.5, n: 4 }, { u: 16.75, n: 5 }, { u: 20.4, n: 5 }, { u: 25.4, n: 5 }],
  coins: [
    { u: 2.3, n: 5, d: -0.5 }, { at: [[771, 1129], [875, 1040], [983, 964]] }, { id: 'acquedotto', u: 5.1, n: 7, d: 0, step: 70, wave: 0.5 },
    { u: 9.1, n: 6, d: 0.5 }, { u: 11.7, n: 4, d: -0.4 }, { u: 14.6, n: 5, d: 0.45 }, { u: 18.55, ds: 120, n: 4, d: 0.42 }, { u: 21.2, n: 5, d: 0.5 }, { u: 23.5, n: 5, d: 0.3, d1: -0.3 }, { u: 26.2, n: 4, d: 0.4 },
    { id: 'colosso', off: true, at: [[2257, 1636], [2087, 1711], [1918, 1796]] },
  ],
  letters: [{ u: 1.92, d: -0.65 }, { u: 12.63, d: 0.45 }, { u: 21.38, d: -0.2 }],
  crates: [
    { u: 1.2, d: 0.7, s: 1 }, { at: [985, 960], s: 3 }, { u: 2.58, d: -0.3, s: 2 }, { u: 3.97, d: -0.7, s: 2 }, { u: 9.97, d: -0.3, s: 2 }, { u: 11.46, d: -0.65, s: 2 },
    { u: 12.89, d: 0.3, s: 1 }, { u: 14.51, d: 0.25, s: 1 }, { u: 16.01, d: 0.15, s: 1 }, { u: 17.58, d: -0.7, s: 1 }, { u: 18.57, d: -0.55, s: 3 }, { at: [2958, 2741], s: 3 },
    { u: 20.08, d: 0, s: 1 }, { u: 21.78, d: -0.3, s: 2 }, { u: 23.08, d: -0.6, s: 2 }, { u: 24.37, d: 0.2, s: 1 }, { u: 25.9, d: -0.5, s: 2 }, { u: 27.51, d: -0.55, s: 3 },
  ],
  hazards: [
    { kind: 'masso', lane: { from: 17.6, to: 21.7, d: -0.5 }, wait: 40 }, { kind: 'masso', lane: { from: 17.6, to: 21.7, d: 0.15 }, wait: 40, phase: 0.36 }, { kind: 'masso', lane: { from: 17.6, to: 21.7, d: -0.2 }, wait: 40, phase: 0.7 },
    { kind: 'masso', lane: { from: 17.6, to: 21.7, d: 0.6 }, wait: 40, phase: 0.53 },
    { kind: 'masso', pts: [{ u: 14.1, d: -1.35 }, { u: 14.15, d: 0 }, { u: 14.2, d: 1.3 }], speed: 120, wait: 70 },
    { kind: 'masso', pts: [{ u: 23.6, d: 1.3 }, { u: 23.65, d: 0 }, { u: 23.7, d: -1.3 }], speed: 130, wait: 60, phase: 0.4 },
  ],
  decals: [1.9, 3.4, 8.6, 13.7, 15.6, 20, 22.2, 26].map((u) => ({ kind: 'arrow', u })),
  scenery: [
    ...[27.6, 28.2, 28.7, 0.35, 0.95].flatMap((u) => [-1, 1].map((side) => ({ kind: 'statua', at: { u, side, off: 46 }, scale: 0.62 }))),
    ...[27.3, 28.5, 0.7, 1.45].flatMap((u) => [-1, 1].map((side) => ({ kind: 'braciere', at: { u, side, off: 34 }, scale: 0.9 }))),
    { kind: 'statua', id: 'colosso', at: [1815, 1533], scale: 2, solid: true, r: 40 },
    { kind: 'capitello', at: [2943, 1157], scale: 1.6 }, { kind: 'capitello', at: [2868, 1270], scale: 1.4 }, { kind: 'capitello', at: [3027, 1270], scale: 1.4 }, { kind: 'statua', at: [2943, 1241], scale: 1 },
    { kind: 'braciere', at: { u: 4.6, side: -1, off: 22 } }, { kind: 'braciere', at: { u: 4.6, side: 1, off: 22 } }, { kind: 'braciere', at: { u: 6.55, side: -1, off: 24 } }, { kind: 'braciere', at: { u: 6.55, side: 1, off: 24 } },
  ],
  signs: { off: 24 },
  scatter: [
    { kinds: ['capitello', 'anfora', 'rampicante'], n: 60, min: 46, max: 700, on: [GRASS], scale: [0.8, 1.4], gap: 80 },
    { kinds: ['statua'], n: 9, min: 70, max: 700, on: [GRASS], scale: [0.7, 1], gap: 190 },
    { kinds: ['isolotto'], n: 60, min: 110, max: 900, on: [VOID], scale: [0.8, 1.9], gap: 190 },
  ],
  states: {
    2: {
      add: { jumps: [...HOLES, EDGE] },
      off: { coins: ['acquedotto'] },
      detour: { arrows: [{ at: [1880, 548, 0], dir: 1 }, { u: 5.6, d: -0.5, side: 1 }, { u: 8.12, d: 0.5, side: -1 }] },
      marks: [
        { at: { u: 5.05, d: -0.4 }, r: 110, kind: 'crollo' },
        { at: { u: 5.72, d: 0.4 }, r: 110, kind: 'crollo' }, { at: { u: 8.3, d: -0.6 }, r: 120, kind: 'crollo' },
      ],
    },
    3: {
      drop: { walls: ['spallette'], scenery: ['colosso'] },
      off: { coins: ['acquedotto'] }, on: { coins: ['colosso'] },
      add: {
        jumps: [{ u: 5, gap: 640, power: 300, kind: 'glide', l: 56 }, { ...EDGE, gap: 170 }],
        pads: [{ u: 4.78, d: 0 }],
        shortcuts: [{ id: 'colosso', pts: FALLEN, hw: 42, needsBoost: false, surf: ROAD }],
        scenery: [{ kind: 'capitello', at: [2050, 1589], scale: 1.8 }, { kind: 'capitello', at: [1777, 1664], scale: 1.6 }, { kind: 'capitello', at: [2285, 1754], scale: 1.5 }],
      },
      detour: { arrows: [{ u: 4.3, d: 0 }, { u: 8.12, d: 0.5, side: -1 }, { at: [2215, 1580, -2.5], dir: -1 }] },
      marks: [
        { at: { u: 5.25 }, r: 130, kind: 'crollo' }, { at: { u: 5.8 }, r: 130, kind: 'crollo' },
        { at: [1862, 1646], r: 190, kind: 'passaggio' }, { at: [2219, 1608], r: 130, kind: 'passaggio' }, { at: { u: 8.4, d: -0.6 }, r: 140, kind: 'crollo' },
      ],
    },
  },
};
