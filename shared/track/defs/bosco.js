// Bosco Stregato: tornanti nel buio, tre passerelle quasi senza sponde sopra il burrone, la palude, zucche e pipistrelli.
// Al secondo giro si apre il cancello del cimitero e si taglia tra le lapidi; al terzo crolla mezza passerella: rampa o fila indiana.
import { SURF } from '../../constants.js';

const { ROAD, MUD, VOID } = SURF;
const BURRONE = [[1800, 0], [1740, 400], [1690, 740], [1720, 1200], [1620, 1700], [1560, 1980], [1610, 2300], [1600, 2600], [1640, 2860]];
const CIMITERO = [{ u: 1.75, d: 0.4 }, [1250, 3340], [1130, 3080], [1190, 2810], { u: 5.55, d: 0.4 }];

export default {
  hw: 118,
  points: [[2240, 3500], [1800, 3520], [1360, 3500], [1000, 3270], [900, 2900], [1150, 2620], [1600, 2580, 105], [2050, 2600], [2350, 2400], [2300, 2090], [1960, 1990],
    [1560, 1980, 108], [1170, 1980], [850, 1770], [800, 1380], [980, 1010], [1320, 780], [1730, 740, 105], [2170, 830], [2350, 1200], [2690, 1460], [3050, 1270],
    [3160, 940], [3430, 700], [3660, 920], [3660, 1330], [3480, 1720], [3140, 1990], [3140, 2360], [3430, 2690], [3450, 3150], [3160, 3390], [2680, 3480]],
  terrain: [
    { river: BURRONE, hw: 150, surf: VOID },
    { circle: [2060, 2290, 110], surf: MUD }, { circle: [2560, 1800, 170], surf: MUD }, { circle: [3560, 2150, 230], surf: MUD }, { circle: [1240, 1400, 150], surf: MUD }, { circle: [2700, 2900, 190], surf: MUD },
  ],
  jumps: [
    { u: 10.62, gap: 100, power: 215 },
    { u: 16.75, gap: 80, power: 200, cover: [-1.1, -0.1] },
  ],
  walls: [
    { from: 31.4, to: 5.2, side: 'l', off: 30, tex: 'wood', h: 26 }, { from: 32, to: 0.7, side: 'r', off: 26, tex: 'wood', h: 26 },
    { from: 1.4, to: 5.7, side: 'r', off: 24, tex: 'wood', h: 26 },
    { id: 'cancello', from: 1.6, to: 2.35, side: 'r', off: 14, tex: 'gate', h: 34 }, { id: 'cancello', from: 5.05, to: 5.62, side: 'r', off: 14, tex: 'gate', h: 34 },
    { from: 7.1, to: 9.9, side: 'r', off: 28, tex: 'wood', h: 26 },
    { from: 11.7, to: 16, side: 'l', off: 28, tex: 'rock', h: 34 }, { from: 12, to: 14, side: 'r', off: 30, tex: 'rock', h: 34 },
    // Unica sponda delle passerelle: si esce dal tornante e la spinta porta tutti da quel lato, oltre la strada o dietro il muro.
    { from: 9.9, to: 11.7, side: 'r', off: 10, tex: 'wood', h: 22 },
    { from: 17.6, to: 19.2, side: 'l', off: 34, tex: 'wood', h: 26 }, { from: 19.4, to: 21.4, side: 'r', off: 30, tex: 'wood', h: 26 }, { from: 21.8, to: 25.4, side: 'l', off: 34, tex: 'rock', h: 34 },
    { from: 26.6, to: 28.6, side: 'r', off: 30, tex: 'rock', h: 34 }, { from: 29, to: 31.4, side: 'l', off: 34, tex: 'wood', h: 26 },
  ],
  fence: { tex: 'rock', h: 60 },
  shortcuts: [
    { id: 'palude', pts: [{ u: 25.6, d: -0.4 }, [3540, 1900], [3500, 2350], { u: 29.15, d: -0.4 }], hw: 50, needsBoost: true, surf: MUD },
  ],
  pads: [{ u: 0.9, d: 0.2 }, { u: 10.05, d: 0.25 }, { u: 10.05, d: -0.35 }, { u: 16.25, d: 0.45 }, { u: 19.3, d: -0.2 }, { u: 25, d: 0.2 }, { x: 3518, y: 2090, ang: 1.58 }],
  ramps: [{ u: 28.2, d: 0.35, w: 105, power: 185 }],
  via: [{ u: 0.9, d: 0.2 }, { u: 10.05, d: 0.25 }, { u: 16.25, d: 0.45 }, { u: 17, d: 0.5, reach: 8 }, { u: 25, d: 0.2 }],
  lineMargin: 36,
  boxes: [{ u: 0.65, n: 5 }, { u: 7.2, n: 4 }, { u: 12.2, n: 5 }, { u: 18.3, n: 5 }, { u: 21.6, n: 4 }, { u: 27, n: 5 }],
  coins: [
    { u: 1.5, n: 5, d: 0.3, d1: 0.6 }, { u: 3.3, n: 6, d: 0.6, step: 46 }, { u: 5.5, n: 6, d: 0.42, step: 60 }, { u: 8.3, n: 5, d: -0.55 }, { u: 13.7, n: 7, d: 0.5, step: 56 },
    { u: 17, n: 4, d: 0.5, step: 36 }, { u: 19.9, n: 5, d: -0.4 }, { u: 23, n: 6, d: 0.5 }, { u: 28.2, ds: 130, n: 4, d: 0.3 }, { u: 30, n: 4, d: 0.5 },
    { id: 'lapidi', off: true, at: [[1190, 3240], [1150, 3160], [1136, 2990], [1150, 2900]] },
  ],
  letters: [{ u: 2.62, d: -0.35 }, { u: 14.67, d: -0.7 }, { u: 26.7, d: 0.7 }],
  crates: [
    { u: 1.47, d: -0.65, s: 3 }, { u: 3.09, d: -0.45, s: 3 }, { u: 5, d: -0.45, s: 3 }, { u: 7.57, d: 0.3, s: 1 }, { u: 9.53, d: 0.7, s: 1 }, { u: 12.76, d: -0.7, s: 2 },
    { u: 14.39, d: -0.7, s: 1 }, { u: 15.94, d: -0.5, s: 2 }, { u: 18.69, d: 0.7, s: 1 }, { u: 20.03, d: 0.25, s: 1 }, { u: 21.96, d: -0.65, s: 2 }, { u: 23.82, d: -0.45, s: 2 },
    { u: 25.41, d: -0.65, s: 2 }, { at: [3510, 2196], s: 3 }, { u: 26.88, d: 0.4, s: 1 }, { u: 28.88, d: -0.55, s: 2 }, { u: 30.35, d: -0.6, s: 2 }, { u: 31.85, d: 0.4, s: 1 },
  ],
  hazards: [
    { kind: 'pipistrello', a: { u: 5.35, d: -1.2 }, b: { u: 6.2, d: 1.1 }, period: 250 },
    { kind: 'pipistrello', a: { u: 7.7, d: 1.2 }, b: { u: 7.7, d: -1.2 }, period: 220, phase: 0.5 },
    { kind: 'pipistrello', a: { u: 14.2, d: -1.2 }, b: { u: 14.5, d: 1.2 }, period: 240, phase: 0.2 }, { kind: 'pipistrello', a: { u: 15.3, d: 1.2 }, b: { u: 15.1, d: -1.2 }, period: 230, phase: 0.7 },
    { kind: 'pipistrello', a: { u: 20.4, d: -1.2 }, b: { u: 20.2, d: 1.2 }, period: 260, phase: 0.35 },
    { kind: 'pipistrello', a: { u: 26.3, d: -1.2 }, b: { u: 26.5, d: 1.2 }, period: 240, phase: 0.8 }, { kind: 'pipistrello', a: { u: 30.4, d: -1.2 }, b: { u: 30.2, d: 1.2 }, period: 240, phase: 0.1 },
  ],
  decals: [{ kind: 'arrow', u: 3 }, { kind: 'arrow', u: 7.6 }, { kind: 'arrow', u: 13 }, { kind: 'arrow', u: 21.3 }, { kind: 'arrow', u: 26 }, { kind: 'arrow', u: 30.5 }, { kind: 'crack', u: 6.3, d: 0.3 }, { kind: 'crack', u: 11, ds: 60, d: -0.3 }, { kind: 'puddle', u: 29.3, d: -0.4 }],
  scenery: [
    ...[[3.6, -0.4], [13.4, 0.35], [31, 0.4]].map(([u, d]) => ({ kind: 'zucca', at: { u, d }, scale: 1.6, solid: true, r: 20 })),
    ...[5.7, 6.65, 11.6, 16.2, 17.5].flatMap((u) => [-1, 1].map((side) => ({ kind: 'lanterna', at: { u, side, off: 24 }, scale: 1 }))),
    // Mai in uscita da un tornante col muro accanto: un bot ci resta incastrato. Questa sta sull'erba, all'interno.
    { kind: 'zucca', at: { u: 23.6, side: 1, off: 104 }, scale: 1.6, solid: true, r: 20 },
    { kind: 'zucca', at: [3420, 1110], scale: 5, solid: true, r: 62 }, { kind: 'zucca', at: [2100, 1500], scale: 4, solid: true, r: 50 }, { kind: 'zucca', at: [2660, 3180], scale: 4.5, solid: true, r: 56 },
    { kind: 'lapide', at: [1250, 3130], scale: 1.1, solid: true, r: 15 }, { kind: 'lapide', at: [1370, 3130], scale: 1.1, solid: true, r: 15 }, { kind: 'lapide', at: [1250, 2990], scale: 1, solid: true, r: 15 }, { kind: 'lapide', at: [1370, 2990], scale: 1, solid: true, r: 15 },
  ],
  scatter: [
    { kinds: ['alberomorto'], n: 130, min: 60, max: 900, solid: true, r: 13, scale: [1.1, 1.8], gap: 85 },
    { kinds: ['lapide'], n: 44, min: 44, max: 360, solid: true, r: 15, scale: [0.8, 1.1], gap: 60 },
    { kinds: ['fungo'], n: 54, min: 24, max: 320, scale: [0.6, 1.1], gap: 45 },
    { kinds: ['zucca', 'lanterna'], n: 34, min: 40, max: 320, scale: [0.9, 1.3], gap: 100 },
  ],
  states: {
    2: {
      drop: { walls: ['cancello'] },
      on: { coins: ['lapidi'] },
      add: {
        shortcuts: [{ id: 'cimitero', pts: CIMITERO, hw: 46, needsBoost: false, surf: ROAD }],
        hazards: [{ kind: 'pipistrello', a: [1050, 3090], b: [1200, 3060], period: 210, phase: 0.3 }],
      },
      detour: { arrows: [{ at: [1082, 3130, -2.7], dir: 1 }] },
      marks: [
        { at: { u: 1.95, d: 0.8 }, r: 90, kind: 'passaggio' },
        { at: [1140, 3080], r: 120, kind: 'passaggio' }, { at: { u: 5.35, d: 0.8 }, r: 90, kind: 'passaggio' },
      ],
    },
    3: {
      drop: { walls: ['cancello'] },
      on: { coins: ['lapidi'] },
      add: {
        shortcuts: [{ id: 'cimitero', pts: CIMITERO, hw: 46, needsBoost: false, surf: ROAD }],
        hazards: [{ kind: 'pipistrello', a: [1050, 3090], b: [1200, 3060], period: 210, phase: 0.3 }],
        jumps: [{ u: 5.95, gap: 90, power: 195, cover: [-1.1, 0] }],
      },
      detour: { arrows: [{ u: 5.64, d: 0.5, side: -1 }] },
      marks: [{ at: { u: 6.1, d: -0.4 }, r: 100, kind: 'crollo' }],
    },
  },
};
