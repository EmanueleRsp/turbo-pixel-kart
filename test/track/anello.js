// Anello di prova che cambia a ogni giro: al secondo il ponte crolla e si apre un passaggio, al terzo il ponte torna.
import { SURF } from '../../shared/constants.js';

const bridge = { u: 3.4, gap: 190, surf: SURF.WATER, cover: [-1, 0.45], power: 190 };
export const ANELLO = {
  id: 'anello', hw: 96, fence: { tex: 'fence' },
  points: [[2000, 3000], [2700, 3000], [3150, 2650], [3150, 2050], [3000, 1450], [2350, 1200], [1500, 1200], [1000, 1700], [1000, 2500], [1350, 3000]],
  walls: [{ side: 'r', off: 40, tex: 'fence', h: 24 }],
  boxes: [{ u: 1, n: 5 }, { id: 'ponte', u: 3.5, n: 5 }],
  coins: [{ u: 5, n: 5 }, { id: 'tarde', u: 5.5, n: 4, off: true }],
  pads: [{ u: 6.5 }], hazards: [],
  scatter: [{ kinds: ['albero'], n: 40, min: 90, max: 900, solid: true, r: 15, gap: 90 }],
  states: {
    2: {
      add: {
        walls: [{ pts: [[2820, 2180], [2820, 2120], [2820, 2060]], tex: 'gate' }], jumps: [bridge],
        shortcuts: [{ id: 'guado', pts: [{ u: 2.5, d: -0.5 }, [2900, 2050], { u: 4.2, d: -0.5 }], hw: 50, needsBoost: false, surf: SURF.ROAD }],
      },
      off: { boxes: ['ponte'] },
      detour: { arrows: [{ u: 2.2, d: 0.6 }] },
      marks: [{ at: { u: 3.5 }, r: 120, kind: 'crollo' }],
    },
    3: { on: { coins: ['tarde'] }, set: { mood: 'tramonto' }, detour: { arrows: [{ u: 2.2, d: 0 }] }, marks: [{ at: { u: 3.5 }, r: 120, kind: 'passaggio' }] },
  },
};
