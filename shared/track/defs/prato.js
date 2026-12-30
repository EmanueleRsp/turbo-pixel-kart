// Prato Lucente: larga e scorrevole, per imparare. Mucche che attraversano, un dosso che ne scavalca una, il ruscello da guadare o
// saltare e il giro del mulino, mezzo cerchio in una curva sola: lì si arriva alla terza scintilla.
// Al secondo giro si apre il cancello del sentiero; al terzo la curva attorno frana verso l'interno: rampa o largo.
import { SURF } from '../../constants.js';

const RUSCELLO = [[1700, 2740], [1330, 2660], [1010, 2440], [660, 2400], [330, 2480], [0, 2400]];
const SENTIERO = [{ u: 1.45, d: -0.45 }, [3010, 3290], [3125, 3040], [3110, 2680], { u: 5.4, d: -0.4 }];

export default {
  hw: 143,
  points: [[1900, 3560], [2560, 3560], [3140, 3450], [3520, 3120], [3600, 2700], [3380, 2340], [2960, 2160], [2720, 1840, 133], [2880, 1470, 133], [3270, 1240],
    [3420, 860], [3140, 540], [2700, 520], [2350, 760], [2250, 1160], [2250, 1540], [2020, 1840], [1660, 1840], [1460, 1540], [1500, 1160, 130],
    [1500, 800, 130], [1210, 560], [820, 620], [590, 950], [620, 1370], [820, 1740, 133], [740, 2160], [540, 2580], [600, 3080], [930, 3430], [1380, 3560]],
  terrain: [
    { circle: [1980, 2700, 400], surf: SURF.SHALLOW },
    { river: RUSCELLO, hw: 66, surf: SURF.SHALLOW }, { river: RUSCELLO, hw: 42, surf: SURF.WATER },
    { circle: [1980, 2700, 345], surf: SURF.WATER },
  ],
  fence: { tex: 'fence' },
  walls: [
    { side: 'r', off: 44, tex: 'fence', h: 24 },
    { from: 1.1, to: 5.7, side: 'l', off: 26, tex: 'fence', h: 24 },
    { id: 'cancello', from: 1.3, to: 2, side: 'l', off: 16, tex: 'gate', h: 30 }, { id: 'cancello', from: 5.1, to: 5.6, side: 'l', off: 16, tex: 'gate', h: 30 },
    { from: 6.4, to: 8.9, side: 'l', off: 34, tex: 'fence', h: 24 }, { from: 15.2, to: 18.4, side: 'l', off: 34, tex: 'fence', h: 24 },
    { from: 25.2, to: 26.6, side: 'l', off: 26, tex: 'fence', h: 24 },
    { from: 30, to: 0.7, side: 'l', off: 30, tex: 'barrier', h: 26 },
  ],
  jumps: [{ u: 26.35, cover: [0.02, 1], gap: 88, surf: SURF.WATER, power: 180 }],
  zones: [{ from: 26.4, ds0: 40, to: 26.4, ds1: 160, d0: -1.01, d1: 0.02, surf: SURF.SHALLOW }],
  shortcuts: [
    { id: 'siepe', pts: [{ u: 27.8, d: -0.45 }, [850, 3110], [1030, 3300], { u: 29.9, d: -0.4 }], hw: 60, needsBoost: true, surf: SURF.OFFROAD },
  ],
  pads: [{ u: 1.1, d: 0.1 }, { u: 5.35, d: -0.35 }, { u: 9.4, d: 0 }, { u: 14.5, d: 0.3 }, { u: 20.45, d: 0.1 }, { u: 30.2, d: 0.2 }, { x: 935, y: 3205, ang: 0.85 }],
  ramps: [{ u: 13.55, w: 245, power: 178 }, { u: 24.4, d: -0.4, w: 120, power: 185 }],
  via: [{ u: 1.1, d: 0.1 }, { u: 9.4, d: 0 }, { u: 14.5, d: 0.3 }, { u: 20.45, d: 0.1 }],
  boxes: [{ u: 0.7, n: 5 }, { u: 6.5, n: 5 }, { u: 12, n: 5 }, { u: 19.3, n: 5 }, { u: 25.4, n: 5 }],
  coins: [
    { u: 1.3, n: 5, d: 0.35 }, { id: 'curva', u: 3.3, n: 6, d: -0.55 }, { u: 7.3, n: 5, d: 0.5, d1: 0.1 }, { u: 10.2, n: 5, d: -0.4 },
    { u: 12.7, n: 5, d: -0.45 }, { u: 16, n: 7, d: 0.5, step: 60 }, { u: 21.3, n: 6, d: -0.5 }, { u: 24.4, ds: 130, n: 4, d: -0.4 }, { u: 28.6, n: 5, d: 0.3 },
    { id: 'sentiero', off: true, at: [[3085, 3170], [3124, 3010], [3110, 2670], [3125, 2590]] },
  ],
  letters: [{ u: 1.74, d: 0.7 }, { u: 14.37, d: -0.3 }, { u: 23.76, d: 0.35 }],
  crates: [
    { u: 1.46, d: 0.7, s: 1 }, { u: 2.27, d: 0.5, s: 2 }, { u: 4.87, d: 0.3, s: 2 }, { u: 6.37, d: -0.35, s: 3 }, { u: 8.25, d: -0.4, s: 3 }, { u: 9.75, d: 0.45, s: 1 },
    { u: 11.33, d: -0.05, s: 1 }, { u: 13.02, d: 0.05, s: 2 }, { u: 15.44, d: -0.2, s: 3 }, { u: 17.26, d: 0, s: 1 }, { u: 19.03, d: -0.65, s: 2 }, { u: 21.08, d: 0.55, s: 2 },
    { u: 22.73, d: -0.05, s: 1 }, { u: 24.32, d: 0.6, s: 1 }, { u: 27.18, d: 0.15, s: 2 }, { at: [995, 3267], s: 3 }, { u: 28.52, d: -0.05, s: 1 }, { u: 29.93, d: 0.5, s: 2 },
  ],
  hazards: [
    { kind: 'mucca', a: { u: 5.85, d: -1.35 }, b: { u: 5.85, d: 1.15 }, period: 620 },
    { kind: 'mucca', a: { u: 10.7, d: 1.2 }, b: { u: 10.7, d: -1.5 }, period: 560, phase: 0.3 },
    { kind: 'mucca', a: { u: 13.55, ds: 125, d: 1.1 }, b: { u: 13.55, ds: 125, d: -1.5 }, period: 640, phase: 0.5 },
    { kind: 'mucca', a: { u: 22.8, d: 1.15 }, b: { u: 22.8, d: -1.5 }, period: 600, phase: 0.6 },
    { kind: 'mucca', a: { u: 28.9, d: 1.15 }, b: { u: 28.9, d: -1.5 }, period: 520, phase: 0.1 },
  ],
  decals: [{ kind: 'arrow', u: 2.2 }, { kind: 'arrow', u: 7 }, { kind: 'arrow', u: 11.4 }, { kind: 'arrow', u: 15.3 }, { kind: 'arrow', u: 21 }, { kind: 'arrow', u: 27.4 }, { kind: 'puddle', u: 8.5, d: 0.5 }],
  scenery: [
    { kind: 'mulino', at: [1870, 1370], scale: 2.6, solid: true, r: 74 }, { kind: 'mulino', at: [2560, 2560], scale: 1.8, solid: true, r: 52 },
    { kind: 'mulino', at: [1080, 1130], scale: 1.8, solid: true, r: 52 }, { kind: 'mulino', at: [3780, 1700], scale: 1.9, solid: true, r: 54 },
    { kind: 'staccionata', at: [2020, 3300], scale: 1 }, { kind: 'staccionata', at: [2100, 3300], scale: 1 },
  ],
  scatter: [
    { kinds: ['albero'], n: 80, min: 90, max: 900, solid: true, r: 15, scale: [1, 1.6], gap: 100 },
    { kinds: ['cespuglio'], n: 42, min: 60, max: 420, scale: [0.8, 1.2] },
    { kinds: ['fiore'], n: 80, min: 24, max: 340, scale: [0.7, 1.1], gap: 40 },
  ],
  states: {
    2: {
      drop: { walls: ['cancello'] },
      on: { coins: ['sentiero'] },
      add: {
        shortcuts: [{ id: 'sentiero', pts: SENTIERO, hw: 46, needsBoost: false, surf: SURF.ROAD }],
        ramps: [{ x: 3118, y: 2800, ang: -1.6, w: 90, power: 180 }],
        hazards: [{ kind: 'mucca', a: [3020, 2560], b: [3230, 2560], period: 420, phase: 0.2 }],
      },
      detour: { arrows: [{ at: [3088, 3282, -0.35], dir: -1 }] },
      marks: [
        { at: { u: 1.75, d: -0.7 }, r: 90, kind: 'passaggio' },
        { at: [3118, 2850], r: 110, kind: 'passaggio' },
        { at: { u: 5.2, d: -0.7 }, r: 90, kind: 'passaggio' },
      ],
    },
    3: {
      drop: { walls: ['cancello'] },
      on: { coins: ['sentiero'] },
      off: { coins: ['curva'] },
      add: {
        shortcuts: [{ id: 'sentiero', pts: SENTIERO, hw: 46, needsBoost: false, surf: SURF.ROAD }],
        ramps: [{ x: 3118, y: 2800, ang: -1.6, w: 90, power: 180 }],
        hazards: [{ kind: 'mucca', a: [3020, 2560], b: [3230, 2560], period: 420, phase: 0.2 }],
        jumps: [{ u: 3.35, cover: [-1, -0.08], gap: 92, surf: SURF.WATER, power: 185 }],
      },
      detour: { arrows: [{ u: 3.3, d: 0.5, side: -1 }] },
      marks: [{ at: { u: 3.5, d: -0.55 }, r: 110, kind: 'crollo' }],
    },
  },
};
