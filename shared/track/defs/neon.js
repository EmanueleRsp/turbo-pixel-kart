// Metropoli Neon: isolati ad angolo retto, incroci col traffico che taglia la strada e viadotti antigravità.
import { SURF } from '../../constants.js';
import { corners } from '../spline.js';

// Rettilinei: dopo l'angolo k (0..9) la strada dritta sta attorno a u = 3.5 + 3k.
export default {
  hw: 102,
  points: corners([2170, 3170], [[920, 3170, 230], [920, 2470, 165], [1620, 2470, 165], [1620, 1780, 165], [870, 1780, 180], [870, 930, 250], [2070, 930, 220], [2610, 1730, 260],
    [3210, 1730, 190], [3210, 3170, 300]]),
  terrain: [
    { sharp: true, poly: [[0, 0], [2330, 0], [2330, 700], [2010, 1240], [1180, 1240], [1180, 1590], [0, 1590]], surf: SURF.VOID },
    { sharp: true, poly: [[3000, 1960], [4096, 1960], [4096, 2960], [3000, 2960]], surf: SURF.VOID },
  ],
  streets: [
    { pts: [[1560, 2910], [1560, 3440]], hw: 66 }, { pts: [[1270, 2250], [1270, 2720]], hw: 62 }, { pts: [[2140, 1590], [2560, 1310]], hw: 62 },
  ],
  zones: [{ from: 14.2, to: 19.2, surf: SURF.ANTIGRAV }, { from: 26.6, to: 28.4, surf: SURF.ANTIGRAV }],
  jumps: [{ u: 18.75, gap: 90, power: 205, cover: [0.15, 1.1] }],
  walls: [
    { side: 'both', off: 14, tex: 'neon', h: 26 },
  ],
  fence: { tex: 'neon', h: 60 },
  shortcuts: [{ pts: [{ u: 6.75, d: -0.3 }, [1470, 2290], [1470, 1960], { u: 12.35, d: -0.2 }], hw: 50, needsBoost: true, surf: SURF.OFFROAD }],
  pads: [{ u: 0.5, d: 0.3 }, { u: 9.5, d: 0 }, { u: 15.4, d: 0.35 }, { u: 18.3, d: -0.4 }, { u: 21.45, ds: 40, d: 0.3 }, { u: 27.35, d: -0.3 }, { u: 27.65, d: 0.3 }],
  ramps: [{ u: 24.4, d: -0.45, w: 84, power: 185 }, { x: 1470, y: 2240, ang: -Math.PI / 2, w: 84, power: 190 }],
  via: [{ u: 0.5, d: 0.3 }, { u: 9.5, d: 0 }, { u: 15.4, d: 0.35 }, { u: 18.3, d: -0.4 }, { u: 27.65, d: 0.3 }],
  boxes: [{ u: 0.72, n: 5 }, { u: 6.35, n: 4 }, { u: 15.6, n: 5 }, { u: 21.6, n: 4 }, { u: 27.5, n: 5 }],
  coins: [
    { u: 3.3, n: 5, d: 0.4 }, { u: 6.3, ds: 90, n: 4, d: 0.4 }, { u: 9.35, n: 4, d: -0.5 }, { u: 12.4, n: 5, d: 0.2, wave: 0.4 }, { u: 18.05, n: 5, step: 80, d: 0, wave: 0.5 },
    { u: 21.2, n: 5, d: -0.4 }, { u: 18.75, ds: 160, n: 4, d: 0.55 }, { u: 27.2, n: 8, step: 80, d: 0, wave: 0.55 }, { at: [[1470, 2120], [1470, 2060], [1470, 2000]] },
  ],
  hazards: [
    { kind: 'auto', pts: [[1530, 2930], [1530, 3420]], wait: 80 }, { kind: 'auto', pts: [[1590, 3420], [1590, 2930]], wait: 110, phase: 0.5 },
    { kind: 'auto', pts: [[1242, 2270], [1242, 2700]], wait: 100, phase: 0.2 }, { kind: 'auto', pts: [[1298, 2700], [1298, 2270]], wait: 70, phase: 0.6 },
    { kind: 'auto', pts: [[2160, 1577], [2540, 1323]], wait: 90, phase: 0.35 },
    { kind: 'auto', lane: { from: 25.2, to: 29.2, d: -0.45 }, speed: 130, wait: 60 }, { kind: 'auto', lane: { from: 25.2, to: 29.2, d: 0.45 }, speed: 115, wait: 60, phase: 0.45 },
    { kind: 'auto', lane: { from: 1.1, to: 5.6, d: 0.5 }, speed: 120, wait: 80, phase: 0.3 }, { kind: 'auto', lane: { from: 8.6, to: 13.8, d: -0.5 }, speed: 125, wait: 70, phase: 0.1 },
  ],
  decals: [1, 4, 7, 10, 13, 16, 19, 22, 25, 28].map((u) => ({ kind: 'arrow', u })),
  scenery: [
    ...[0.1, 0.35, 6.2, 21.3, 21.6, 24.5].flatMap((u) => [-1, 1].map((side) => ({ kind: 'lampione', at: { u, side, off: 34 }, scale: 1.2 }))),
    { kind: 'semaforo', at: { u: 0.4, ds: 70, side: 1, off: 30 }, scale: 1.2 }, { kind: 'semaforo', at: { u: 6.15, ds: -30, side: -1, off: 30 }, scale: 1.2 }, { kind: 'semaforo', at: { u: 21.3, side: 1, off: 30 }, scale: 1.2 },
    { kind: 'cono', at: { u: 18.75, ds: -70, d: 0.08 }, scale: 0.8 },
    { kind: 'insegna', at: [2000, 2900], scale: 1.8 }, { kind: 'insegna', at: [2420, 1960], scale: 1.8 }, { kind: 'insegna', at: [1360, 2000], scale: 1.6 },
  ],
  signs: { off: 36 },
  scatter: [
    { kinds: ['palazzo'], n: 70, min: 90, max: 900, solid: true, r: 44, scale: [1.6, 2.8], gap: 170 },
    { kinds: ['insegna'], n: 24, min: 50, max: 300, scale: [1, 1.6], gap: 130 },
    { kinds: ['lampione', 'cono'], n: 36, min: 36, max: 260, scale: [0.9, 1.2], gap: 90 },
    { kinds: ['palazzo'], n: 26, min: 130, max: 900, on: [SURF.VOID], scale: [2, 3], gap: 200 },
  ],
};
