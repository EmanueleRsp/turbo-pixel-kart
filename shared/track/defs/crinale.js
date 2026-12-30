// Discesa del Crinale: tre discese diverse dalla stessa cima. Il rientro in quota è sempre quello, il versante cambia a ogni giro.
// Primo giro: la cresta, larga vista e niente sotto. Secondo: i tornanti nel bosco. Terzo: il ghiacciaio, con un crepaccio da planare.
import { SURF } from '../../constants.js';

const { VOID, OFFROAD: GRASS, MUD: SNOW, ICE, ROAD } = SURF;

const slopes = {
  cresta: [[860, 3200, 115], [1380, 3500, 110], [1980, 3540, 110], [2540, 3380, 115], [2790, 2900, 125], [2420, 2500, 130], [2080, 2060, 125], [2480, 1730, 125], [2960, 1870, 125], [3350, 1900, 130]],
  bosco: [[1060, 3000, 125], [1480, 2740, 130], [1330, 2240, 130], [1700, 1860, 130], [2130, 2160, 125], [2060, 2720, 125], [2340, 3220, 130], [2900, 3180, 130], [3080, 2640, 125], [3390, 2160, 125]],
  ghiaccio: [[960, 3040, 125], [1440, 2860, 125], [1860, 2480, 130], [2280, 2080, 140], [2820, 1960, 140], [2990, 2450, 130], [2760, 2960, 130], [3040, 3420, 130], [3540, 3180, 130], [3620, 2400, 125]],
};
const route = (slope) => [[420, 1500], [410, 2080], [600, 2640], ...slope, [3560, 1560], [3620, 1040], [3340, 600, 130], [2800, 440, 130], [2380, 740], [2240, 1200], [1780, 1400, 135], [1340, 1160, 135],
  [1300, 660], [960, 420], [560, 560], [400, 1000]];

const plateau = { poly: [[180, 700], [420, 280], [1000, 180], [1560, 280], [1860, 520], [2200, 260], [2900, 180], [3560, 340], [3880, 900], [3840, 1700], [3900, 2500], [3800, 3340], [3160, 3720], [2560, 3700], [2000, 3760], [1300, 3740], [660, 3420], [240, 2800], [160, 1700]], surf: GRASS };
const gorge = { poly: [[1180, 3190], [1440, 3040], [1860, 3040], [2100, 3200], [2040, 3370], [1420, 3320]], surf: VOID };
const drops = [{ poly: [[660, 1180], [900, 1130], [1080, 1330], [1200, 1720], [900, 2160], [700, 1760]], surf: VOID }, { poly: [[2700, 800], [3080, 820], [3280, 1180], [3120, 1500], [2700, 1420], [2520, 1140]], surf: VOID }, gorge];
const firn = [{ circle: [1080, 640, 90], surf: SNOW, wob: 0.14 }, { circle: [1990, 720, 150], surf: SNOW, wob: 0.14 }, { circle: [2560, 620, 120], surf: SNOW, wob: 0.14 }, { circle: [3700, 1300, 120], surf: SNOW, wob: 0.14 }, { circle: [300, 2400, 110], surf: SNOW, wob: 0.14 }];
const ground = [plateau, ...drops, ...firn];

export default {
  base: VOID,
  hw: 123,
  points: route(slopes.cresta),
  terrain: [...ground,
    { poly: [[860, 3420], [1360, 3640], [1980, 3680], [2640, 3500], [3000, 3180], [3240, 3400], [3100, 4096], [600, 4096]], surf: VOID }, { poly: [[2160, 3260], [2500, 3160], [2580, 2900], [2300, 2720], [1900, 2860], [1860, 3040]], surf: VOID }],
  fence: false,
  walls: [
    { from: 24, to: 1.7, side: 'both', off: 18, tex: 'wood', h: 22 }, { from: 21.2, to: 24, side: 'r', off: 24, tex: 'rock', h: 24 },
    { from: 13.2, to: 16.2, side: 'r', off: 26, tex: 'rock', h: 24 }, { from: 18.2, to: 19.4, side: 'l', off: 24, tex: 'rock', h: 24 },
    { id: 'cresta', from: 2.4, to: 3.6, side: 'r', off: 22, tex: 'rock', h: 24 }, { id: 'cresta', from: 6.2, to: 8.1, side: 'l', off: 24, tex: 'rock', h: 24 }, { id: 'cresta', from: 9.2, to: 10.7, side: 'r', off: 24, tex: 'wood', h: 22 },
  ],
  bands: [],
  shortcuts: [
    { pts: [{ u: 13.6, d: -0.4 }, [3420, 960], [3170, 690], { u: 16.1, d: -0.45 }], hw: 44, needsBoost: false, surf: ROAD },
    { pts: [{ u: 19.55, d: -0.3 }, [1230, 1090], [930, 890], [690, 810], { u: 23.6, d: -0.35 }], hw: 62, needsBoost: true, surf: SNOW },
  ],
  pads: [{ u: 1.1, d: 0 }, { u: 13.4, d: 0 }, { u: 17.6, d: 0 }, { u: 22.5, d: 0 }],
  ramps: [{ u: 16.85, d: 0.4, w: 108, power: 185 }, { u: 20.6, d: -0.4, w: 108, power: 185 }, { x: 1080, y: 987, ang: -2.55, w: 88, power: 185 }],
  via: [{ u: 1.1, d: 0 }, { u: 13.4, d: 0 }, { u: 17.6, d: 0 }],
  jumps: [{ id: 'cresta', u: 4.35, gap: 92, power: 195 }, { id: 'cresta', u: 5.2, gap: 92, power: 195, cover: [0.08, 1.1] }],
  boxes: [{ u: 0.8, n: 5 }, { u: 3.2, n: 5 }, { u: 6.6, n: 5 }, { u: 10.2, n: 5 }, { u: 14.7, n: 5 }, { u: 18.6, n: 5 }, { u: 22.8, n: 5 }],
  coins: [
    { u: 1.4, n: 5, d: 0.4 }, { u: 3.7, n: 5, d: 0, wave: 0.4 }, { u: 7.4, n: 6, d: 0.4 }, { u: 9.4, n: 5, d: -0.4 }, { u: 12.2, n: 5, d: 0.3 }, { at: [[3490, 1060], [3360, 880], [3200, 712]] },
    { u: 16.85, ds: 125, n: 4, d: 0.4 }, { u: 19.6, n: 6, d: 0.5 }, { u: 23.4, n: 5, d: -0.4 },
  ],
  letters: [{ u: 1.41, d: -0.7 }, { u: 13.75, d: 0.65 }, { u: 18.22, d: -0.7 }],
  crates: [
    { u: 1.04, d: 0.7, s: 1 }, { u: 1.41, d: -0.7, s: 1 }, { u: 13.49, d: 0.6, s: 1 }, { at: [3243, 751], s: 3 }, { u: 13.89, d: 0.5, s: 1 }, { u: 14.62, d: 0.3, s: 2 },
    { u: 15.44, d: 0.2, s: 2 }, { u: 16.13, d: 0.15, s: 2 }, { u: 17.38, d: 0.65, s: 3 }, { u: 18.08, d: -0.55, s: 2 }, { u: 19.01, d: 0, s: 1 }, { at: [1025, 943], s: 3 },
    { u: 19.74, d: -0.25, s: 3 }, { u: 20.59, d: 0.65, s: 1 }, { u: 21.42, d: 0.2, s: 1 }, { u: 22.34, d: 0.2, s: 2 }, { u: 23.46, d: 0.4, s: 2 }, { u: 24.39, d: -0.7, s: 2 },
  ],
  hazards: [
    { kind: 'slitta', lane: { from: 14.3, to: 17.8, d: 0.45 }, wait: 60 }, { kind: 'slitta', lane: { from: 19, to: 22.4, d: -0.35 }, wait: 80, phase: 0.4 }, { kind: 'slitta', lane: { from: 19, to: 22.4, d: 0.2 }, wait: 80, phase: 0.8 },
    { kind: 'slitta', lane: { from: 19, to: 22.4, d: 0.65 }, wait: 80, phase: 0.2 },
    { kind: 'slitta', lane: { from: 6.4, to: 9.6, d: -0.4 }, wait: 70, phase: 0.2 }, { kind: 'slitta', lane: { from: 6.4, to: 9.6, d: 0.35 }, wait: 70, phase: 0.65 },
  ],
  decals: [2.6, 6.1, 8.2, 12.4, 15.2, 17.4, 19.5, 21.9, 23.7].map((u) => ({ kind: 'arrow', u })),
  scenery: [
    { kind: 'baita', at: [820, 2560], scale: 1.4, solid: true, r: 44 }, { kind: 'baita', at: [1950, 1173], scale: 1.2, solid: true, r: 38 },
    ...[24.6, 0.4, 1.3].flatMap((u) => [-1, 1].map((side) => ({ kind: 'bandierina', at: { u, side, off: 36 }, scale: 1 }))),
    { kind: 'funivia', at: [760, 1500], scale: 1.6 }, { kind: 'funivia', at: [1555, 2130], scale: 1.6 }, { kind: 'funivia', at: [2300, 1500], scale: 1.6 }, { kind: 'funivia', at: [3000, 1120], scale: 1.6 },
  ],
  signs: { off: 30 },
  scatter: [
    { kinds: ['abete'], n: 95, min: 70, max: 900, on: [GRASS], solid: true, r: 14, scale: [1, 1.5], gap: 105 },
    { kinds: ['spuntone'], n: 34, min: 60, max: 900, on: [GRASS, SNOW], solid: true, r: 20, scale: [0.9, 1.5], gap: 150 },
    { kinds: ['bandierina'], n: 26, min: 30, max: 160, on: [GRASS, SNOW], scale: [0.8, 1], gap: 150 },
  ],
  states: {
    2: {
      set: { points: route(slopes.bosco), terrain: ground },
      drop: { walls: ['cresta'], jumps: ['cresta'] },
      add: {
        walls: [{ from: 2.4, to: 3.8, side: 'r', off: 24, tex: 'wood', h: 22 }, { from: 5.2, to: 7.4, side: 'l', off: 28, tex: 'wood', h: 22 }, { from: 8.4, to: 10.6, side: 'l', off: 28, tex: 'wood', h: 22 }],
        shortcuts: [{ id: 'sottobosco', pts: [{ u: 4.15, d: 0.4 }, [1620, 2400], [1800, 2160], { u: 7.2, d: 0.4 }], hw: 60, needsBoost: true, surf: GRASS }],
        ramps: [{ u: 7.6, d: 0.35, w: 108, power: 188 }],
      },
      // La cresta non c'è più: si piega a sinistra, e una transenna sta dove cominciava. Prende il posto di un tratto dello steccato, alla stessa distanza.
      detour: { arrows: [{ u: 1.02, d: -0.5 }], barriers: [{ from: 2.4, to: 3.1, side: 'r', off: 24, h: 26 }] },
      marks: [
        { at: { u: 2.9 }, r: 140, kind: 'passaggio' }, { at: [1480, 2740], r: 150, kind: 'passaggio' }, { at: [1700, 1900], r: 150, kind: 'passaggio' },
        { at: [1980, 3540], r: 150, kind: 'crollo' }, { at: [2300, 3260], r: 150, kind: 'passaggio' }, { at: [3000, 2900], r: 150, kind: 'passaggio' },
      ],
    },
    3: {
      set: {
        points: route(slopes.ghiaccio),
        terrain: [...ground, { poly: [[1100, 2700], [1560, 2560], [1980, 1980], [2300, 1760], [2960, 1700], [3240, 2100], [3220, 2600], [2960, 2960], [2700, 2700], [2500, 2360], [2060, 2700], [1700, 3000], [1240, 3020]], surf: SNOW }],
      },
      drop: { walls: ['cresta'], jumps: ['cresta'] },
      add: {
        walls: [{ from: 2.4, to: 3.4, side: 'r', off: 24, tex: 'ice', h: 24 }, { from: 6.4, to: 8.3, side: 'l', off: 28, tex: 'ice', h: 24 }, { from: 9.6, to: 11.4, side: 'r', off: 26, tex: 'rock', h: 24 }],
        zones: [{ from: 7, to: 8.7, surf: ICE }],
        jumps: [{ u: 4.45, gap: 640, power: 300, kind: 'glide', l: 56 }],
        pads: [{ u: 4.2, d: 0 }],
      },
      // A sinistra come nel bosco, con la stessa transenna, poi dritti sulla rampa invece del tornante.
      detour: { arrows: [{ u: 1.02, d: -0.5 }, { u: 4.1, d: 0 }], barriers: [{ from: 2.4, to: 3.1, side: 'r', off: 24, h: 26 }] },
      marks: [
        { at: { u: 3 }, r: 140, kind: 'passaggio' }, { at: [1640, 2680], r: 150, kind: 'crollo' }, { at: [2120, 2220], r: 150, kind: 'crollo' },
        { at: [2820, 2000], r: 150, kind: 'passaggio' }, { at: [2900, 2700], r: 150, kind: 'passaggio' }, { at: [3000, 3360], r: 150, kind: 'passaggio' }, { at: [3600, 2800], r: 150, kind: 'passaggio' },
      ],
    },
  },
};
