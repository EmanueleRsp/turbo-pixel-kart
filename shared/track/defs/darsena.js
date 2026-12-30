// Arena Darsena: un molo tra due bacini. Si passa dai pontili stretti, si salta da una banchina all'altra o si finisce in acqua.
import { SURF } from '../../constants.js';
import { circlePts } from '../spline.js';

const C = 2048;
/** Vasca con gli spigoli smussati. */
const CUT = 46;
const pool = (x0, y0, x1, y1) => [[x0 + CUT, y0], [x1 - CUT, y0], [x1, y0 + CUT], [x1, y1 - CUT], [x1 - CUT, y1], [x0 + CUT, y1], [x0, y1 - CUT], [x0, y0 + CUT]];
/** Un parabordo su ogni smusso: chi taglia lo spigolo ci rimbalza invece di finire in acqua. */
const bumpers = (p) => [[1, 2], [3, 4], [5, 6], [7, 0]].map(([a, b]) => [p[a], p[b]]);
/** Ogni forma e la sua gemella, girata di mezzo giro attorno al centro. */
const twin = (pts) => [pts, pts.map(([x, y]) => [2 * C - x, 2 * C - y])];
const POOLS = [pool(1390, 1470, 1640, 1660), pool(1390, 1836, 1640, 2260), pool(1390, 2436, 1640, 2630), pool(1780, 1290, 2316, 1420)].flatMap(twin);
const both = (list) => list.flatMap(([x, y, ...more]) => [[x, y, ...more], [2 * C - x, 2 * C - y, ...more]]);

export default {
  outline: [[1210, 1100], [2886, 1100], [2996, 1210], [2996, 2886], [2886, 2996], [1210, 2996], [1100, 2886], [1100, 1210]],
  sharp: true,
  rim: { tex: 'wood', h: 34 },
  startR: 760,
  // Ognuno parte e rientra con la strada libera davanti: verso il centro ci sarebbe subito una vasca.
  starts: [[1300, 1748, 0], [1300, 2348, 0], [1790, 1960, Math.PI / 2], [1300, 1170, 0], [1740, 1520, 0], [1300, 2860, 0]].flatMap(([x, y, a]) => [[x, y, a], [2 * C - x, 2 * C - y, a + Math.PI]]),
  terrain: [
    ...POOLS.map((poly) => ({ poly, sharp: true, surf: SURF.WATER })),   // tra una vasca e l'altra di ogni bacino resta un pontile
    { circle: [C, C, 132], wob: 0, surf: SURF.OFFROAD },
  ],
  walls: [
    ...POOLS.flatMap(bumpers).map((pts) => ({ pts, tex: 'barrier', h: 18 })),
    { pts: circlePts(C, C, 70, 14), closed: true, tex: 'rock', h: 26 },
    ...twin([[1800, 1600], [1960, 1600], [1960, 1680], [1800, 1680]]).map((pts) => ({ pts, closed: true, tex: 'barrier', h: 34 })),
    ...twin([[2160, 1640], [2320, 1640], [2320, 1720], [2160, 1720]]).map((pts) => ({ pts, closed: true, tex: 'barrier', h: 34 })),
    ...twin([[1250, 1400], [1250, 1620]]).map((pts) => ({ pts, tex: 'wood', h: 28 })), ...twin([[1250, 2380], [1250, 2620]]).map((pts) => ({ pts, tex: 'wood', h: 28 })),
    ...twin([[1560, 1230], [1700, 1230]]).map((pts) => ({ pts, tex: 'wood', h: 28 })),
  ],
  // Rampe sui bordi dei bacini, una per verso: chi parte lanciato arriva di là.
  ramps: [
    ...both([[1356, 2048]]).map(([x, y], i) => ({ x, y, ang: i ? Math.PI : 0, w: 120, l: 50, power: 236 })),
    ...both([[1674, 1950]]).map(([x, y], i) => ({ x, y, ang: i ? 0 : Math.PI, w: 100, l: 50, power: 236 })),
    ...both([[C, 1262]]).map(([x, y], i) => ({ x, y, ang: i ? -Math.PI / 2 : Math.PI / 2, w: 130, l: 48, power: 200 })),
  ],
  pads: both([[1170, 2048], [2560, 1180]]).map(([x, y], i) => ({ x, y, ang: [-Math.PI / 2, Math.PI / 2, 0, Math.PI][i] })),
  boxes: both([[1508, 1748], [1508, 2348], [1180, 1290], [2700, 1190], [1740, 2048], [1880, 1500], [2240, 1560], [C, 1840], [1200, 1960], [1500, 2740]]),
  coins: both([[1850, 1190], [1910, 1190], [1970, 1190], [2130, 1190], [2190, 1190], [1200, 1700], [1200, 1760], [1200, 1820], [1740, 1800], [1740, 1860], [1740, 1920], [2090, 1240 + 230], [1950, 1960], [1950, 2130]]),
  scenery: [
    { kind: 'lampara', at: [C, C], scale: 1.5, solid: true, r: 40 },
    ...both([[1515, 1565], [1515, 2533]]).map((at) => ({ kind: 'barca', at, scale: 1 })),
    ...both([[1880, 1640], [2240, 1680]]).map((at) => ({ kind: 'cassa', at, scale: 1.1 })),
    ...both([[1360, 1440], [1670, 1440], [1360, 2680], [1670, 2680]]).map((at) => ({ kind: 'lampara', at, scale: 0.9 })),
    ...both([[1880, 1355], [2200, 1355]]).map((at) => ({ kind: 'boa', at, scale: 0.9 })),
  ],
  // La prova dei cristalli: quattro sopra l'acqua, da prendere in volo; sui pontili e tra le cataste ci sono casse da infilare in mezzo.
  crystals: both([
    [1516, 2048, 32], [C, 1376, 22], [1920, 1930],
    [1621, 1748], [1580, 2348], [1150, 1560], [1240, 1160], [1630, 1165], [2280, 1150], [2060, 1660],
  ]),
  tnt: both([[1572, 2296], [1640, 2396], [1560, 1165], [2330, 1190], [1740, 1800]]),
  unstable: both([[1571, 1702], [1571, 1794], [1671, 1702], [1671, 1794], [1175, 1450], [2019, 1619], [2101, 1619], [2019, 1701], [2101, 1701]]),
  // Il turbo prima della rampa larga: senza, il cristallo si prende ma sotto i 150cc si finisce in acqua. Una bomba lanciata dalla rampa apre la gabbia che si ha
  // davanti atterrando, l'altra quella sul pontile.
  gifts: both([[1252, 2048, 'peperone'], [C, 1176, 'bomba'], [2190, 1768, 'bomba']]),
  hazards: [
    { kind: 'medusa', a: [1470, 1960], b: [1470, 2160], period: 420 }, { kind: 'medusa', a: [2626, 2160], b: [2626, 1960], period: 420, phase: 0.3 },
    { kind: 'medusa', a: [1700, 1470], b: [2400, 1470], period: 760, phase: 0.1 }, { kind: 'medusa', a: [2400, 2626], b: [1700, 2626], period: 760, phase: 0.6 },
  ],
  scatter: [
    { kinds: ['canne'], n: 80, min: 0, max: 1e9, scale: [0.9, 1.5], gap: 80 }, { kinds: ['cassa', 'boa', 'pontile'], n: 40, min: 0, max: 1e9, gap: 110 }, { kinds: ['faro'], n: 3, min: 0, max: 1e9, scale: [1, 1.2], gap: 700 },
  ],
};
