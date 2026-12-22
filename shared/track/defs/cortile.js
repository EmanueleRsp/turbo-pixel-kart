// Arena Cortile: quadrato fiorito con quattro blocchi di siepe, una fontana al centro e rampe sugli assi.
import { SURF } from '../../constants.js';
import { circlePts } from '../spline.js';

const C = 2048;
/** Ripete una forma nei quattro quadranti, ruotandola di 90 gradi attorno al centro. */
const quad = (pts) => [0, 1, 2, 3].map((q) => pts.map(([x, y]) => {
  let dx = x - C, dy = y - C;
  for (let i = 0; i < q; i++) [dx, dy] = [-dy, dx];
  return [C + dx, C + dy];
}));
const spin = (list) => quad(list).flat();

export default {
  outline: [[1300, 1160], [2796, 1160], [2936, 1300], [2936, 2796], [2796, 2936], [1300, 2936], [1160, 2796], [1160, 1300]],
  sharp: true,
  rim: { tex: 'fence', h: 34 },
  startR: 720,
  terrain: [
    ...quad([[1330, 1330], [1500, 1330], [1500, 1500], [1330, 1500]]).map((poly) => ({ poly, sharp: true, surf: SURF.OFFROAD })),
    { circle: [C, C, 150], wob: 0, surf: SURF.OFFROAD },
  ],
  walls: [
    { pts: circlePts(C, C, 78, 16), closed: true, tex: 'rock', h: 26 },
    ...quad([[1650, 1560], [1840, 1560], [1840, 1640], [1730, 1640], [1730, 1750], [1650, 1750]]).map((pts) => ({ pts, closed: true, tex: 'fence', h: 30 })),
    ...quad([[1330, 1900], [1330, 2196]]).map((pts) => ({ pts, tex: 'barrier', h: 28 })),
  ],
  ramps: [0, 1, 2, 3].map((q) => { const a = (q * Math.PI) / 2; return { x: C + Math.cos(a) * 430, y: C + Math.sin(a) * 430, ang: a + Math.PI, w: 110, l: 48, power: 190 }; }),
  pads: [0, 1, 2, 3].map((q) => { const [x, y] = quad([[2400, 1250]])[q][0]; return { x, y, ang: (q * Math.PI) / 2 }; }),
  boxes: spin([[2048, 1810], [1500, 1690], [1250, 1540], [1420, 2048], [1780, 1360], [1250, 1250]]),
  coins: spin([[1900, 1250], [1960, 1250], [2020, 1250], [2080, 1250], [2140, 1250], [1790, 1790], [1840, 1840]]),
  scenery: [
    { kind: 'mulino', at: [C, C], scale: 1.1, solid: true, r: 48 },
    ...spin([[1415, 1415]]).map((at) => ({ kind: 'albero', at, scale: 1.7, solid: true, r: 20 })),
    ...spin([[1360, 1360], [1470, 1360], [1360, 1470], [1470, 1470]]).map((at) => ({ kind: 'fiore', at, scale: 0.9 })),
    ...spin([[1690, 1600], [1790, 1600], [1690, 1700]]).map((at) => ({ kind: 'cespuglio', at, scale: 1.1 })),
  ],
  hazards: [
    { kind: 'mucca', a: [1560, 1250], b: [2536, 1250], period: 900 }, { kind: 'mucca', a: [2536, 2846], b: [1560, 2846], period: 900, phase: 0.25 },
  ],
  scatter: [
    { kinds: ['albero'], n: 70, min: 0, max: 1e9, scale: [1.2, 1.9], gap: 110 }, { kinds: ['cespuglio', 'fiore'], n: 60, min: 0, max: 1e9, gap: 60 },
  ],
};
