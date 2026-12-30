// Laguna del Faro: si parte di giorno con l'acqua alta, si arriva di notte a laguna asciutta.
// Primo giro: il pontile gira largo attorno al faro. Secondo: la marea cala, è il tramonto e affiora una secca che taglia la curva.
// Terzo: la laguna è vuota, è notte, e la strada scende sul fondale, tra le pozze e lo scafo di un relitto.
import { SURF } from '../../constants.js';

const { OFFROAD: SAND, WATER, SHALLOW, MUD, ROAD } = SURF;
const FARO = [2700, 1350];

const basin = [[2380, 3080], [2900, 2960], [3240, 2700], [3330, 2380], [3300, 2150], [3900, 2050], [4096, 1900], [4096, 0], [1700, 0], [1560, 620], [1640, 1300], [1760, 1700], [2030, 1900], [2060, 2300], [1960, 2480], [2050, 2760]];
const sea = [{ poly: [[0, 3760], [900, 3700], [1700, 3740], [2600, 3700], [3300, 3560], [3760, 3240], [3860, 2700], [3820, 2200], [4096, 2100], [4096, 4096], [0, 4096]], surf: WATER }];
const canals = [
  { river: [[1720, 2180], [1500, 2060], [1420, 1880]], hw: 46, surf: SHALLOW }, { circle: [1480, 2080, 120], surf: SHALLOW }, { circle: [1520, 1700, 90], surf: SHALLOW },
  { circle: [780, 1900, 150], surf: SHALLOW, wob: 0.12 }, { circle: [800, 2640, 130], surf: MUD, wob: 0.12 }, { circle: [1420, 3080, 170], surf: SHALLOW, wob: 0.12 }, { circle: [1420, 3080, 120], surf: WATER, wob: 0.12 },
];
const isle = [{ circle: [...FARO, 300], surf: SAND, wob: 0.08 }];

const pier = [[3560, 2230, 108], [3550, 1720, 108], [3400, 1200, 120], [3060, 820, 125], [2560, 690, 125], [2080, 880, 130], [1900, 1300, 130], [1960, 1640, 130]];
const seabed = [[3230, 2340, 120], [2800, 2260, 120], [2590, 2010, 130], [2820, 1790, 120], [3200, 1560, 120], [3120, 980, 125], [2560, 800, 130], [2060, 1200, 130]];
const route = (mid) => [[1500, 3500], [2150, 3500, 138], [2750, 3420, 138], [3250, 3190, 130], [3530, 2740, 120], ...mid, [2140, 1880], [2100, 2300], [1700, 2560, 135], [1240, 2420, 135],
  [1080, 1960], [1240, 1480], [1120, 1000], [700, 780, 130], [400, 1120, 130], [420, 1700], [570, 2250, 113], [430, 2800, 120], [560, 3290], [980, 3490]];

export default {
  base: SAND,
  hw: 125,
  points: route(pier),
  mood: 'giorno',
  terrain: [...sea, { poly: basin, surf: WATER }, ...canals, ...isle],
  fence: { tex: 'wood', h: 30 },
  walls: [
    { from: 25, to: 2.2, side: 'r', off: 20, tex: 'barrier', h: 24 }, { from: 25.4, to: 1.8, side: 'l', off: 24, tex: 'wood', h: 24 },
    { from: 2.2, to: 4.3, side: 'r', off: 16, tex: 'wood', h: 22 },
    { id: 'pontile', from: 4.4, to: 7.4, side: 'r', off: 10, tex: 'wood', h: 20 }, { id: 'pontile', from: 4.7, to: 5.9, side: 'l', off: 10, tex: 'wood', h: 20 },
    { id: 'pontile', from: 7.2, to: 12.4, side: 'l', off: 10, tex: 'wood', h: 20 },
    { from: 13.8, to: 15.9, side: 'l', off: 24, tex: 'wood', h: 22 }, { from: 17.9, to: 21.6, side: 'r', off: 26, tex: 'wood', h: 24 },
    { from: 22.4, to: 24.8, side: 'both', off: 18, tex: 'wood', h: 24 },
  ],
  shortcuts: [
    { pts: [{ u: 14.35, d: 0.35 }, [1775, 2275], [1530, 1930], [1385, 1645], { u: 18.45, d: 0.35 }], hw: 62, needsBoost: true, surf: SAND },
    { pts: [{ u: 19.05, d: -0.3 }, [880, 1010], [680, 1270], { u: 22.3, d: -0.4 }], hw: 48, needsBoost: false, surf: ROAD },
  ],
  pads: [{ u: 1.1, d: 0 }, { u: 4.6, d: 0 }, { u: 13.4, d: 0 }, { u: 17.4, d: -0.2 }, { u: 23.2, d: 0.2 }, { x: 1640, y: 2130, ang: -2.25 }],
  ramps: [{ u: 14.2, d: -0.5, w: 105, power: 185 }, { u: 22.6, d: 0.45, w: 105, power: 185 }, { x: 1490, y: 1930, ang: -2.05, w: 88, power: 185 }],
  via: [{ u: 1.1, d: 0 }, { u: 4.6, d: 0 }, { u: 13.4, d: 0 }, { u: 17.4, d: -0.2 }],
  boxes: [{ u: 0.8, n: 5 }, { u: 3.6, n: 5 }, { u: 13, n: 5 }, { u: 16.1, n: 5 }, { u: 19.05, n: 5 }, { u: 23.6, n: 4 }, { id: 'pontile', u: 8, n: 5 }, { id: 'fondale', off: true, u: 9.05, n: 5 }],
  coins: [
    { u: 2.3, n: 4, d: 0.4 }, { id: 'pontile', u: 5.2, n: 6, d: 0, step: 70, wave: 0.5 }, { id: 'pontile', u: 9.7, n: 6, d: -0.45 }, { u: 13.75, n: 4, d: 0.3 }, { u: 14.2, ds: 130, n: 4, d: -0.5 },
    { u: 16.6, n: 6, d: 0.45 }, { u: 18.4, n: 5, d: 0.3, d1: -0.3 }, { u: 20.6, n: 5, d: -0.5 }, { at: [[800, 1100], [690, 1255], [600, 1420]] }, { u: 24.1, n: 4, d: 0, wave: 0.4 },
    { id: 'fondale', off: true, u: 6.4, n: 6, d: 0.45 }, { id: 'fondale', off: true, u: 10.3, n: 6, d: -0.45 }, { id: 'secca', off: true, at: [[3280, 1390], [3080, 1160], [2860, 1025]] },
  ],
  letters: [{ u: 3.88, d: 0.7 }, { u: 13.86, d: -0.65 }, { u: 20.62, d: 0.3 }],
  crates: [
    { u: 1.08, d: 0.7, s: 1 }, { u: 1.91, d: 0.7, s: 1 }, { u: 2.85, d: 0.5, s: 1 }, { u: 4.02, d: 0.4, s: 2 }, { u: 13.69, d: -0.65, s: 2 }, { at: [1459, 1885], s: 3 },
    { u: 15.27, d: 0, s: 1 }, { u: 16.53, d: -0.3, s: 3 }, { u: 17.57, d: 0.7, s: 1 }, { u: 18.6, d: 0.25, s: 2 }, { at: [652, 1333], s: 3 }, { u: 19.8, d: 0.15, s: 2 },
    { u: 20.95, d: 0.15, s: 2 }, { u: 21.91, d: 0.55, s: 2 }, { u: 22.82, d: -0.5, s: 3 }, { u: 23.96, d: 0.4, s: 2 }, { u: 24.98, d: 0.15, s: 1 }, { u: 26.52, d: -0.7, s: 1 },
  ],
  hazards: [
    { kind: 'medusa', id: 'pontile', a: { u: 6.45, d: -1.3 }, b: { u: 6.45, d: 1 }, period: 525 }, { kind: 'medusa', id: 'pontile', a: { u: 8.6, d: 1.3 }, b: { u: 8.6, d: -1 }, period: 475, phase: 0.3 },
    { kind: 'medusa', id: 'pontile', a: { u: 10.7, d: -1.2 }, b: { u: 10.7, d: 1.2 }, period: 500, phase: 0.6 },
    { kind: 'medusa', a: { u: 15.4, d: 1.2 }, b: { u: 15.4, d: -1.1 }, period: 450, phase: 0.1 }, { kind: 'medusa', a: { u: 16.7, d: -1.2 }, b: { u: 16.7, d: 1.2 }, period: 500, phase: 0.25 }, { kind: 'medusa', a: { u: 17.8, d: -1.2 }, b: { u: 17.8, d: 1.2 }, period: 525, phase: 0.5 },
    { kind: 'medusa', a: { u: 23.9, d: -0.8 }, b: { u: 23.9, d: 0.8 }, period: 475, phase: 0.8 },
  ],
  decals: [2.8, 6.8, 10.6, 14.9, 17.4, 20.2, 21.8, 24.6].map((u) => ({ kind: 'arrow', u })),
  scenery: [
    { kind: 'faro', at: FARO, scale: 1.7, solid: true, r: 50 },
    ...[26.3, 0.4, 1.3].map((u) => ({ kind: 'lampara', at: { u, side: 1, off: 36 }, scale: 1 })), ...[3, 3.9, 13.6, 15.8, 18.6, 21.2].map((u) => ({ kind: 'lampara', at: { u, side: 1, off: 40 }, scale: 1 })),
    { kind: 'barca', at: [1950, 3800], scale: 1.3 }, { kind: 'barca', at: [2650, 3780], scale: 1.1 }, { kind: 'barca', at: [1000, 3850], scale: 1.4 },
  ],
  signs: { off: 30 },
  scatter: [
    { kinds: ['canne'], n: 90, min: 34, max: 520, on: [SAND, SHALLOW, MUD], scale: [0.8, 1.4], gap: 60 },
    { kinds: ['boa'], n: 26, min: 60, max: 800, on: [WATER], scale: [0.8, 1.2], gap: 170 },
    { kinds: ['pontile'], n: 14, min: 90, max: 700, on: [WATER], scale: [0.9, 1.2], gap: 260 },
    { kinds: ['roccia'], n: 26, min: 90, max: 900, solid: true, r: 20, scale: [0.9, 1.5], gap: 150 }, { kinds: ['conchiglia'], n: 26, min: 40, max: 500, scale: [0.7, 1], gap: 90 },
  ],
  states: {
    2: {
      set: { mood: 'tramonto' },
      add: {
        terrain: [{ circle: [...FARO, 430], surf: SHALLOW, wob: 0.08 }, ...isle, { circle: [2200, 1500, 150], surf: SHALLOW, wob: 0.1 }],
        shortcuts: [
          { id: 'secca', pts: [{ u: 5.9, d: -0.4 }, [3290, 1400], [3040, 1120], [2800, 940], { u: 9.2, d: -0.25 }], hw: 66, needsBoost: true, surf: SHALLOW },
        ],
      },
      on: { coins: ['secca'] },
      detour: { arrows: [{ at: [3600, 1370, -1.8], dir: -1 }, { at: [3290, 1290, -1.8], dir: -1 }] },
      marks: [
        { at: [3280, 1360], r: 130, kind: 'marea' }, { at: [3000, 1040], r: 130, kind: 'marea' },
      ],
    },
    3: {
      set: { mood: 'notte', points: route(seabed) },
      drop: { walls: ['pontile'], hazards: ['pontile'] }, off: { coins: ['pontile'], boxes: ['pontile'] }, on: { coins: ['fondale'], boxes: ['fondale'] },
      add: {
        terrain: [
          { poly: [[2400, 3200], [2950, 3080], [3330, 2800], [3420, 2380], [3400, 2080], [3740, 2020], [3800, 1700], [3720, 1050], [3420, 600], [2900, 440], [2300, 440], [1760, 640], [1500, 900], [1560, 1500], [1600, 2080], [1580, 2380], [1880, 2820]], surf: SAND },
          { circle: [2480, 2560, 210], surf: SHALLOW, wob: 0.14 }, { circle: [2960, 2620, 120], surf: SHALLOW, wob: 0.14 }, { circle: [3480, 1760, 110], surf: SHALLOW, wob: 0.14 }, { circle: [2860, 2020, 90], surf: SHALLOW, wob: 0.14 },
          { circle: [2420, 1200, 90], surf: SHALLOW, wob: 0.14 }, { circle: [3460, 1180, 100], surf: MUD, wob: 0.14 }, { circle: [2380, 2280, 100], surf: MUD, wob: 0.14 },
        ],
        hazards: [{ kind: 'medusa', a: { u: 5.4, d: -1.2 }, b: { u: 5.4, d: 1.2 }, period: 500 }, { kind: 'medusa', a: { u: 9.4, d: 1.3 }, b: { u: 9.4, d: -1.3 }, period: 475, phase: 0.3 }, { kind: 'medusa', a: { u: 11.4, d: -1.2 }, b: { u: 11.4, d: 1.2 }, period: 525, phase: 0.6 }],
        scenery: [
          ...[8.5, 8.68, 8.86].map((u) => ({ kind: 'relitto', at: { u, d: 0 }, scale: 1.55 })),
          ...[4.7, 5.5, 6.3, 7.4, 8.2, 9.3, 10.2, 11, 11.9].map((u, i) => ({ kind: 'lampara', at: { u, side: i % 2 ? 1 : -1, off: 30 }, scale: 1 })),
          ...[[3560, 2050], [3545, 1850], [3540, 1640], [3490, 1430], [3420, 1250], [2960, 640], [2600, 600]].map((at) => ({ kind: 'pontile', at, scale: 1.2 })),
          { kind: 'barca', at: [2560, 2560], scale: 1.4 }, { kind: 'barca', at: [3440, 1400], scale: 1.2 },
        ],
        shortcuts: [{ id: 'scafo', pts: [{ u: 5.6, d: 0.35 }, [2960, 2070], [2930, 1880], { u: 8.2, d: 0.3 }], hw: 60, needsBoost: true, surf: MUD }],
      },
      detour: { arrows: [{ u: 3.12, d: -0.5, side: 1 }, { u: 4.25, d: -0.5, side: 1 }], barriers: [{ from: 3.9, to: 4.9, side: 'r', off: 16 }] },
      marks: [
        { at: [3240, 2260], r: 150, kind: 'marea' }, { at: [2750, 2260], r: 150, kind: 'marea' }, { at: [2680, 1900], r: 150, kind: 'marea' },
        { at: [3140, 1600], r: 150, kind: 'marea' }, { at: [3160, 1100], r: 150, kind: 'marea' }, { at: [2700, 840], r: 150, kind: 'marea' },
        { at: [2140, 1100], r: 150, kind: 'marea' }, { at: [2100, 1600], r: 150, kind: 'marea' }, { at: [2500, 2620], r: 170, kind: 'marea' },
      ],
    },
  },
};
