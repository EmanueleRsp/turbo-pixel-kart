// Autostrada Stellare: nastro sospeso quasi senza sponde, planata lunga, tratti antigravità e asteroidi.
import { SURF } from '../../constants.js';

export default {
  base: SURF.VOID,
  hw: 100,
  points: [[2060, 3170], [2590, 3160], [3030, 3000], [3180, 2600], [2930, 2310], [2550, 2340], [2290, 2100], [2400, 1760], [2780, 1640], [3120, 1410], [3010, 1030], [2590, 930, 108],
    [2060, 930, 112], [1520, 940, 112], [1110, 1070], [920, 1450], [1140, 1760], [1560, 1720], [1790, 1990], [1600, 2290], [1180, 2310], [920, 2600], [1030, 2980], [1490, 3160]],
  zones: [{ from: 4.6, to: 7.6, surf: SURF.ANTIGRAV }, { from: 16.3, to: 19.6, surf: SURF.ANTIGRAV }],
  jumps: [
    { u: 7.95, gap: 84, power: 168 },
    { u: 11.15, gap: 640, power: 300, kind: 'glide', l: 56 },
    { u: 20.15, gap: 90, power: 205, cover: [-1.1, -0.1] },
  ],
  walls: [
    { from: 23.2, to: 0.7, side: 'both', off: 12, tex: 'neon', h: 20 },
    { from: 1.7, to: 3.9, side: 'r', off: 12, tex: 'neon', h: 20 }, { from: 5.1, to: 6.9, side: 'l', off: 12, tex: 'neon', h: 20 }, { from: 8.25, to: 10.6, side: 'r', off: 12, tex: 'neon', h: 20 },
    { from: 13.7, to: 15.9, side: 'r', off: 12, tex: 'neon', h: 20 }, { from: 17.4, to: 18.7, side: 'l', off: 12, tex: 'neon', h: 20 }, { from: 20.4, to: 22.4, side: 'r', off: 12, tex: 'neon', h: 20 },
  ],
  shortcuts: [
    { pts: [{ u: 1.25, d: -0.5 }, [2890, 2935], [2975, 2710], [2900, 2480], { u: 4.5, d: -0.4 }], hw: 38, needsBoost: false, surf: SURF.ROAD },
    { pts: [{ u: 13.2, d: -0.5 }, [1230, 1130], [1125, 1370], [1190, 1590], { u: 16.4, d: -0.5 }], hw: 36, needsBoost: false, surf: SURF.ROAD },
  ],
  pads: [{ u: 0.6, d: 0 }, { u: 4.8, d: 0.2 }, { u: 7.4, d: 0.3 }, { u: 7.4, d: -0.3 }, { u: 10.75, d: 0.3 }, { u: 10.75, d: -0.3 }, { u: 16.6, d: -0.2 }, { u: 19.6, d: 0.45 }],
  ramps: [{ u: 1.25, d: 0.4, w: 84, power: 185 }, { u: 13.15, d: 0.4, w: 84, power: 185 }],
  via: [{ u: 0.6, d: 0 }, { u: 4.8, d: 0.2 }, { u: 7.4, d: 0.3 }, { u: 10.75, d: 0.3 }, { u: 16.6, d: -0.2 }, { u: 19.6, d: 0.45 }, { u: 20.3, d: 0.5, reach: 9 }],
  lineMargin: 38,
  signs: false,
  boxes: [{ u: 0.9, n: 5 }, { u: 5.2, n: 4 }, { u: 9.45, n: 5 }, { u: 12.85, n: 5 }, { u: 18.9, n: 4 }],
  coins: [
    { u: 1.25, ds: 130, n: 4, d: 0.4 }, { u: 3, n: 4, d: -0.45 }, { u: 5.5, n: 5, d: 0, wave: 0.4 }, { u: 7, n: 5, d: 0.45, step: 40 }, { u: 10, n: 5, d: -0.45 }, { u: 12.62, n: 4, d: 0.3, d1: -0.3 },
    { u: 14.7, n: 5, d: -0.5 }, { u: 17.2, n: 5, d: 0, wave: 0.4 }, { u: 21.6, n: 4, d: -0.45 }, { at: [[2962, 2790], [2975, 2710], [2962, 2620]] },
  ],
  hazards: [
    { kind: 'asteroide', a: { u: 2.6, d: -1.5 }, b: { u: 2.7, d: 1.6 }, period: 430 }, { kind: 'asteroide', a: { u: 6.6, d: 1.6 }, b: { u: 6.6, d: -1.5 }, period: 380, phase: 0.4 },
    { kind: 'asteroide', a: { u: 9.15, d: -1.6 }, b: { u: 9.15, d: 1.5 }, period: 400, phase: 0.2 }, { kind: 'asteroide', a: { u: 13.6, d: 1.6 }, b: { u: 13.5, d: -1.6 }, period: 360, phase: 0.1 },
    { kind: 'asteroide', a: { u: 15.4, d: -1.6 }, b: { u: 15.4, d: 1.5 }, period: 420, phase: 0.6 }, { kind: 'asteroide', a: { u: 21.1, d: 1.6 }, b: { u: 21.2, d: -1.6 }, period: 390, phase: 0.8 },
    { kind: 'asteroide', a: { u: 22.6, d: -1.6 }, b: { u: 22.5, d: 1.6 }, period: 410, phase: 0.3 },
  ],
  decals: [2, 5.9, 9.8, 14, 18.1, 21.8].map((u) => ({ kind: 'arrow', u })),
  scenery: [
    { kind: 'pianeta', at: [2560, 2740], scale: 3 }, { kind: 'pianeta', at: [1530, 1340], scale: 3.4 }, { kind: 'pianeta', at: [2060, 2650], scale: 4 }, { kind: 'pianeta', at: [3600, 1900], scale: 4 }, { kind: 'pianeta', at: [480, 2000], scale: 3.6 },
    { kind: 'satellite', at: [2080, 1300], scale: 2.2 }, { kind: 'satellite', at: [3300, 3350], scale: 2 }, { kind: 'satellite', at: [620, 3200], scale: 2 },
    ...[11.55, 11.95, 12.3].map((u) => ({ kind: 'anello', at: { u, d: 0 }, scale: 1.6 })),
  ],
  scatter: [
    { kinds: ['stellina'], n: 90, min: 50, max: 700, on: [SURF.VOID], scale: [0.7, 1.4], gap: 80 },
    { kinds: ['cristalloneon'], n: 44, min: 44, max: 400, on: [SURF.VOID], scale: [1, 1.8], gap: 120 },
    { kinds: ['pianeta', 'satellite', 'anello'], n: 22, min: 160, max: 900, on: [SURF.VOID], scale: [1.2, 2.6], gap: 260 },
  ],
};
