// Vetta Ghiacciata: curvoni da derapata lunga, il lago gelato, cumuli di neve sui bordi e palle di neve.
import { SURF } from '../../constants.js';

export default {
  hw: 114,
  points: [[3370, 2200], [3370, 1700], [3190, 1130], [2690, 820], [2160, 960], [1930, 1400], [1580, 1770], [1080, 1750], [730, 2100], [800, 2650],
    [1230, 2910], [1700, 2730], [2080, 2470], [2500, 2530, 104], [2640, 2930, 104], [2920, 3290, 108], [3300, 3080], [3370, 2700]],
  terrain: [
    { circle: [1280, 2330, 470], wob: 0.04, surf: SURF.ICE },
    { circle: [1420, 2180, 88], surf: SURF.WATER }, { circle: [955, 2330, 52], surf: SURF.WATER }, { circle: [1360, 2440, 78], surf: SURF.WATER },
    { circle: [2760, 1700, 330], surf: SURF.MUD }, { circle: [2850, 2280, 190], surf: SURF.MUD }, { circle: [1300, 1150, 330], surf: SURF.MUD },
    { river: [[1500, 4096], [1720, 3700], [2050, 3350], [2230, 2950], [2290, 2480], [2230, 2100], [2050, 1980]], hw: 52, surf: SURF.WATER },
    { circle: [2060, 1990, 120], surf: SURF.WATER },
  ],
  zones: [
    { from: 3.3, to: 5.3, surf: SURF.ICE },
    { from: 7.5, to: 10.9, surf: SURF.ICE },
    { from: 14.6, to: 15.8, surf: SURF.ICE, d0: -0.45, d1: 1.01 },
    { from: 1.25, to: 2.5, surf: SURF.MUD, d0: 0.66, d1: 1.01 },
    { from: 5.6, to: 6.6, surf: SURF.MUD, d0: 0.62, d1: 1.01 },
    { from: 11.1, to: 11.8, surf: SURF.MUD, d0: -1.01, d1: -0.6 },
    { from: 13.1, to: 14.1, surf: SURF.MUD, d0: -1.01, d1: -0.62 },
  ],
  jumps: [{ u: 12.35, gap: 84, surf: SURF.WATER, power: 168 }],
  walls: [
    { side: 'r', off: 26, tex: 'ice', h: 34 },
    { from: 17, to: 1.2, side: 'l', off: 26, tex: 'ice', h: 26 }, { from: 5.2, to: 7.1, side: 'l', off: 24, tex: 'ice', h: 26 },
    { from: 10.7, to: 14.2, side: 'l', off: 24, tex: 'ice', h: 26 },
  ],
  fence: { tex: 'ice', h: 60 },
  shortcuts: [
    { pts: [{ u: 6.7, d: -0.5 }, [1150, 1930], [1085, 2150], [1130, 2400], [1290, 2620], { u: 10.7, d: -0.5 }], hw: 56, needsBoost: false, surf: SURF.ICE },
  ],
  pads: [{ u: 0.55, d: 0.15 }, { u: 2.35, d: -0.35 }, { u: 6.3, d: -0.2 }, { u: 11.9, ds: 0, d: 0.3 }, { u: 11.9, d: -0.3 }, { u: 15.8, d: -0.35 }],
  ramps: [{ u: 5.45, d: -0.3, w: 96, power: 185 }],
  via: [{ u: 0.55, d: 0.15 }, { u: 6.3, d: -0.2 }, { u: 11.9, d: 0.3 }, { u: 15.8, d: -0.35 }],
  boxes: [{ u: 0.9, n: 5 }, { u: 4.75, n: 5 }, { u: 8.4, n: 5 }, { u: 13.15, n: 4, spread: 0.55, d: 0.2 }],
  coins: [
    { u: 1.5, n: 5, d: -0.3, d1: -0.6 }, { u: 2.7, n: 6, d: -0.6 }, { u: 5.45, ds: 130, n: 4, d: -0.25 }, { u: 6.9, n: 5, d: 0.3 }, { u: 9.1, n: 7, d: -0.6 },
    { u: 14.2, n: 5, d: 0.3 }, { u: 16.4, n: 5, d: -0.4 }, { at: [[1110, 2030], [1086, 2130], [1094, 2250], [1116, 2350], [1160, 2450]] },
  ],
  hazards: [
    { kind: 'palladineve', pts: [{ u: 2.1, side: 1, off: 10 }, { u: 2.3, d: 0 }, { u: 2.35, side: -1, off: 150 }], wait: 90 },
    { kind: 'palladineve', pts: [{ u: 2.9, side: 1, off: 10 }, { u: 3.05, d: 0 }, { u: 3.1, side: -1, off: 170 }], wait: 120, phase: 0.45 },
    { kind: 'palladineve', pts: [{ u: 4.1, side: 1, off: 10 }, { u: 4.3, d: 0 }, { u: 4.35, side: -1, off: 160 }], wait: 100, phase: 0.7 },
    { kind: 'palladineve', pts: [{ u: 14.3, side: 1, off: 8 }, { u: 14.45, d: 0 }, { u: 14.5, side: -1, off: 130 }], wait: 110, phase: 0.2 },
    { kind: 'palladineve', pts: [{ u: 15.3, side: 1, off: 8 }, { u: 15.4, d: 0 }, { u: 15.45, side: -1, off: 150 }], wait: 130, phase: 0.6 },
  ],
  decals: [{ kind: 'arrow', u: 2 }, { kind: 'arrow', u: 6.05 }, { kind: 'arrow', u: 10.95 }, { kind: 'arrow', u: 16.2 }, { kind: 'crack', u: 8.7, d: 0.4 }, { kind: 'crack', u: 9.6, d: -0.2 }, { kind: 'crack', u: 4.2, d: 0.2 }],
  scenery: [
    { kind: 'pupazzo', at: [2560, 1500], scale: 1.6, solid: true, r: 32 }, { kind: 'pupazzo', at: [3060, 2520], scale: 1.4, solid: true, r: 28 }, { kind: 'pupazzo', at: [900, 1450], scale: 1.5, solid: true, r: 28 },
    { kind: 'iceberg', at: [1428, 2184], scale: 1 }, { kind: 'iceberg', at: [1364, 2446], scale: 0.9 },
    { kind: 'cristallo', at: [2420, 1700], scale: 2, solid: true, r: 44 }, { kind: 'cristallo', at: [3080, 1900], scale: 1.8, solid: true, r: 40 },
    ...[0.12, 0.45].map((u) => ({ kind: 'bandiera', at: { u, side: -1, off: 44 }, scale: 1.1 })), { kind: 'bandiera', at: { u: 12.2, side: -1, off: 40 }, scale: 1.1 },
  ],
  scatter: [
    { kinds: ['pino'], n: 110, min: 70, max: 900, solid: true, r: 14, scale: [1.1, 1.8], gap: 95 },
    { kinds: ['cristallo'], n: 22, min: 60, max: 500, solid: true, r: 20, scale: [0.8, 1.3], gap: 120 },
    { kinds: ['bandiera', 'pupazzo'], n: 14, min: 44, max: 300, scale: [0.9, 1.1], gap: 150 },
  ],
};
