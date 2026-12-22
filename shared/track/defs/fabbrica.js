// Fabbrica Ingranaggi: angoli retti tra pareti, presse sul rettilineo lungo, nastri e frecce turbo.
import { SURF } from '../../constants.js';
import { corners } from '../spline.js';

// Rettilinei: dopo l'angolo k (0..9) la strada dritta sta attorno a u = 3.5 + 3k.
export default {
  hw: 98,
  points: corners([1970, 3060], [[3090, 3060, 175], [3090, 2410, 165], [2350, 2410, 160], [2350, 1800, 160], [3050, 1800, 165], [3050, 1050, 200],
    [1630, 1050, 175], [1630, 1950, 170], [1010, 1950, 170], [1010, 3060, 200]]),
  terrain: [
    { sharp: true, poly: [[1250, 2150], [2100, 2150], [2100, 2840], [1250, 2840]], surf: SURF.WATER },
    { sharp: true, poly: [[1880, 1260], [2800, 1260], [2800, 1560], [1880, 1560]], surf: SURF.WATER },
  ],
  walls: [
    { side: 'both', off: 14, tex: 'barrier', h: 30 },
    { pts: [[1225, 2125], [2125, 2125], [2125, 2865], [1225, 2865]], closed: true, tex: 'barrier', h: 20 },
    { pts: [[1855, 1235], [2825, 1235], [2825, 1585], [1855, 1585]], closed: true, tex: 'barrier', h: 20 },
  ],
  fence: { tex: 'barrier', h: 60, margin: 340 },
  shortcuts: [
    { pts: [{ u: 6.45, d: 0.3 }, [2690, 2230], [2690, 1980], { u: 12.55, d: -0.2 }], hw: 58, needsBoost: true, surf: SURF.OFFROAD },
    { pts: [{ u: 21.45, d: 0.45 }, [1475, 1735], { u: 24.95, d: 0.4 }], hw: 54, needsBoost: true, surf: SURF.OFFROAD },
  ],
  pads: [{ u: 0.55, d: 0.35 }, { u: 9.5, d: 0 }, { u: 12.3, d: 0.3 }, { u: 15.6, d: -0.3 }, { u: 18.12, d: 0 }, { u: 21.3, d: -0.4 }, { u: 27.3, d: 0.35 }, { u: 27.7, d: -0.35 }],
  ramps: [{ u: 21.5, ds: 90, d: 0.45, w: 84, power: 185 }],
  via: [{ u: 0.55, d: 0.35 }, { u: 9.5, d: 0 }, { u: 15.6, d: -0.3 }, { u: 18.12, d: 0 }, { u: 27.3, d: 0.35 }],
  boxes: [{ u: 0.85, n: 4 }, { u: 6.3, n: 4 }, { u: 15.35, n: 4 }, { u: 21.15, n: 4 }, { u: 27.5, n: 4 }],
  coins: [
    { u: 3.3, n: 4, d: -0.5, d1: -0.2 }, { u: 6.6, n: 4, d: 0.4 }, { u: 9.3, n: 4, d: -0.45 }, { u: 12.45, n: 5, d: -0.45 }, { u: 18.2, n: 7, step: 130, d: 0, wave: 0.55 },
    { u: 21.5, ds: 220, n: 3, d: 0.45 }, { u: 24.4, n: 4, d: -0.45 }, { u: 27.35, n: 5, d: 0, wave: 0.5, step: 60 }, { at: [[2690, 2040], [2690, 1990], [2690, 1940]] },
  ],
  hazards: [
    { kind: 'pressa', u: 18.32, d: -0.5, phase: 0 }, { kind: 'pressa', u: 18.32, d: 0.5, phase: 0.5 },
    { kind: 'pressa', u: 18.52, d: 0, phase: 0.25 },
    { kind: 'pressa', u: 18.74, d: -0.5, phase: 0.5 }, { kind: 'pressa', u: 18.74, d: 0.5, phase: 0 },
    { kind: 'pressa', u: 12.7, d: 0.5, phase: 0.2, period: 230 }, { kind: 'pressa', u: 27.85, d: 0.45, phase: 0.1, period: 220 }, { kind: 'pressa', u: 27.85, d: -0.45, phase: 0.6, period: 220 },
    { kind: 'pressa', x: 2690, y: 1900, ang: 0, phase: 0.4, period: 280 },
  ],
  decals: [
    ...[12.15, 12.45, 12.75].map((u) => ({ kind: 'conveyor', u, w: 150, l: 90 })), ...[21.3, 21.6].map((u) => ({ kind: 'conveyor', u, w: 150, l: 110 })),
    { kind: 'arrow', u: 1 }, { kind: 'arrow', u: 4 }, { kind: 'arrow', u: 7 }, { kind: 'arrow', u: 10 }, { kind: 'arrow', u: 16 }, { kind: 'arrow', u: 19 }, { kind: 'arrow', u: 28 },
  ],
  scenery: [
    { kind: 'ciminiera', at: [2480, 2760], scale: 2, solid: true, r: 66 }, { kind: 'ciminiera', at: [1330, 1420], scale: 2.2, solid: true, r: 70 },
    { kind: 'ciminiera', at: [3320, 1500], scale: 2, solid: true, r: 66 }, { kind: 'ciminiera', at: [720, 2300], scale: 2.2, solid: true, r: 70 },
    { kind: 'ingranaggio', at: [2660, 2680], scale: 2, solid: true, r: 52 }, { kind: 'ingranaggio', at: [2000, 1720], scale: 2, solid: true, r: 52 },
    { kind: 'ingranaggio', at: [1420, 800], scale: 1.8, solid: true, r: 48 }, { kind: 'cartello', at: [2880, 2850], scale: 1.3 }, { kind: 'cartello', at: [800, 1700], scale: 1.3 },
  ],
  signs: { off: 32 },
  scatter: [
    { kinds: ['cassa'], n: 60, min: 44, max: 600, solid: true, r: 20, scale: [0.9, 1.4], gap: 80 },
    { kinds: ['bidone'], n: 44, min: 36, max: 500, solid: true, r: 12, scale: [0.9, 1.1], gap: 60 },
    { kinds: ['ingranaggio', 'cartello'], n: 18, min: 60, max: 600, scale: [0.9, 1.4], gap: 140 },
  ],
};
