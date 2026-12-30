// Fabbrica Ingranaggi: angoli retti tra pareti, la galleria delle presse, la curva della turbina, nastri e frecce turbo.
// Al secondo giro si alza la saracinesca del magazzino e si taglia sotto due presse; al terzo il cancello devia tutti nel reparto alto.
import { SURF } from '../../constants.js';
import { corners } from '../spline.js';

const { ROAD, OFFROAD, WATER } = SURF;
const BASSO = 2380, ALTO = 1760;   // i due reparti: stessa strada, un piano più in su

// Rettilinei: dopo l'angolo k (0..15) la strada dritta sta attorno a u = 3.5 + 3k.
const giro = (reparto) => corners([1700, 3560], [[3350, 3560, 190], [3350, 2950, 180], [2450, 2950, 180], [2450, reparto, 180], [3300, reparto, 190], [3300, 1150, 200],
  [2650, 1150, 170], [2650, 520, 190], [1350, 520, 300], [1350, 1150, 300], [1950, 1150, 180], [1950, 1950, 190], [1150, 1950, 180], [1150, 2620, 170], [600, 2620, 180], [600, 3560, 220]]);
const MAGAZZINO = [{ u: 6.6, d: 0.3 }, [2740, 2790], [2740, 2540], { u: 12.55, d: 0.3 }];
const vasca = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const pressa = (u, d, phase, period) => ({ kind: 'pressa', u, d, phase, ...(period && { period }) });

export default {
  hw: 123,
  points: giro(BASSO),
  terrain: [
    { sharp: true, poly: vasca(880, 2840, 2230, 3320), surf: WATER }, { sharp: true, poly: vasca(1590, 720, 2400, 940), surf: WATER },
  ],
  walls: [
    { side: 'both', off: 14, tex: 'barrier', h: 30 },
    { pts: vasca(855, 2815, 2255, 3345), closed: true, tex: 'barrier', h: 20 }, { pts: vasca(1565, 695, 2425, 965), closed: true, tex: 'barrier', h: 20 },
    { id: 'chiuso', from: 10.3, to: 11.4, side: 'l', off: 9, tex: 'gate', h: 34 },
  ],
  fence: { tex: 'barrier', h: 60, margin: 200 },
  shortcuts: [
    { id: 'magazzino', pts: MAGAZZINO, hw: 56, needsBoost: true, surf: OFFROAD },
    { id: 'scarico', pts: [{ u: 30.2, d: 0.35 }, [1690, 1360], [1690, 1760], { u: 36.45, d: 0.35 }], hw: 54, needsBoost: true, surf: OFFROAD },
  ],
  pads: [{ u: 0.5, d: 0.35 }, { u: 0.75, d: -0.35 }, { u: 15.45, d: 0 }, { u: 18.5, d: -0.3 }, { u: 24.15, d: 0 }, { u: 33.35, d: -0.35 }, { u: 45.3, d: 0.35 }, { u: 45.6, d: -0.35 }],
  ramps: [{ u: 39.35, w: 212, power: 178 }, { x: 1690, y: 1500, ang: Math.PI / 2, w: 84, power: 185 }],
  via: [{ u: 0.5, d: 0.35 }, { u: 15.45, d: 0 }, { u: 18.5, d: -0.3 }, { u: 24.15, d: 0 }, { u: 45.3, d: 0.35 }],
  boxes: [{ u: 0.85, n: 4 }, { u: 6.35, n: 4 }, { u: 15.75, n: 4 }, { u: 21.5, n: 4 }, { u: 33.6, n: 4 }, { u: 45.8, n: 4 }],
  coins: [
    { u: 3.4, n: 4, d: -0.5, d1: -0.2 }, { u: 9.4, n: 3, d: 0.45 }, { u: 18.3, n: 5, d: 0.4 }, { u: 24.25, n: 6, step: 120, d: 0, wave: 0.55 }, { u: 27.2, n: 7, d: -0.5, step: 60 },
    { u: 33.4, n: 5, d: 0.45 }, { u: 39.35, ds: 120, n: 3, d: 0 }, { u: 45.4, n: 6, d: 0, wave: 0.5, step: 60 }, { id: 'magazzino', at: [[2740, 2720], [2740, 2665], [2740, 2610]] },
  ],
  letters: [{ u: 0.66, d: -0.7 }, { u: 16.95, d: 0.5 }, { u: 40.25, d: -0.7 }],
  crates: [
    { u: 0.4, d: -0.5, s: 3 }, { u: 0.9, d: 0.65, s: 1 }, { u: 3.6, d: 0.3, s: 2 }, { u: 6.63, d: -0.7, s: 1 }, { u: 8.94, d: -0.55, s: 1 }, { u: 16.42, d: 0.45, s: 2 },
    { u: 19.64, d: -0.7, s: 3 }, { u: 23.79, d: 0.55, s: 2 }, { u: 24.7, d: -0.7, s: 2 }, { u: 26.57, d: 0.25, s: 1 }, { at: [1706, 1604], s: 3 }, { u: 30.77, d: -0.7, s: 1 },
    { u: 33.72, d: -0.65, s: 2 }, { u: 36.61, d: 0.65, s: 1 }, { u: 40.43, d: -0.45, s: 2 }, { u: 44.52, d: 0.6, s: 1 }, { u: 46.58, d: 0.55, s: 2 }, { u: 48.51, d: -0.55, s: 3 },
  ],
  hazards: [
    pressa(24.36, -0.5, 0), pressa(24.36, 0.5, 0.5), pressa(24.56, 0, 0.25), pressa(24.78, -0.5, 0.5), pressa(24.78, 0.5, 0),
    pressa(18.75, 0.5, 0.2, 230), pressa(36.75, -0.45, 0.4, 240), pressa(45.95, 0.45, 0.1, 220), pressa(45.95, -0.45, 0.6, 220),
  ],
  decals: [
    ...[15.3, 15.6, 15.9].map((u) => ({ kind: 'conveyor', u, w: 188, l: 90 })), ...[33.2, 33.5, 33.8].map((u) => ({ kind: 'conveyor', u, w: 188, l: 110 })),
    ...[1, 4, 7, 10, 13, 19, 22, 25.2, 31, 37, 40, 43, 46.3].map((u) => ({ kind: 'arrow', u })),
  ],
  scenery: [
    { kind: 'ciminiera', at: [2980, 3250], scale: 2, solid: true, r: 66 }, { kind: 'ciminiera', at: [2950, 1450], scale: 2.2, solid: true, r: 70 },
    { kind: 'ciminiera', at: [3660, 2600], scale: 2, solid: true, r: 66 }, { kind: 'ciminiera', at: [780, 1500], scale: 2.2, solid: true, r: 70 }, { kind: 'ciminiera', at: [2228, 2200], scale: 2, solid: true, r: 66 },
    { kind: 'ingranaggio', at: [1900, 1010], scale: 1.6, solid: true, r: 30 }, { kind: 'ingranaggio', at: [2690, 3250], scale: 2, solid: true, r: 52 }, { kind: 'ingranaggio', at: [860, 2180], scale: 2, solid: true, r: 52 },
    { kind: 'ingranaggio', at: [1500, 2320], scale: 2.2, solid: true, r: 56 }, { kind: 'cartello', at: [3180, 3250], scale: 1.3 }, { kind: 'cartello', at: [900, 1000], scale: 1.3 },
  ],
  signs: { off: 32 },
  scatter: [
    { kinds: ['cassa'], n: 70, min: 44, max: 600, solid: true, r: 20, scale: [0.9, 1.4], gap: 80 },
    { kinds: ['bidone'], n: 54, min: 36, max: 500, solid: true, r: 12, scale: [0.9, 1.1], gap: 60 },
    { kinds: ['ingranaggio', 'cartello'], n: 22, min: 60, max: 600, scale: [0.9, 1.4], gap: 140 },
  ],
  states: {
    2: {
      drop: { shortcuts: ['magazzino'] },
      add: {
        shortcuts: [{ id: 'magazzino', pts: MAGAZZINO, hw: 50, needsBoost: false, surf: ROAD }],
        hazards: [{ kind: 'pressa', x: 2740, y: 2735, ang: 0, phase: 0.4, period: 190 }, { kind: 'pressa', x: 2740, y: 2590, ang: 0, phase: 0.9, period: 190 }],
      },
      detour: { arrows: [{ at: [2674, 2798, Math.PI], dir: 1 }] },
      marks: [
        { at: { u: 6.6, d: 0.8 }, r: 90, kind: 'cancello' },
        { at: [2740, 2665], r: 110, kind: 'cancello' }, { at: { u: 12.55, d: 0.8 }, r: 90, kind: 'cancello' },
      ],
    },
    3: {
      set: { points: giro(ALTO) },
      drop: { shortcuts: ['magazzino'], walls: ['chiuso'] },
      off: { coins: ['magazzino'] },
      detour: {
        barriers: [{ from: 6.6, to: 7.05, side: 'r', off: 14, h: 34 }, { from: 9.28, to: 9.68, side: 'r', off: 9, h: 34 }],
      },
      marks: [
        { at: { u: 11 }, r: 120, kind: 'cancello' },
        { at: { u: 12.6 }, r: 120, kind: 'cancello' }, { at: { u: 14 }, r: 120, kind: 'cancello' },
        { at: { u: 15.4 }, r: 120, kind: 'cancello' }, { at: [2875, ALTO], r: 120, kind: 'cancello' }, { at: [2450, 2000], r: 120, kind: 'cancello' },
      ],
    },
  },
};
