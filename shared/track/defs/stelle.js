// Autostrada Stellare: nastro sospeso, planata lunga sul vuoto, l'anello in antigravità attorno al pianeta e gli asteroidi.
// Al secondo giro si accende un ponte di luce; al terzo cede la passerella della prima curva.
import { SURF } from '../../constants.js';

const BRIDGE = [{ u: 5, d: 0.5 }, [2760, 2270], [2715, 2080], [2745, 1900], { u: 7.05, d: 0.5 }];

export default {
  base: SURF.VOID,
  hw: 125,
  points: [[2050, 3480], [2650, 3480], [3180, 3330], [3480, 2920], [3260, 2510], [2820, 2450], [2470, 2080], [2770, 1710], [3220, 1600], [3480, 1190], [3310, 810], [2890, 620, 138], [2060, 600, 143], [1430, 630, 143],
    [880, 750], [560, 1130], [790, 1530], [1250, 1560], [1710, 1450, 135], [2080, 1730, 140], [2130, 2200, 140], [1840, 2590, 135], [1340, 2500], [920, 2330], [590, 2610], [620, 3090], [990, 3400], [1530, 3490]],
  zones: [{ from: 4.6, to: 7.4, surf: SURF.ANTIGRAV }, { from: 17.4, to: 21.8, surf: SURF.ANTIGRAV }],
  jumps: [
    { u: 7.75, gap: 84, power: 168 },
    { u: 11.38, gap: 640, power: 300, kind: 'glide', l: 56 },
    { u: 22.4, gap: 90, power: 205, cover: [0.1, 1.1] },
  ],
  walls: [
    { from: 27.2, to: 0.7, side: 'both', off: 12, tex: 'neon', h: 20 }, { from: 1.6, to: 4.2, side: 'r', off: 12, tex: 'neon', h: 20 }, { from: 4.9, to: 7.6, side: 'l', off: 12, tex: 'neon', h: 20 },
    { from: 8.1, to: 10.8, side: 'r', off: 12, tex: 'neon', h: 20 }, { from: 13.6, to: 16.6, side: 'r', off: 12, tex: 'neon', h: 20 }, { from: 17.8, to: 22, side: 'l', off: 12, tex: 'neon', h: 20 },
    { from: 23.2, to: 26.6, side: 'r', off: 12, tex: 'neon', h: 20 },
  ],
  shortcuts: [
    { id: 'passerella', pts: [{ u: 1.45, d: -0.5 }, [3140, 3180], [3270, 2970], [3270, 2770], [3200, 2650], { u: 4.15, d: -0.45 }], hw: 38, needsBoost: false, surf: SURF.ROAD },
    { pts: [{ u: 13.95, d: -0.4 }, [800, 900], [755, 1060], [775, 1230], [870, 1390], { u: 16.6, d: -0.4 }], hw: 38, needsBoost: false, surf: SURF.ROAD },
  ],
  pads: [{ u: 0.5, d: 0 }, { u: 5.2, d: -0.2 }, { u: 11.12, d: 0.3 }, { u: 11.12, d: -0.3 }, { u: 17, d: 0 }, { u: 21.9, d: -0.4 }, { u: 26.4, d: 0.2 }],
  ramps: [{ u: 1.3, d: 0.4, w: 105, power: 185 }, { u: 13.6, d: 0.4, w: 105, power: 185 }],
  via: [{ u: 0.5, d: 0 }, { u: 11.12, d: 0.3 }, { u: 21.9, d: -0.4 }, { u: 22.5, d: -0.5, reach: 9 }],
  lineMargin: 38,
  signs: false,
  boxes: [{ u: 0.9, n: 5 }, { u: 5.6, n: 4 }, { u: 9.3, n: 5 }, { u: 13.2, n: 5 }, { u: 18.2, n: 4 }, { u: 23.6, n: 4 }],
  coins: [
    { u: 1.3, ds: 130, n: 4, d: 0.4 }, { u: 2.9, n: 4, d: -0.45 }, { u: 6.3, n: 5, d: 0, wave: 0.4 }, { u: 8.7, n: 5, d: -0.45 }, { u: 12.75, n: 4, d: 0.3, d1: -0.3 },
    { u: 14.9, n: 5, d: -0.5 }, { u: 19.3, n: 6, d: 0.5 }, { u: 24.9, n: 4, d: -0.45 }, { id: 'passerella', at: [[3210, 3080], [3270, 2970], [3278, 2850]] }, { id: 'ponte', off: true, at: [[2726, 2150], [2715, 2080], [2722, 2010]] },
  ],
  letters: [{ u: 2, d: 0.45 }, { u: 13.38, d: -0.7 }, { u: 21.83, d: 0.65 }],
  crates: [
    { u: 1.86, d: 0.35, s: 2 }, { u: 2.91, d: 0.2, s: 1 }, { u: 4.61, d: -0.65, s: 1 }, { u: 5.77, d: -0.4, s: 3 }, { u: 7.03, d: -0.55, s: 3 }, { u: 9.43, d: 0.25, s: 2 },
    { u: 10.92, d: -0.7, s: 2 }, { at: [766, 1199], s: 3 }, { u: 14.39, d: 0.35, s: 1 }, { u: 15.67, d: 0.25, s: 2 }, { u: 17.4, d: -0.7, s: 1 }, { u: 18.43, d: 0, s: 1 },
    { u: 19.72, d: -0.2, s: 2 }, { u: 20.93, d: -0.35, s: 3 }, { u: 22.01, d: 0.5, s: 1 }, { u: 24.52, d: 0.25, s: 2 }, { u: 25.74, d: 0.35, s: 2 }, { u: 27.04, d: -0.65, s: 1 },
  ],
  hazards: [
    { kind: 'asteroide', a: { u: 2.6, d: -1.5 }, b: { u: 2.7, d: 1.6 }, period: 430 }, { kind: 'asteroide', a: { u: 4.6, d: 1.6 }, b: { u: 4.6, d: -1.5 }, period: 380, phase: 0.4 },
    { kind: 'asteroide', a: { u: 9.6, d: -1.6 }, b: { u: 9.6, d: 1.5 }, period: 400, phase: 0.2 }, { kind: 'asteroide', a: { u: 14.3, d: 1.6 }, b: { u: 14.2, d: -1.6 }, period: 360, phase: 0.1 },
    { kind: 'asteroide', a: { u: 16, d: -1.6 }, b: { u: 16, d: 1.5 }, period: 420, phase: 0.6 }, { kind: 'asteroide', a: { u: 24.2, d: 1.6 }, b: { u: 24.3, d: -1.6 }, period: 390, phase: 0.8 },
    { kind: 'asteroide', a: { u: 26, d: -1.6 }, b: { u: 25.9, d: 1.6 }, period: 410, phase: 0.3 },
    { kind: 'asteroide', a: { u: 19.2, d: -1.6 }, b: { u: 19.2, d: 1.5 }, period: 440, phase: 0.45 },
  ],
  decals: [2, 5.9, 9.2, 14.6, 18.6, 20.4, 24.4].map((u) => ({ kind: 'arrow', u })),
  scenery: [
    { kind: 'pianeta', at: [1670, 2040], scale: 6 }, { kind: 'pianeta', at: [2830, 2940], scale: 3.4 }, { kind: 'pianeta', at: [3070, 1190], scale: 3 }, { kind: 'pianeta', at: [1070, 2920], scale: 3 }, { kind: 'pianeta', at: [3710, 2100], scale: 3.6 }, { kind: 'pianeta', at: [420, 2000], scale: 3.6 },
    { kind: 'satellite', at: [2060, 1080], scale: 2.2 }, { kind: 'satellite', at: [2280, 2970], scale: 2 },
    ...[11.62, 11.9, 12.2].map((u) => ({ kind: 'anello', at: { u, d: 0 }, scale: 1.6 })),
  ],
  scatter: [
    { kinds: ['stellina'], n: 90, min: 50, max: 700, on: [SURF.VOID], scale: [0.7, 1.4], gap: 80 },
    { kinds: ['cristalloneon'], n: 44, min: 44, max: 400, on: [SURF.VOID], scale: [1, 1.8], gap: 120 },
    { kinds: ['pianeta', 'satellite', 'anello'], n: 20, min: 160, max: 900, on: [SURF.VOID], scale: [1.2, 2.6], gap: 260 },
  ],
  states: {
    2: {
      add: { shortcuts: [{ id: 'ponte', pts: BRIDGE, hw: 46, needsBoost: false, surf: SURF.ROAD }] },
      on: { coins: ['ponte'] },
      detour: { arrows: [{ at: [2643, 2130, -2.4], dir: 1 }] },
      marks: [
        { at: { u: 5.2, d: 0.7 }, r: 90, kind: 'passaggio' },
        { at: BRIDGE[2], r: 130, kind: 'passaggio' }, { at: { u: 7.05, d: 0.7 }, r: 90, kind: 'passaggio' },
      ],
    },
    3: {
      drop: { shortcuts: ['passerella'] },
      off: { coins: ['passerella'] },
      on: { coins: ['ponte'] },
      add: {
        shortcuts: [{ id: 'ponte', pts: BRIDGE, hw: 46, needsBoost: false, surf: SURF.ROAD }],
        hazards: [{ kind: 'asteroide', a: { u: 3.4, d: 1.6 }, b: { u: 3.3, d: -1.6 }, period: 350, phase: 0.5 }, { kind: 'asteroide', a: { u: 8.8, d: 1.6 }, b: { u: 8.8, d: -1.6 }, period: 370, phase: 0.7 }],
      },
      detour: { arrows: [{ u: 0.85, d: 0 }], barriers: [{ from: 1.6, to: 2.35, side: 'l', off: 12 }] },
      marks: [
        { at: [3140, 3190], r: 130, kind: 'crollo' }, { at: [3260, 2970], r: 130, kind: 'crollo' },
        { at: [3230, 2730], r: 130, kind: 'crollo' },
      ],
    },
  },
};
