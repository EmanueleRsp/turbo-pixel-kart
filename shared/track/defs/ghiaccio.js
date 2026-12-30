// Vetta Ghiacciata: salita tra le palle di neve, cresta stretta sul crepaccio, planata dal trampolino, giro del lago gelato e tornante di vetta.
// Al secondo giro il ghiaccio del lago si apre attorno al taglio; al terzo una valanga copre l'interno della salita, al tramonto.
import { SURF } from '../../constants.js';

const LAKE = [{ u: 9.75, d: -0.5 }, [890, 2310], [1170, 2520], [1450, 2740], { u: 13.35, d: -0.5 }];
const HOLES = [
  { circle: [980, 2580, 100], surf: SURF.WATER }, { circle: [1320, 2360, 110], surf: SURF.WATER }, { circle: [1590, 2580, 75], surf: SURF.WATER },
];
// Le lastre si staccano: acqua a filo del passaggio, da tutte e due le parti.
const CRACKED = [
  { river: [[810, 2410], [1050, 2640], [1340, 2840]], hw: 66, surf: SURF.WATER }, { river: [[1050, 2270], [1300, 2440], [1590, 2650]], hw: 70, surf: SURF.WATER },
];
const lake = (hw) => ({ id: 'lago', pts: LAKE, hw, needsBoost: false, surf: SURF.ICE });

export default {
  hw: 140,
  points: [[3490, 2390], [3490, 1780], [3400, 1150], [2990, 740], [2430, 630, 120], [1870, 680, 103], [1320, 590, 108], [860, 670, 130], [640, 1050, 135], [610, 1690, 140],
    [580, 2250, 148], [740, 2800, 148], [1160, 3150, 148], [1740, 3130, 143], [2040, 2650, 135], [1970, 2150, 133], [1910, 1670, 135], [2230, 1300, 138], [2710, 1300, 138],
    [2990, 1670, 135], [2900, 2150, 133], [2600, 2540, 130], [2520, 3010, 130], [2800, 3380, 135], [3270, 3320], [3490, 2910]],
  terrain: [
    { circle: [1240, 2520, 595], wob: 0.04, surf: SURF.ICE }, ...HOLES,
    { circle: [2520, 1740, 185], surf: SURF.MUD }, { circle: [3190, 2600, 140], surf: SURF.MUD }, { circle: [1350, 1350, 300], surf: SURF.MUD }, { circle: [2840, 980, 140], surf: SURF.MUD },
    { river: [[2360, 870], [1870, 920], [1350, 820]], hw: 96, surf: SURF.WATER },
    { river: [[0, 1440], [380, 1410], [620, 1420], [940, 1390], [1060, 1330]], hw: 190, surf: SURF.WATER },
    { river: [[2280, 2390], [2360, 2640], [2560, 2780], [2800, 2790], [2970, 2670]], hw: 54, surf: SURF.WATER },
  ],
  zones: [
    { from: 2.7, to: 3.9, surf: SURF.ICE },
    { from: 10, to: 13.6, surf: SURF.ICE },
    { from: 17.2, to: 18.8, surf: SURF.ICE },
    { from: 22.6, to: 24.2, surf: SURF.ICE, d0: -0.45, d1: 1.01 },
    { from: 1.3, to: 2.2, surf: SURF.MUD, d0: 0.66, d1: 1.01 },
    { from: 14.2, to: 15.3, surf: SURF.MUD, d0: 0.62, d1: 1.01 },
    { from: 19.6, to: 20.6, surf: SURF.MUD, d0: -1.01, d1: -0.62 },
  ],
  jumps: [
    { u: 8.28, gap: 400, surf: SURF.WATER, power: 300, kind: 'glide', l: 52 },
    { u: 21.35, gap: 84, surf: SURF.WATER, power: 168 },
  ],
  walls: [
    { side: 'r', off: 26, tex: 'ice', h: 34 },
    { from: 25, to: 1.2, side: 'l', off: 26, tex: 'ice', h: 26 }, { from: 13.7, to: 19.2, side: 'l', off: 24, tex: 'ice', h: 26 },
  ],
  fence: { tex: 'ice', h: 60 },
  open: [[1130, 2560, 450], [960, 1800, 230]], // il lago gelato si attraversa dove si vuole
  shortcuts: [
    lake(56),
    { pts: [{ u: 15.6, d: 0.4 }, [2110, 1650], [2240, 1580], [2460, 1560], [2690, 1590], [2820, 1680], { u: 19.3, d: 0.4 }], hw: 52, needsBoost: true, surf: SURF.OFFROAD },
  ],
  pads: [{ u: 0.55, d: 0.15 }, { u: 4.3, d: 0 }, { u: 7.9, d: 0.3 }, { u: 7.9, d: -0.3 }, { u: 13.9, d: -0.3 }, { u: 20.6, d: 0.3 }, { u: 20.6, d: -0.3 }, { u: 24.7, d: -0.3 }, { x: 2380, y: 1562, ang: -0.05, w: 80 }],
  ramps: [{ u: 15.7, d: -0.35, w: 112, power: 185 }],
  via: [{ u: 0.55, d: 0.15 }, { u: 24.7, d: -0.3 }],
  boxes: [{ u: 0.95, n: 5 }, { u: 4.1, n: 4 }, { u: 10.4, n: 5 }, { u: 15.42, n: 4 }, { u: 19.5, n: 5 }],
  coins: [
    { u: 1.4, n: 5, d: -0.3, d1: -0.6 }, { id: 'salita', u: 2.55, n: 5, d: -0.55 }, { u: 5.2, n: 5, d: 0, wave: 0.35 }, { u: 11.2, n: 6, d: -0.6 },
    { u: 14.6, n: 4, d: -0.3 }, { u: 17.2, n: 5, d: 0.55 }, { u: 22.3, n: 4, d: 0.3 }, { at: [LAKE[1], [1030, 2420], LAKE[2], [1310, 2630], LAKE[3]] },
  ],
  letters: [{ u: 3.65, d: 0.7 }, { u: 10.47, d: 0.7 }, { u: 18.94, d: -0.4 }],
  crates: [
    { u: 1.18, d: -0.7, s: 2 }, { u: 3.11, d: 0.4, s: 1 }, { u: 4.54, d: -0.7, s: 1 }, { u: 5.43, d: -0.7, s: 1 }, { u: 6.68, d: 0.2, s: 2 }, { at: [1245, 2580], s: 3 },
    { u: 10.27, d: -0.7, s: 2 }, { u: 11.61, d: 0.15, s: 1 }, { u: 12.76, d: -0.05, s: 1 }, { u: 13.84, d: 0.15, s: 2 }, { u: 15.2, d: -0.7, s: 2 }, { at: [2467, 1560], s: 3 },
    { u: 17, d: 0, s: 1 }, { u: 18.39, d: -0.2, s: 3 }, { u: 19.91, d: -0.4, s: 3 }, { u: 22.23, d: 0.15, s: 2 }, { u: 23.57, d: -0.05, s: 1 }, { u: 24.98, d: 0.5, s: 2 },
  ],
  hazards: [
    { kind: 'palladineve', pts: [{ u: 1.75, side: 1, off: 10 }, { u: 1.9, d: 0 }, { u: 1.95, side: -1, off: 150 }], wait: 90 },
    { kind: 'palladineve', pts: [{ u: 3, side: 1, off: 10 }, { u: 3.15, d: 0 }, { u: 3.2, side: -1, off: 150 }], wait: 120, phase: 0.45 },
    { kind: 'palladineve', pts: [{ u: 14.55, side: 1, off: 10 }, { u: 14.7, d: 0 }, { u: 14.75, side: -1, off: 8 }], wait: 110, phase: 0.7 },
    { kind: 'palladineve', pts: [{ u: 22.7, side: 1, off: 8 }, { u: 22.85, d: 0 }, { u: 22.9, side: -1, off: 130 }], wait: 110, phase: 0.2 },
    { kind: 'palladineve', pts: [{ u: 23.8, side: 1, off: 8 }, { u: 23.9, d: 0 }, { u: 23.95, side: -1, off: 150 }], wait: 130, phase: 0.6 },
    { kind: 'palladineve', pts: [{ u: 17.75, side: -1, off: 10 }, { u: 17.9, d: 0 }, { u: 17.95, side: 1, off: 10 }], wait: 140, phase: 0.35 },
  ],
  decals: [{ kind: 'arrow', u: 1.8 }, { kind: 'arrow', u: 6.7 }, { kind: 'arrow', u: 9.7 }, { kind: 'arrow', u: 16.3 }, { kind: 'arrow', u: 22.5 }, { kind: 'crack', u: 10.9, d: 0.4 }, { kind: 'crack', u: 12.1, d: -0.2 }, { kind: 'crack', u: 3.4, d: 0.2 }],
  scenery: [
    { kind: 'pupazzo', at: [3120, 2280], scale: 1.6, solid: true, r: 32 }, { kind: 'pupazzo', at: [3230, 1980], scale: 1.4, solid: true, r: 28 }, { kind: 'pupazzo', at: [980, 1540], scale: 1.5, solid: true, r: 28 },
    { kind: 'iceberg', at: [1320, 2360], scale: 1.3 }, { kind: 'iceberg', at: [980, 2590], scale: 1 }, { kind: 'iceberg', at: [400, 1390], scale: 1.3 },
    { kind: 'cristallo', at: [2450, 1870], scale: 2.2, solid: true, r: 46 }, { kind: 'cristallo', at: [1540, 1720], scale: 2, solid: true, r: 44 }, { kind: 'cristallo', at: [3100, 1240], scale: 1.8, solid: true, r: 40 },
    { kind: 'bandiera', at: [770, 2180], scale: 1.2 }, { kind: 'bandiera', at: [765, 2385], scale: 1.2 },
    ...[0.12, 0.45, 21.2].map((u) => ({ kind: 'bandiera', at: { u, side: -1, off: 44 }, scale: 1.1 })), ...[-1, 1].map((side) => ({ kind: 'bandiera', at: { u: 8.2, side, off: 14 }, scale: 1.3 })),
  ],
  scatter: [
    { kinds: ['pino'], n: 120, min: 70, max: 900, solid: true, r: 14, scale: [1.1, 1.8], gap: 95 },
    { kinds: ['cristallo'], n: 22, min: 60, max: 500, solid: true, r: 20, scale: [0.8, 1.3], gap: 120 },
    { kinds: ['bandiera', 'pupazzo'], n: 14, min: 44, max: 300, scale: [0.9, 1.1], gap: 150 },
  ],
  states: {
    2: {
      drop: { shortcuts: ['lago'] },
      add: { terrain: CRACKED, shortcuts: [lake(42)] },
      detour: { arrows: [{ at: [775, 2330, 1.45], dir: -1 }] },
      marks: [
        { at: [920, 2350], r: 130, kind: 'crollo' },
        { at: [1190, 2550], r: 130, kind: 'crollo' }, { at: [1470, 2750], r: 130, kind: 'crollo' },
      ],
    },
    3: {
      set: { mood: 'tramonto' },
      drop: { shortcuts: ['lago'] },
      add: {
        shortcuts: [lake(42)],
        terrain: [...CRACKED, { circle: [3110, 1150, 160], surf: SURF.MUD }],
        zones: [{ from: 2.32, to: 2.66, d0: -1.01, d1: -0.08, surf: SURF.MUD }],
        ramps: [{ u: 2.2, d: -0.55, w: 112, power: 190 }],
        scenery: [{ kind: 'iceberg', at: { u: 2.34, side: -1, off: 46 }, scale: 1.1, solid: true, r: 26 }, { kind: 'iceberg', at: { u: 2.55, side: -1, off: 60 }, scale: 1.5, solid: true, r: 34 }, { kind: 'iceberg', at: { u: 2.78, side: -1, off: 46 }, scale: 1, solid: true, r: 26 }],
        hazards: [{ kind: 'palladineve', pts: [{ u: 2.5, side: 1, off: 10 }, { u: 2.55, d: 0.3 }, { u: 2.6, side: -1, off: 150 }], wait: 150, phase: 0.3 }],
      },
      off: { coins: ['salita'] },
      detour: { arrows: [{ u: 2.18, d: 0.5, side: -1 }] },
      marks: [{ at: { u: 2.45, d: -0.6 }, r: 150, kind: 'crollo' }],
    },
  },
};
