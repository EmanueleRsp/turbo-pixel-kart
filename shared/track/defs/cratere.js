// Arena Cratere: conca di roccia con un lago di lava al centro attraversato da due ponti, isole di roccia e fiammate.
import { SURF } from '../../constants.js';
import { TAU } from '../../math.js';
import { circlePts } from '../spline.js';

const C = 2048;
const polar = (r, a) => [Math.round(C + Math.cos(a * TAU) * r), Math.round(C + Math.sin(a * TAU) * r)];
const ring = (n, r, off = 0) => Array.from({ length: n }, (_, i) => polar(r, (i + off) / n));

export default {
  outline: circlePts(C, C, 880, 28, 0.035, 1.3),
  rim: { tex: 'rock', h: 50 },
  startR: 700,
  terrain: [
    { circle: [C, C, 330], wob: 0.05, surf: SURF.WATER },
    { sharp: true, poly: [[1660, 1984], [2436, 1984], [2436, 2112], [1660, 2112]], surf: SURF.ROAD },
    { sharp: true, poly: [[1984, 1660], [2112, 1660], [2112, 2436], [1984, 2436]], surf: SURF.ROAD },
    { circle: [C, C, 130], wob: 0, surf: SURF.ROAD },
    ...ring(4, 560, 0.5).map(([x, y]) => ({ circle: [x, y, 120], surf: SURF.OFFROAD })),
  ],
  walls: [
    ...ring(4, 560, 0.5).map(([x, y]) => ({ pts: circlePts(x, y, 58, 9, 0.1, x), closed: true, tex: 'rock', h: 46 })),
    ...ring(8, 770, 0.5).map(([x, y]) => ({ pts: circlePts(x, y, 26, 6), closed: true, tex: 'rock', h: 60 })),
  ],
  // Rampe all'imbocco dei ponti: si arriva in volo fin quasi al centro, o si finisce nella lava.
  ramps: Array.from({ length: 4 }, (_, i) => { const a = i / 4; const [x, y] = polar(420, a); return { x, y, ang: a * TAU + Math.PI, w: 100, l: 46, power: 195 }; }),
  pads: Array.from({ length: 4 }, (_, i) => { const a = (i + 0.5) / 4; const [x, y] = polar(790, a); return { x, y, ang: a * TAU + Math.PI / 2 }; }),
  boxes: [...ring(8, 640, 0), ...ring(4, 420, 0.5), ...ring(4, 800, 0), [C, C]],
  coins: [...ring(24, 720, 0.25), ...ring(4, 200, 0), ...ring(4, 260, 0)],
  hazards: ring(4, 480, 0.25).concat(ring(4, 480, 0.75)).map(([x, y], i) => ({ kind: 'fiammata', x, y, phase: (i * 0.37) % 1, period: 260 })),
  scenery: [
    ...ring(4, 560, 0.5).map((at) => ({ kind: 'colonna', at, scale: 1.6, solid: true, r: 30 })),
    ...ring(4, 232, 0.5).map((at) => ({ kind: 'geyser', at, scale: 1.1 })),
  ],
  scatter: [
    { kinds: ['rocciascura'], n: 80, min: 0, max: 1e9, scale: [1.2, 2.2], gap: 120 }, { kinds: ['cactus', 'teschio', 'colonna'], n: 50, min: 0, max: 1e9, gap: 110 },
  ],
};
