// Spiaggia Corallo: la marea bagna la strada, un canale si salta, una passerella tra i granchi taglia la cala.
import { SURF } from '../../constants.js';

export default {
  hw: 108,
  points: [[850, 2120], [850, 1590], [980, 1130], [1350, 880], [1810, 940], [2140, 1210], [2510, 1320], [2870, 1160], [3200, 1300], [3230, 1710],
    [2950, 2000], [2550, 2070, 100], [2340, 2370, 96], [2550, 2700], [2510, 3080], [2140, 3230], [1790, 3010], [1490, 2850, 100], [1170, 3040], [910, 2940], [850, 2620]],
  terrain: [
    // Mare aperto a nord e a est, con la battigia bassa davanti; prima tutti i fondali bassi, poi i profondi.
    { poly: [[1500, 0], [1650, 560], [2050, 760], [2450, 1020], [2820, 860], [3260, 960], [3480, 1350], [3500, 1800], [3250, 2150], [2960, 2420], [2860, 2800], [2860, 3250], [2620, 3500], [2500, 4096], [4096, 4096], [4096, 0]], surf: SURF.SHALLOW },
    { circle: [1850, 2050, 400], surf: SURF.SHALLOW },
    { river: [[3000, 1960], [2900, 2180], [2770, 2440], [2620, 2760]], hw: 92, surf: SURF.SHALLOW },
    { river: [[1950, 1850], [2350, 1640], [2820, 1570], [3300, 1560], [3700, 1500]], hw: 84, surf: SURF.SHALLOW },
    { poly: [[1620, 0], [1760, 440], [2110, 620], [2450, 870], [2840, 700], [3360, 820], [3600, 1300], [3620, 1850], [3380, 2250], [3130, 2520], [3050, 2850], [3040, 3300], [2760, 3620], [2680, 4096], [4096, 4096], [4096, 0]], surf: SURF.WATER },
    // Laguna interna collegata al mare da un canale.
    { circle: [1850, 2050, 330], surf: SURF.WATER },
    { river: [[1950, 1850], [2350, 1640], [2820, 1570], [3300, 1560], [3700, 1500]], hw: 56, surf: SURF.WATER },
  ],
  zones: [
    { from: 4.7, to: 6.6, surf: SURF.SHALLOW, d0: -1.01, d1: -0.3 },
    { from: 5.55, to: 5.95, surf: SURF.SHALLOW },
    { from: 13.4, to: 14.7, surf: SURF.SHALLOW, d0: -1.01, d1: -0.35 },
  ],
  jumps: [{ u: 8.35, ds: 20, gap: 84, surf: SURF.WATER, power: 168 }],
  walls: [
    { from: 19.2, to: 3.6, side: 'l', off: 40, tex: 'wood', h: 22 },
    { from: 6.9, to: 9.9, side: 'l', off: 16, tex: 'wood', h: 22 }, { from: 8.1, to: 8.95, side: 'r', off: 14, tex: 'wood', h: 22 },
    { from: 11.4, to: 12.7, side: 'r', off: 22, tex: 'rock', h: 34 },
    { from: 14.6, to: 16.1, side: 'l', off: 30, tex: 'wood', h: 22 }, { from: 17.6, to: 19.3, side: 'l', off: 34, tex: 'wood', h: 22 },
    { from: 20, to: 0.6, side: 'r', off: 30, tex: 'barrier', h: 26 },
  ],
  fence: { tex: 'rock', h: 46 },
  shortcuts: [
    { pts: [{ u: 9.6, d: -0.45 }, [2900, 2180], [2770, 2440], { u: 13.45, d: -0.55 }], hw: 42, needsBoost: false, surf: SURF.ROAD },
    { pts: [{ u: 15.75, d: -0.5 }, [1660, 3130], [1430, 3110], { u: 18.1, d: -0.4 }], hw: 54, needsBoost: true, surf: SURF.OFFROAD },
  ],
  pads: [{ u: 0.55, d: 0 }, { u: 8, ds: 20, d: 0.3 }, { u: 8, ds: 20, d: -0.3 }, { u: 11.2, d: 0.35 }, { u: 16.35, d: 0.3 }],
  ramps: [{ u: 3.35, d: 0.45, w: 90, power: 185 }],
  via: [{ u: 0.55, d: 0 }, { u: 8, ds: 20, d: 0.3 }, { u: 11.2, d: 0.35 }, { u: 16.35, d: 0.3 }],
  boxes: [{ u: 0.95, n: 5 }, { u: 6.6, n: 5 }, { u: 11.75, n: 4 }, { u: 14.9, n: 5 }],
  coins: [
    { u: 1.5, n: 5, d: 0.3 }, { u: 2.5, n: 6, d: 0.6 }, { u: 3.35, ds: 130, n: 4, d: 0.45 }, { u: 5, n: 5, d: 0.4 }, { u: 9.4, n: 5, d: 0.5 },
    { u: 12.4, n: 5, d: -0.5 }, { u: 17.2, n: 5, d: 0.4 }, { at: [[2890, 2200], [2862, 2256], [2832, 2316], [2800, 2380], [2770, 2440]] },
  ],
  hazards: [
    { kind: 'granchio', a: { u: 4.3, d: -0.95 }, b: { u: 4.3, d: 0.95 }, period: 330 },
    { kind: 'granchio', a: { u: 7.25, d: 0.95 }, b: { u: 7.25, d: -0.8 }, period: 300, phase: 0.4 },
    { kind: 'granchio', a: [2781, 2333], b: [2849, 2367], period: 200, phase: 0.2 },
    { kind: 'granchio', a: [2678, 2555], b: [2752, 2586], period: 180, phase: 0.7 },
    { kind: 'granchio', a: { u: 15.35, d: -0.95 }, b: { u: 15.35, d: 0.95 }, period: 320, phase: 0.55 },
    { kind: 'granchio', a: { u: 18.6, d: 0.95 }, b: { u: 18.6, d: -0.95 }, period: 290, phase: 0.15 },
  ],
  decals: [{ kind: 'arrow', u: 2.1 }, { kind: 'arrow', u: 9 }, { kind: 'arrow', u: 12.1 }, { kind: 'arrow', u: 19.1 }, { kind: 'puddle', u: 6.9, d: -0.3 }, { kind: 'puddle', u: 15.1, d: -0.4 }],
  scenery: [
    { kind: 'barca', at: [3420, 2700], scale: 2 }, { kind: 'barca', at: [2300, 560], scale: 1.8 }, { kind: 'barca', at: [1800, 2020], scale: 1.6 },
    { kind: 'barca', at: [3700, 1100], scale: 2.2 }, { kind: 'roccia', at: [3560, 2050], scale: 1.8 },
  ],
  scatter: [
    { kinds: ['palma'], n: 70, min: 70, max: 700, solid: true, r: 12, scale: [1.1, 1.6], gap: 95 },
    { kinds: ['ombrellone'], n: 30, min: 60, max: 340, scale: [0.9, 1.2], gap: 90 },
    { kinds: ['roccia'], n: 16, min: 90, max: 700, solid: true, r: 27, scale: [0.9, 1.4], gap: 110 },
    { kinds: ['conchiglia'], n: 34, min: 22, max: 300, scale: [0.6, 0.9], gap: 45 },
    { kinds: ['roccia'], n: 12, min: 160, max: 1400, on: [SURF.WATER], scale: [0.9, 1.5], gap: 190 },
  ],
};
