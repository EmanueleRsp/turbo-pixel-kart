// Prato Lucente: larga e scorrevole, per imparare. Mucche che attraversano, uno stagno, due tagli nell'erba.
import { SURF } from '../../constants.js';

export default {
  hw: 116,
  points: [[1950, 3220], [2490, 3210], [2990, 3060], [3240, 2670], [3110, 2280], [2730, 2080], [2430, 1810], [2470, 1430, 108], [2340, 1030],
    [1930, 860], [1520, 1030], [1340, 1420, 106], [1060, 1730], [860, 2160], [900, 2670], [1090, 3080], [1450, 3220]],
  terrain: [
    { circle: [1880, 2180, 330], surf: SURF.SHALLOW },
    { river: [[1700, 2330], [1420, 2420], [1080, 2380], [700, 2470], [380, 2400], [0, 2480]], hw: 62, surf: SURF.SHALLOW },
    { river: [[1700, 2330], [1420, 2420], [1080, 2380], [700, 2470], [380, 2400], [0, 2480]], hw: 40, surf: SURF.WATER },
    { circle: [1880, 2180, 280], surf: SURF.WATER },
  ],
  fence: { tex: 'fence' },
  walls: [
    { side: 'r', off: 44, tex: 'fence', h: 24 },
    { from: 5.2, to: 7.2, side: 'l', off: 34, tex: 'fence', h: 24 },
    { from: 12.9, to: 14.3, side: 'l', off: 26, tex: 'fence', h: 24 },
    { from: 16, to: 0.6, side: 'l', off: 30, tex: 'barrier', h: 26 },
  ],
  shortcuts: [
    { pts: [{ u: 1.75, d: -0.45 }, [2870, 2790], [2900, 2510], { u: 4.45, d: -0.4 }], hw: 62, needsBoost: true, surf: SURF.OFFROAD },
    { pts: [{ u: 13.95, d: -0.5 }, [1130, 2820], [1270, 3000], { u: 15.95, d: -0.4 }], hw: 60, needsBoost: true, surf: SURF.OFFROAD },
  ],
  pads: [{ u: 1.2, d: 0.1 }, { u: 4.65, d: -0.35 }, { u: 12.45, d: 0.1 }, { u: 15.5, ds: 60, d: 0.2 }, { x: 1205, y: 2920, ang: 0.92 }, { x: 2873, y: 2722, ang: -1.5 }],
  ramps: [{ u: 11.6, d: -0.4, w: 96, power: 185 }, { x: 2885, y: 2600, ang: -1.5, w: 90, power: 180 }],
  via: [{ u: 1.2, d: 0.1 }, { u: 12.45, d: 0.1 }],
  boxes: [{ u: 0.75, n: 5 }, { u: 5.6, n: 5 }, { u: 9, n: 5 }, { u: 13.7, n: 5 }],
  coins: [
    { u: 1.45, n: 5, d: -0.2, d1: -0.6 }, { u: 3.1, n: 6, d: -0.55 }, { u: 6.3, n: 5, d: 0.5, d1: 0.1 }, { u: 7.6, n: 5, d: -0.4 },
    { u: 9.5, n: 6, d: -0.5 }, { u: 11.6, ds: 130, n: 4, d: -0.4 }, { u: 14.2, n: 5, d: -0.5 },
    { at: [[2868, 2760], [2880, 2700], [2900, 2500], [2925, 2440]] },
  ],
  hazards: [
    { kind: 'mucca', a: { u: 5.05, d: -1.35 }, b: { u: 5.05, d: 1.15 }, period: 620 },
    { kind: 'mucca', a: { u: 8.55, d: 1.2 }, b: { u: 8.55, d: -1.5 }, period: 560, phase: 0.3 },
    { kind: 'mucca', a: { u: 13.2, d: 1.1 }, b: { u: 13.2, d: -1.05 }, period: 600, phase: 0.6 },
    { kind: 'mucca', a: { u: 14.75, d: 1.15 }, b: { u: 14.75, d: -1.5 }, period: 520, phase: 0.1 },
  ],
  decals: [{ kind: 'arrow', u: 2.2 }, { kind: 'arrow', u: 6.1 }, { kind: 'arrow', u: 10.4 }, { kind: 'arrow', u: 14.5 }, { kind: 'puddle', u: 7.3, d: 0.5 }],
  scenery: [
    { kind: 'mulino', at: [2480, 2560], scale: 2, solid: true, r: 58 }, { kind: 'mulino', at: [1250, 700], scale: 1.7, solid: true, r: 50 },
    { kind: 'mulino', at: [3380, 1500], scale: 1.8, solid: true, r: 52 },
    { kind: 'staccionata', at: [2020, 2920], scale: 1 }, { kind: 'staccionata', at: [2100, 2920], scale: 1 },
  ],
  scatter: [
    { kinds: ['albero'], n: 70, min: 90, max: 900, solid: true, r: 15, scale: [1, 1.6], gap: 100 },
    { kinds: ['cespuglio'], n: 34, min: 60, max: 420, scale: [0.8, 1.2] },
    { kinds: ['fiore'], n: 60, min: 24, max: 340, scale: [0.7, 1.1], gap: 40 },
  ],
};
