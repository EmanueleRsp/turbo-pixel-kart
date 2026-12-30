// Metropoli Neon: isolati ad angolo retto, incroci col traffico, il viadotto sul vuoto, la rotonda della torre e l'autostrada in antigravità.
// Al secondo giro il cantiere finisce e il vicolo diventa strada; al terzo cede mezza corsia del viadotto.
import { SURF } from '../../constants.js';
import { corners } from '../spline.js';

const ALLEY = [{ u: 6.4, d: -0.3 }, [990, 2700], [1010, 2600], [1010, 2480], [995, 2380], { u: 12.5, d: -0.2 }];
const OPEN_ALLEY = { id: 'vicolo', pts: ALLEY, hw: 44, needsBoost: false, surf: SURF.ROAD };
const ALLEY_CAR = { kind: 'auto', pts: [[1010, 2380], [1010, 2740]], speed: 110, wait: 70, r: 20 };

// Rettilinei: dopo l'angolo k (0..11) la strada dritta sta attorno a u = 3.5 + 3k.
export default {
  hw: 128,
  points: corners([2350, 3560], [[560, 3560, 240], [560, 2880, 165], [1340, 2880, 165], [1340, 2220, 165], [560, 2220, 180], [560, 640, 270], [1980, 640, 230],
    [1980, 2180, 385, 140], [2760, 2180, 385, 140], [2760, 1250, 200], [3560, 1250, 230], [3560, 3560, 300]]),
  terrain: [
    { sharp: true, poly: [[0, 0], [1700, 0], [1700, 900], [1000, 900], [1000, 2030], [0, 2030]], surf: SURF.VOID },
    { sharp: true, poly: [[3250, 1560], [4096, 1560], [4096, 3230], [3250, 3230]], surf: SURF.VOID },
  ],
  streets: [
    { pts: [[1700, 3370], [1700, 3750]], hw: 66 },
  ],
  zones: [{ from: 14.8, to: 18.6, surf: SURF.ANTIGRAV }, { from: 33, to: 34, surf: SURF.ANTIGRAV }],
  jumps: [{ u: 33.62, gap: 90, power: 205, cover: [0.1, 1.1] }],
  // Sui viadotti la sponda è bassa: si vede il vuoto.
  walls: [{ from: 34, to: 14.9, h: 26 }, { from: 14.9, to: 18.4, h: 13 }, { from: 18.4, to: 33, h: 26 }, { from: 33, to: 34, h: 13 }].map((w) => ({ ...w, side: 'both', off: 14, tex: 'neon' })),
  fence: { tex: 'neon', h: 60 },
  shortcuts: [
    { id: 'vicolo', pts: ALLEY, hw: 50, needsBoost: true, surf: SURF.OFFROAD },
    { pts: [{ u: 21.7, d: -0.4 }, [2110, 1640], [2230, 1700], [2370, 1712], [2510, 1700], [2630, 1640], { u: 27.5, d: -0.4 }], hw: 50, needsBoost: true, surf: SURF.OFFROAD },
  ],
  pads: [{ u: 0.45, d: 0.3 }, { u: 9.5, d: 0 }, { u: 15.25, d: 0.35 }, { u: 18.5, d: -0.4 }, { u: 24.5, d: 0.3 }, { u: 33.2, d: -0.3 }, { u: 33.45, d: 0.45 }, { u: 33.8, d: -0.3 }],
  ramps: [{ u: 30.5, d: -0.4, w: 105, power: 185 }],
  via: [{ u: 0.45, d: 0.3 }, { u: 15.25, d: 0.35 }],
  boxes: [{ u: 0.75, n: 5 }, { u: 6.25, n: 4 }, { u: 15.4, n: 5 }, { u: 21.35, n: 4 }, { u: 30.2, n: 4 }, { u: 33.3, n: 5 }],
  coins: [
    { u: 3.3, n: 4, d: 0.4 }, { u: 9.35, n: 4, d: -0.5 }, { u: 12.4, n: 4, d: 0.2, wave: 0.4 }, { u: 18.2, n: 5, step: 80, d: 0, wave: 0.5 },
    { u: 23, n: 7, d: -0.55 }, { u: 33.62, ds: 160, n: 4, d: 0.55 }, { u: 33.05, n: 6, step: 60, d: 0, wave: 0.55 }, { at: [[1010, 2600], [1010, 2540], [1010, 2480]] },
  ],
  letters: [{ u: 0.83, d: -0.55 }, { u: 18.48, d: 0.5 }, { u: 31.38, d: -0.65 }],
  crates: [
    { u: 0.41, d: -0.7, s: 2 }, { u: 0.93, d: -0.6, s: 3 }, { u: 3.96, d: -0.4, s: 2 }, { at: [1012, 2523], s: 3 }, { u: 7.59, d: 0.3, s: 2 }, { u: 11.77, d: 0.3, s: 1 },
    { u: 14.71, d: -0.4, s: 2 }, { u: 16.16, d: -0.65, s: 2 }, { u: 18.75, d: 0.6, s: 1 }, { u: 21.2, d: -0.7, s: 2 }, { at: [2360, 1712], s: 3 }, { u: 22.04, d: 0.2, s: 1 },
    { u: 25.71, d: 0.15, s: 1 }, { u: 27.94, d: -0.55, s: 2 }, { u: 33.15, d: 0.65, s: 1 }, { u: 33.47, d: 0.15, s: 1 }, { u: 34.44, d: -0.5, s: 3 }, { u: 36.47, d: 0.65, s: 1 },
  ],
  hazards: [
    { kind: 'auto', pts: [[1670, 3390], [1670, 3730]], wait: 80 }, { kind: 'auto', pts: [[1730, 3730], [1730, 3390]], wait: 110, phase: 0.5 },
    { kind: 'auto', lane: { from: 33, to: 34, d: -0.45 }, speed: 130, wait: 60 }, { kind: 'auto', lane: { from: 33, to: 34, d: -0.05 }, speed: 115, wait: 60, phase: 0.45 },
    { kind: 'auto', lane: { from: 1.1, to: 5.6, d: 0.5 }, speed: 120, wait: 80, phase: 0.3 }, { kind: 'auto', lane: { from: 22, to: 27, d: 0.5 }, speed: 125, wait: 70, phase: 0.1 },
    { kind: 'auto', lane: { from: 9, to: 11.6, d: -0.5 }, speed: 115, wait: 75, phase: 0.6 },
  ],
  decals: [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34].map((u) => ({ kind: 'arrow', u })),
  scenery: [
    ...[0.1, 0.35, 6.2, 21.3, 21.6, 30.5].flatMap((u) => [-1, 1].map((side) => ({ kind: 'lampione', at: { u, side, off: 34 }, scale: 1.2 }))),
    { kind: 'palazzo', at: [2370, 1925], scale: 3.4, solid: true, r: 90 },
    { kind: 'insegna', at: [2180, 2900], scale: 1.8 }, { kind: 'insegna', at: [3100, 1900], scale: 1.8 }, { kind: 'insegna', at: [1700, 1500], scale: 1.6 },
  ],
  signs: { off: 36 },
  scatter: [
    { kinds: ['palazzo'], n: 74, min: 90, max: 900, solid: true, r: 44, scale: [1.6, 2.8], gap: 170 },
    { kinds: ['insegna'], n: 24, min: 50, max: 300, scale: [1, 1.6], gap: 130 },
    { kinds: ['lampione', 'cono'], n: 36, min: 36, max: 260, scale: [0.9, 1.2], gap: 90 },
    { kinds: ['palazzo'], n: 26, min: 130, max: 900, on: [SURF.VOID], scale: [2, 3], gap: 200 },
  ],
  states: {
    2: {
      drop: { shortcuts: ['vicolo'] },
      add: { shortcuts: [OPEN_ALLEY], hazards: [ALLEY_CAR] },
      detour: { arrows: [{ at: [1090, 2748, 0], dir: -1 }] },
      marks: [
        { at: [1010, 2690], r: 120, kind: 'cancello' }, { at: [1010, 2420], r: 120, kind: 'cancello' },
      ],
    },
    3: {
      drop: { shortcuts: ['vicolo'] },
      add: {
        shortcuts: [OPEN_ALLEY], hazards: [ALLEY_CAR],
        jumps: [{ u: 15.72, gap: 90, power: 205, cover: [-1.1, -0.1] }, { u: 18.15, gap: 90, power: 205, cover: [0.1, 1.1] }],
      },
      detour: { arrows: [{ u: 15.69, d: 0.5, side: -1 }, { u: 18.1, d: -0.5, side: 1 }] },
      marks: [
        { at: { u: 15.78, d: -0.5 }, r: 120, kind: 'crollo' }, { at: { u: 18.25, d: 0.5 }, r: 120, kind: 'crollo' },
      ],
    },
  },
};
