// Arena Cratere: conca di roccia con un lago di lava al centro attraversato da due ponti, isole di roccia e fiammate.
import { SURF } from '../../constants.js';
import { TAU } from '../../math.js';
import { circlePts } from '../spline.js';

const C = 2048;
const polar = (r, a) => [Math.round(C + Math.cos(a * TAU) * r), Math.round(C + Math.sin(a * TAU) * r)];
const ring = (n, r, off = 0) => Array.from({ length: n }, (_, i) => polar(r, (i + off) / n));
/** Cristalli chiusi, uno per lato della conca, a metà tra due partenze. */
const CAGED = [[1310, 2068], [1985, 1290], [2810, 2068], [1999, 2806]];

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
  // La prova dei cristalli. Un ponte si imbocca dalla rampa e il suo cristallo si prende in volo; i quattro al largo stanno tra casse instabili,
  // con un varco per lato: ci si passa dritti, o le si fa saltare.
  crystals: [
    [1748, 2048, 22], [2048, 1748, 22], [2348, 2048, 22], [2048, 2348, 22], [C, C], ...CAGED,
    [1280, 1700], [1740, 1680], [1740, 1260], [2300, 1280], [2520, 1520], [2340, 1820], [2700, 2560], [2400, 2780], [1660, 2820], [1400, 2600], [1660, 2340],
  ],
  tnt: [[1790, 1640], [2395, 1775], [1610, 2295], [1330, 1660], [1690, 1295], [2255, 1240], [2655, 2600], [2440, 2735], [1615, 2780], [1440, 2650], [2000, 2000], [2096, 2096]],
  unstable: CAGED.flatMap(([x, y]) => [[x - 41, y - 41], [x + 41, y - 41], [x - 41, y + 41], [x + 41, y + 41]]),
  // Da ogni bomba c'è una gabbia alla distanza di un lancio; il turbo sta sugli altri due archi, dove la strada è libera.
  gifts: [[1440, 1565, 'bomba'], [2656, 2532, 'bomba'], [2330, 1500, 'peperone'], [1766, 2596, 'peperone']],
  hazards: ring(4, 480, 0.25).concat(ring(4, 480, 0.75)).map(([x, y], i) => ({ kind: 'fiammata', x, y, phase: (i * 0.37) % 1, period: 260 })),
  scenery: [
    ...ring(4, 560, 0.5).map((at) => ({ kind: 'colonna', at, scale: 1.6, solid: true, r: 30 })),
    ...ring(4, 232, 0.5).map((at) => ({ kind: 'geyser', at, scale: 1.1 })),
  ],
  scatter: [
    { kinds: ['rocciascura'], n: 80, min: 0, max: 1e9, scale: [1.2, 2.2], gap: 120 }, { kinds: ['cactus', 'teschio', 'colonna'], n: 50, min: 0, max: 1e9, gap: 110 },
  ],
};
