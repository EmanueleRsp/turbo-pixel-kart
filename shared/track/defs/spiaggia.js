// Spiaggia Corallo: il promontorio in mezzo al mare, un canale da saltare, una passerella tra i granchi che taglia la cala.
// Al secondo giro la marea scende e affiora una lingua di sabbia attraverso la baia; al terzo sale: la lingua sparisce e l'acqua
// si prende mezza strada del promontorio.
import { SURF } from '../../constants.js';

const { ROAD, OFFROAD, SHALLOW, WATER } = SURF;

// Riva (dove comincia il fondale basso) e largo (dove comincia quello alto), punto per punto.
const RIVA = [[1500, 0], [1560, 260], [1900, 420], [2060, 800], [2190, 1120], [2460, 1130], [2610, 780], [2760, 420], [3060, 300], [3520, 280], [3840, 560], [3900, 960],
  [3800, 1400], [3560, 1640], [3640, 1960], [3800, 2300], [3820, 2800], [3560, 3240], [3060, 3320], [2620, 3180], [2440, 3400], [2460, 4096]];
const LARGO = [[1620, 0], [1680, 180], [2010, 330], [2180, 740], [2270, 1030], [2400, 1030], [2510, 700], [2680, 330], [3030, 190], [3560, 170], [3940, 500], [4010, 960],
  [3910, 1440], [3700, 1660], [3760, 1930], [3910, 2280], [3930, 2840], [3640, 3340], [3060, 3430], [2640, 3310], [2560, 3440], [2580, 4096]];
/** Il mare con la marea a `t`: 0 è la norma, positivo si ritira, negativo avanza. */
const mare = (t) => {
  const costa = (k) => [...RIVA.map(([x, y], i) => [x + (LARGO[i][0] - x) * k, y + (LARGO[i][1] - y) * k]), [4096, 4096], [4096, 0]];
  return [{ poly: costa(t), surf: SHALLOW }, { poly: costa(t + 1), surf: WATER }];
};
const CANALE = [[1600, 1800], [2150, 1850], [2700, 1730], [3190, 1735], [3700, 1700], [4200, 1720]];
const INTERNE = [
  { circle: [1330, 1800, 420], surf: SHALLOW }, { circle: [3150, 2620, 215], surf: SHALLOW }, { river: CANALE, hw: 86, surf: SHALLOW },
  { circle: [1330, 1800, 350], surf: WATER }, { circle: [3150, 2620, 160], surf: WATER }, { river: CANALE, hw: 56, surf: WATER },
];
const LINGUA = [{ u: 5.2, d: -0.45 }, [2060, 830], [2330, 850], [2560, 1010], { u: 8.35, d: -0.4 }];

export default {
  hw: 133,
  points: [[450, 2250], [450, 1650], [540, 1080], [860, 660], [1330, 540], [1730, 740], [1990, 1210], [2300, 1430], [2620, 1210], [2790, 860], [3060, 560],
    [3440, 540], [3640, 860], [3540, 1240], [3230, 1500], [3170, 1910], [3460, 2250], [3530, 2660], [3270, 2970], [2890, 2910], [2640, 2600], [2320, 2390],
    [1990, 2560, 123], [1960, 2950, 123], [2060, 3330], [1830, 3600], [1420, 3560], [1070, 3450], [630, 3460], [450, 3230], [450, 2720]],
  terrain: [...mare(0), ...INTERNE],
  zones: [
    { from: 6.25, to: 7.3, surf: SHALLOW, d0: -1.01, d1: -0.3 }, { from: 6.8, to: 7.15, surf: SHALLOW },
    { from: 18.4, to: 19.5, surf: SHALLOW, d0: -1.01, d1: -0.35 },
  ],
  jumps: [{ u: 14.3, gap: 86, surf: WATER, power: 172 }],
  walls: [
    { from: 29.2, to: 4.4, side: 'l', off: 40, tex: 'wood', h: 22 },
    { from: 9.1, to: 12.9, side: 'l', off: 22, tex: 'wood', h: 22 }, { from: 14, to: 15.4, side: 'l', off: 16, tex: 'wood', h: 22 }, { from: 14.05, to: 14.9, side: 'r', off: 14, tex: 'wood', h: 22 },
    { from: 16, to: 18.2, side: 'l', off: 26, tex: 'wood', h: 22 }, { from: 21, to: 23.2, side: 'r', off: 22, tex: 'rock', h: 34 },
    { from: 23.4, to: 26, side: 'l', off: 30, tex: 'wood', h: 22 }, { from: 27.3, to: 29.2, side: 'l', off: 34, tex: 'wood', h: 22 },
    { from: 30.2, to: 0.6, side: 'r', off: 30, tex: 'barrier', h: 26 },
  ],
  fence: { tex: 'rock', h: 46 },
  shortcuts: [
    { id: 'passerella', pts: [{ u: 15.4, d: 0.35 }, [3240, 2270], [3165, 2500], [3110, 2740], { u: 18.95, d: 0.45 }], hw: 42, needsBoost: false, surf: ROAD },
    { id: 'dune', pts: [{ u: 23.05, d: 0.45 }, [1850, 3230], { u: 25.55, d: 0.45 }], hw: 54, needsBoost: true, surf: OFFROAD },
  ],
  pads: [{ u: 0.55, d: 0 }, { u: 9.1, d: 0.2 }, { u: 13.75, d: 0.3 }, { u: 13.75, d: -0.3 }, { u: 20.4, d: 0.35 }, { u: 26.3, d: 0.3 }],
  ramps: [{ u: 4.25, d: 0.45, w: 112, power: 185 }],
  via: [{ u: 0.55, d: 0 }, { u: 9.1, d: 0.2 }, { u: 13.75, d: 0.3 }, { u: 20.4, d: 0.35 }, { u: 26.3, d: 0.3 }],
  boxes: [{ u: 0.95, n: 5 }, { u: 7.65, n: 5 }, { u: 12.95, n: 5 }, { u: 20.9, n: 4 }, { u: 26.8, n: 5 }],
  coins: [
    { u: 1.5, n: 5, d: 0.3 }, { u: 2.6, n: 6, d: 0.6 }, { u: 4.25, ds: 130, n: 4, d: 0.45 }, { u: 6.3, n: 5, d: 0.4 }, { u: 10.6, n: 7, d: 0.55, step: 60 },
    { u: 16.8, n: 5, d: 0.5 }, { u: 21.8, n: 5, d: -0.5 }, { u: 27.6, n: 5, d: 0.3 }, { at: [[3222, 2310], [3193, 2390], [3168, 2480], [3150, 2570], [3130, 2660]] },
    { id: 'lingua', off: true, at: [[2090, 838], [2160, 842], [2300, 850], [2380, 880], [2510, 965]] },
  ],
  letters: [{ u: 2.22, d: -0.4 }, { u: 15.2, d: 0.65 }, { u: 23.53, d: -0.7 }],
  crates: [
    { u: 1.21, d: 0.7, s: 1 }, { u: 2.71, d: -0.3, s: 3 }, { u: 4.12, d: 0, s: 1 }, { u: 5.71, d: -0.7, s: 2 }, { u: 7.44, d: 0.7, s: 2 }, { u: 9.23, d: -0.5, s: 2 },
    { u: 11.19, d: 0.1, s: 1 }, { at: [3158, 2533], s: 3 }, { u: 15.82, d: -0.45, s: 2 }, { u: 17.24, d: 0, s: 1 }, { u: 18.96, d: -0.15, s: 2 }, { u: 20.76, d: 0.7, s: 1 },
    { u: 22.66, d: 0.35, s: 1 }, { at: [1809, 3302], s: 3 }, { u: 24.45, d: -0.25, s: 2 }, { u: 26.21, d: -0.65, s: 3 }, { u: 28.21, d: 0, s: 1 }, { u: 29.54, d: -0.7, s: 2 },
  ],
  hazards: [
    { kind: 'granchio', a: { u: 5.4, d: -0.95 }, b: { u: 5.4, d: 0.95 }, period: 330 },
    { kind: 'granchio', a: { u: 8.35, d: 0.95 }, b: { u: 8.35, d: -0.8 }, period: 300, phase: 0.4 },
    { kind: 'granchio', a: [3125, 2500], b: [3200, 2518], period: 200, phase: 0.2 }, { kind: 'granchio', a: [3102, 2690], b: [3170, 2698], period: 180, phase: 0.7 },
    { kind: 'granchio', a: { u: 19.55, d: -0.95 }, b: { u: 19.55, d: 0.95 }, period: 320, phase: 0.55 },
    { kind: 'granchio', a: { u: 24.1, d: 0.95 }, b: { u: 24.1, d: -0.95 }, period: 310, phase: 0.8 },
    { kind: 'granchio', a: { u: 28.3, d: 0.95 }, b: { u: 28.3, d: -0.95 }, period: 290, phase: 0.15 },
  ],
  decals: [{ kind: 'arrow', u: 2.1 }, { kind: 'arrow', u: 10.1 }, { kind: 'arrow', u: 15.6 }, { kind: 'arrow', u: 22.4 }, { kind: 'arrow', u: 28.9 }, { kind: 'puddle', u: 7.9, d: -0.3 }, { kind: 'puddle', u: 19.8, d: -0.4 }],
  scenery: [
    { kind: 'barca', at: [1300, 1790], scale: 2.4 }, { kind: 'barca', at: [2300, 480], scale: 2 }, { kind: 'barca', at: [3950, 1980], scale: 2 },
    { kind: 'barca', at: [3300, 3640], scale: 2.2 }, { kind: 'roccia', at: [3230, 960], scale: 2, solid: true, r: 44 }, { kind: 'roccia', at: [2880, 3620], scale: 1.8 },
  ],
  scatter: [
    { kinds: ['palma'], n: 84, min: 70, max: 700, solid: true, r: 12, scale: [1.1, 1.6], gap: 95 },
    { kinds: ['ombrellone'], n: 38, min: 60, max: 340, scale: [0.9, 1.2], gap: 90 },
    { kinds: ['roccia'], n: 18, min: 90, max: 700, solid: true, r: 27, scale: [0.9, 1.4], gap: 110 },
    { kinds: ['conchiglia'], n: 44, min: 22, max: 300, scale: [0.6, 0.9], gap: 45 },
    { kinds: ['roccia'], n: 12, min: 160, max: 1400, on: [WATER], scale: [0.9, 1.5], gap: 190 },
  ],
  states: {
    2: {
      set: { terrain: [...mare(0.8), ...INTERNE] },
      on: { coins: ['lingua'] },
      add: {
        shortcuts: [{ id: 'lingua', pts: LINGUA, hw: 46, needsBoost: false, surf: ROAD }],
        hazards: [{ kind: 'granchio', a: [2170, 800], b: [2176, 880], period: 210, phase: 0.3 }, { kind: 'granchio', a: [2430, 960], b: [2480, 900], period: 190, phase: 0.6 }],
      },
      detour: { arrows: [{ at: [2015, 916, 0.6], dir: -1 }] },
      marks: [
        { at: { u: 5.4, d: -0.8 }, r: 90, kind: 'marea' },
        { at: [2200, 850], r: 110, kind: 'marea' }, { at: { u: 8.2, d: -0.8 }, r: 90, kind: 'marea' },
      ],
    },
    3: {
      set: { terrain: [...mare(-0.6), ...INTERNE] },
      add: {
        zones: [{ from: 9.6, to: 11.9, surf: SHALLOW, d0: -1.01, d1: -0.1 }],
        jumps: [{ u: 12.1, cover: [-1, -0.05], gap: 90, surf: WATER, power: 185 }],
      },
      detour: { arrows: [{ u: 9.6, d: 0.5, side: -1 }, { u: 12.05, d: 0.5, side: -1 }],
        barriers: [{ from: 4.95, to: 5.5, side: 'l', off: 40 }] },
      marks: [
        { at: { u: 5.4, d: -0.8 }, r: 90, kind: 'marea' },
        { at: [2330, 850], r: 120, kind: 'marea' }, { at: { u: 10.2, d: -0.6 }, r: 110, kind: 'marea' },
        { at: { u: 11.3, d: -0.6 }, r: 110, kind: 'marea' }, { at: { u: 12.3, d: -0.6 }, r: 100, kind: 'crollo' },
      ],
    },
  },
};
