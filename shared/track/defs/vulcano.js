// Canyon Vulcano: si salta la colata, si gira attorno al cratere a filo di lava, si plana sul fiume di fuoco e si esce dalla gola.
// Al secondo giro la lava sale e si mangia l'interno dell'anello; al terzo, di notte, si ritira e lascia una crosta che attraversa il cratere.
import { SURF } from '../../constants.js';

const CRUST = [{ u: 7.35, d: -0.5 }, [2150, 2440], [2130, 2250], [2050, 2000], [1970, 1760], [1920, 1600], { u: 11.2, d: -0.5 }];

export default {
  hw: 123,
  points: [[2520, 3390], [1920, 3400], [1330, 3370], [840, 3180], [680, 2770], [910, 2450], [1370, 2520], [1920, 2650, 130], [2410, 2460, 130], [2580, 1990, 130], [2390, 1510, 130], [1900, 1320, 130],
    [1400, 1470], [1010, 1630], [710, 1440], [740, 990], [1160, 690, 128], [1760, 670, 133], [2430, 680, 135], [2990, 760], [3430, 1090], [3280, 1600, 105], [3060, 1970, 103], [3210, 2360, 103], [3400, 2770], [3190, 3210]],
  terrain: [
    { circle: [1890, 1990, 545], wob: 0.02, surf: SURF.WATER },
    { river: [[1760, 2340], [1630, 2590], [1510, 2840], [1580, 3010], [1840, 3050]], hw: 52, surf: SURF.WATER },
    { circle: [1920, 3030, 125], surf: SURF.WATER },
    { river: [[2060, 1120], [2060, 910], [2100, 670], [2060, 450], [2080, 0]], hw: 190, surf: SURF.WATER }, { circle: [2060, 1070, 110], surf: SURF.WATER },
    { circle: [3020, 1420, 110], surf: SURF.WATER }, { circle: [2840, 2770, 180], surf: SURF.WATER }, { circle: [1170, 2930, 145], surf: SURF.WATER }, { circle: [570, 2140, 145], surf: SURF.WATER },
  ],
  jumps: [
    { u: 6.2, gap: 104, surf: SURF.WATER, power: 215 },
    { u: 17.1, gap: 380, surf: SURF.WATER, power: 300, kind: 'glide', l: 52 },
  ],
  bands: [{ side: 'l', from: 6.9, to: 11.6, w: 26, surf: SURF.OFFROAD }, { side: 'both', w: 24, surf: SURF.OFFROAD }],
  // Attorno al cratere niente muro all'interno: la lava si vede, e si sente.
  walls: [{ from: 11.4, to: 7.1, side: 'l', off: 16, tex: 'rock', h: 26 }, { side: 'r', off: 14, tex: 'rock', h: 20 }],
  fence: { tex: 'rock', h: 70 },
  shortcuts: [{ pts: [{ u: 18.95, d: 0.45 }, [3075, 1020], [3180, 1350], { u: 20.9, d: 0.45 }], hw: 50, needsBoost: true, surf: SURF.OFFROAD }],
  pads: [{ u: 0.5, d: 0.2 }, { u: 5.75, d: 0.3 }, { u: 5.75, d: -0.3 }, { u: 12.4, d: 0.2 }, { u: 16.75, d: 0.35 }, { u: 16.75, d: -0.35 }, { u: 22.9, d: 0 }, { x: 3110, y: 1040, ang: 1.1 }],
  ramps: [{ u: 14.6, d: 0.35, w: 105, power: 185 }, { u: 24.1, d: 0.35, w: 105, power: 185 }],
  via: [{ u: 0.5, d: 0.2 }, { u: 16.75, d: 0.35 }],
  boxes: [{ u: 0.95, n: 5 }, { u: 5.2, n: 4 }, { u: 11.7, n: 5 }, { u: 15.7, n: 4 }, { u: 21.4, n: 4 }],
  coins: [
    { u: 1.6, n: 5, d: 0.3, d1: 0.6 }, { u: 3.6, n: 5, d: 0.55, step: 40 }, { id: 'anello1', u: 7.75, n: 6, d: -0.55 }, { id: 'anello2', u: 9.6, n: 5, d: -0.55 },
    { u: 13.1, n: 5, d: 0.5 }, { u: 18, n: 4, d: -0.3, d1: 0.3 }, { u: 20.2, n: 4, d: 0.5 }, { u: 23.3, n: 5, d: 0, wave: 0.4 }, { id: 'crosta', off: true, at: [[2132, 2260], [2098, 2150], [2010, 1880], [1970, 1760]] },
  ],
  letters: [{ u: 2.41, d: -0.7 }, { u: 10.89, d: 0.45 }, { u: 19.44, d: -0.7 }],
  crates: [
    { u: 1.17, d: 0.7, s: 2 }, { u: 2.15, d: -0.7, s: 1 }, { u: 3.28, d: -0.35, s: 2 }, { u: 4.61, d: -0.35, s: 3 }, { u: 7.06, d: 0.45, s: 1 }, { u: 8.2, d: 0.45, s: 1 },
    { u: 10.58, d: 0.45, s: 1 }, { u: 11.62, d: 0.4, s: 2 }, { u: 13.07, d: -0.4, s: 3 }, { u: 14.52, d: -0.4, s: 3 }, { u: 15.98, d: 0, s: 1 }, { at: [3178, 1170], s: 3 },
    { u: 19.08, d: -0.7, s: 2 }, { u: 20.13, d: -0.35, s: 2 }, { u: 21.63, d: 0.65, s: 1 }, { u: 23.33, d: -0.7, s: 1 }, { u: 23.96, d: -0.35, s: 2 }, { u: 25.36, d: -0.55, s: 2 },
  ],
  hazards: [
    { kind: 'fiammata', u: 2.7, d: -0.5 }, { kind: 'fiammata', u: 4.6, d: 0.5, phase: 0.3 }, { kind: 'fiammata', u: 8.55, d: 0.45, phase: 0.75 },
    { kind: 'fiammata', u: 9.2, d: -0.1, phase: 0.1 }, { kind: 'fiammata', u: 10.5, d: 0.5, phase: 0.5 }, { kind: 'fiammata', u: 13.6, d: -0.45, phase: 0 },
    { kind: 'fiammata', u: 15.2, d: -0.45, phase: 0.6 }, { kind: 'fiammata', u: 21.9, d: 0.4, phase: 0.2 }, { kind: 'fiammata', u: 22.5, d: -0.45, phase: 0.7 }, { kind: 'fiammata', u: 24.6, d: -0.4, phase: 0.4 },
    { kind: 'fiammata', u: 3.9, d: -0.15, phase: 0.85 }, { kind: 'fiammata', u: 18.4, d: 0.2, phase: 0.55 },
  ],
  decals: [{ kind: 'arrow', u: 2.6 }, { kind: 'arrow', u: 4.2 }, { kind: 'arrow', u: 7.5 }, { kind: 'arrow', u: 13.2 }, { kind: 'arrow', u: 15.4 }, { kind: 'arrow', u: 19.5 }, { kind: 'arrow', u: 24.9 }, { kind: 'crack', u: 8.2, d: -0.5 }, { kind: 'crack', u: 9.9, d: -0.5 }, { kind: 'crack', u: 16.3, d: -0.3 }],
  scenery: [
    { kind: 'colonna', at: [3470, 828], scale: 2, solid: true, r: 44 }, { kind: 'colonna', at: [1040, 1240], scale: 2, solid: true, r: 44 }, { kind: 'teschio', at: [2270, 2930], scale: 1.6, solid: true, r: 48 },
    { kind: 'teschio', at: [1010, 2050], scale: 1.8, solid: true, r: 52 }, { kind: 'geyser', at: [2840, 1760], scale: 1.4 }, { kind: 'geyser', at: [2430, 3110], scale: 1.4 }, { kind: 'geyser', at: [570, 1760], scale: 1.4 },
  ],
  scatter: [
    { kinds: ['rocciascura'], n: 74, min: 60, max: 800, solid: true, r: 28, scale: [1, 1.8], gap: 100 },
    { kinds: ['cactus'], n: 40, min: 44, max: 600, solid: true, r: 14, scale: [0.9, 1.3], gap: 80 },
    { kinds: ['geyser', 'teschio', 'colonna'], n: 26, min: 60, max: 600, scale: [0.9, 1.3], gap: 150 },
  ],
  states: {
    2: {
      add: {
        zones: [{ from: 7.7, to: 8.35, d0: -1.01, d1: -0.3, surf: SURF.WATER }, { from: 9.4, to: 10.1, d0: -1.01, d1: -0.3, surf: SURF.WATER }],
        bands: [{ side: 'l', from: 7.7, to: 8.35, w: 110, surf: SURF.WATER }, { side: 'l', from: 9.4, to: 10.1, w: 110, surf: SURF.WATER }],
      },
      off: { coins: ['anello1', 'anello2'] },
      detour: { arrows: [{ u: 7.66, d: 0.5, side: -1 }, { u: 9.36, d: 0.5, side: -1 }] },
      marks: [
        { at: { u: 8, d: -0.7 }, r: 130, kind: 'lava' },
        { at: { u: 9.75, d: -0.7 }, r: 130, kind: 'lava' },
      ],
    },
    3: {
      set: { mood: 'brace' },
      add: {
        terrain: [{ circle: [2200, 2400, 190], wob: 0.03, surf: SURF.OFFROAD }], // la riva scoperta: chi entra largo tocca roccia, non lava
        shortcuts: [{ id: 'crosta', pts: CRUST, hw: 42, needsBoost: false, surf: SURF.ROAD }],
        scenery: [[2045, 2275], [2215, 2235], [1880, 1695], [2030, 1665]].map((at) => ({ kind: 'colonna', at, scale: 1.1, solid: true, r: 20 })),
      },
      on: { coins: ['crosta'] },
      detour: { arrows: [{ at: [2215, 2400, -1.2], dir: -1 }] },
      marks: [
        { at: { u: 7.4, d: -0.8 }, r: 130, kind: 'passaggio' },
        ...[[2140, 2300], [2050, 2000], [1950, 1700]].map((at) => ({ at, r: 130, kind: 'passaggio' })),
      ],
    },
  },
};
