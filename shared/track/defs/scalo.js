// Scalo degli Scambi: un bivio a tre vie in mezzo ai binari, e i cancelli ne aprono una diversa a ogni giro.
// Primo giro: il piazzale dei container, largo e veloce. Secondo: la rotonda delle locomotive, tutta curve.
// Terzo: dritti attraverso il fascio dei binari, saltando sopra i carrelli in corsa.
import { SURF } from '../../constants.js';
import { buildPath, distToPolyline } from '../spline.js';

const { OFFROAD: GRAVEL, ROAD, MUD } = SURF;
const HW = 128;

const ways = {
  1: [[3220, 820], [3470, 1250], [3300, 1710], [2850, 1870], [2510, 1560], [2110, 1320], [1660, 1460], [1510, 1910]],
  2: [[2980, 970], [2810, 1340], [2380, 1340], [1980, 1070], [1530, 1070], [1270, 1430], [1280, 1860], [1480, 2210]],
  3: [[3180, 860], [3390, 1230], [3210, 1590], [2780, 1710], [2330, 1710], [1880, 1710], [1490, 1800], [1400, 2130]],
};
const route = (way) => [[1530, 630], [2100, 630, 140], [2660, 670, 140], ...way, [1720, 2440], [2090, 2740], [2600, 2760], [3090, 2660], [3430, 2910, 135], [3350, 3310, 138],
  [2890, 3450, 135], [2320, 3340], [1760, 3230], [1190, 3320], [720, 3190], [550, 2720], [650, 2170, 120], [720, 1590, 120], [550, 1090], [860, 680]];

const FROM = 1.75, TO = 11.6;       // tratto del bivio, in punti di controllo
const paths = Object.fromEntries(Object.entries(ways).map(([n, way]) => [n, buildPath(route(way), HW)]));
const line = (n) => { const { path, sOf } = paths[n], a = sOf(FROM), b = sOf(TO); return path.filter((p) => p.s >= a && p.s <= b); };

/**
 * Le due vie chiuse in un giro: asfalto in vista, e lungo la via aperta pareti che diventano cancelli dove le altre si staccano.
 * I cancelli che passano per i punti `block` sono transenne: lì chi arriva sarebbe tentato di infilarsi.
 */
function switchTo(n, block = []) {
  const open = line(n), shut = Object.keys(ways).filter((k) => k !== String(n)).map((k) => line(k).map((p) => [p.x, p.y])), walls = [];
  for (const side of [-1, 1]) {
    let run = null;
    for (const p of open) {
      const x = p.x - Math.sin(p.ang) * side * (p.hw + 14), y = p.y + Math.cos(p.ang) * side * (p.hw + 14), tex = shut.some((l) => distToPolyline(l, x, y) < HW + 6) ? 'gate' : 'barrier';
      if (run?.tex !== tex) { const last = run?.pts.at(-1); run = { tex, h: tex === 'gate' ? 30 : 24, pts: last ? [last] : [] }; walls.push(run); }
      run.pts.push([Math.round(x), Math.round(y)]);
    }
  }
  const lines = walls.filter((w) => w.pts.length > 1), blocked = (w) => w.tex === 'gate' && block.some(([x, y]) => distToPolyline(w.pts, x, y) < 30);
  return { terrain: shut.map((l) => ({ river: l.filter((_, i) => i % 6 === 0), hw: HW, surf: ROAD })), walls: lines.filter((w) => !blocked(w)), barriers: lines.filter(blocked).map(({ pts }) => ({ pts })) };
}
const first = switchTo(1), second = switchTo(2, [[2745, 572]]), third = switchTo(3, [[2669, 801], [2704, 1600]]);
const FIXED = [
  { from: 25.4, to: 1.75, side: 'both', off: 14, tex: 'barrier', h: 24 },
  { from: 11.6, to: 13, side: 'both', off: 14, tex: 'barrier', h: 24 },
  { from: 14, to: 17.2, side: 'l', off: 24, tex: 'barrier', h: 24 }, { from: 19.7, to: 22.2, side: 'l', off: 24, tex: 'barrier', h: 24 }, { from: 23.6, to: 25.4, side: 'l', off: 24, tex: 'barrier', h: 24 },
];
/** Fasci di binari: i carrelli corrono qui sopra, e la strada li attraversa a raso. */
const RAILS = [
  [[2060, 720], [2210, 1140], [2310, 1440], [2450, 1770], [2640, 2150], [2780, 2530], [2810, 2740], [2850, 3000], [2960, 3560], [3010, 3830]],
  [[1960, 800], [2100, 1180], [2210, 1500], [2350, 1830], [2540, 2210], [2680, 2570], [2710, 2760], [2720, 3000], [2700, 3500], [2660, 3830]],
  [[150, 2020], [350, 1970], [680, 1880], [1010, 1810], [1400, 1770], [1900, 1860], [2500, 2060], [3040, 2110], [3860, 1960]],
  [[150, 2110], [360, 2060], [690, 1970], [1020, 1900], [1400, 1862], [1880, 1950], [2480, 2150], [3040, 2202], [3860, 2050]],
  [[2200, 3830], [2120, 3600], [2050, 3290], [1990, 3020], [1900, 2860]], [[3900, 1360], [3680, 1400], [3430, 1440], [3130, 1480], [2900, 1500]],
];

export default {
  base: GRAVEL,
  hw: HW,
  points: route(ways[1]),
  terrain: first.terrain,
  fence: { tex: 'barrier', h: 34 },
  walls: [...first.walls, ...FIXED],
  shortcuts: [
    { pts: [{ u: 13.75, d: 0.4 }, [3030, 2850], [3060, 3110], [2920, 3290], { u: 17.4, d: 0.35 }], hw: 60, needsBoost: true, surf: GRAVEL },
    { pts: [{ u: 20.2, d: 0.35 }, [910, 3100], [800, 2850], [720, 2570], { u: 22.75, d: 0.3 }], hw: 44, needsBoost: false, surf: ROAD },
  ],
  pads: [{ u: 0.9, d: 0 }, { u: 12.4, d: 0 }, { u: 17.3, d: 0.3 }, { u: 23.3, d: 0 }, { x: 3050, y: 2960, ang: 1.5 }],
  ramps: [{ u: 13.4, d: -0.45, w: 108, power: 185 }, { u: 18.7, d: 0.1, w: 138, power: 188 }, { x: 3040, y: 3120, ang: 1.85, w: 88, power: 185 }],
  via: [{ u: 0.9, d: 0 }, { u: 12.4, d: 0 }, { u: 17.3, d: 0.3 }, { u: 23.3, d: 0 }],
  boxes: [{ u: 0.6, n: 5 }, { u: 5.1, n: 5 }, { u: 8.4, n: 5 }, { u: 12.7, n: 5 }, { u: 15.4, n: 5 }, { u: 19.3, n: 5 }, { u: 23.8, n: 4 }],
  coins: [
    { u: 1.4, n: 5, d: 0.4 }, { u: 3.6, n: 6, d: 0.45 }, { u: 6.4, n: 5, d: -0.4 }, { u: 9.4, n: 5, d: 0.4 }, { u: 13.4, ds: 125, n: 4, d: -0.45 }, { u: 16, n: 5, d: 0.5 },
    { u: 18.7, ds: 125, n: 4, d: 0.1 }, { at: [[870, 3020], [800, 2850], [750, 2660]] }, { u: 21.5, n: 5, d: -0.4 }, { u: 24.4, n: 5, d: 0.4, d1: -0.2 },
  ],
  letters: [{ u: 1.7, d: -0.7 }, { u: 13.96, d: -0.3 }, { u: 20.71, d: -0.5 }],
  crates: [
    { u: 1.15, d: 0.7, s: 1 }, { u: 11.53, d: 0.7, s: 1 }, { u: 12.08, d: 0.65, s: 2 }, { u: 13.24, d: -0.7, s: 1 }, { at: [3066, 3071], s: 3 }, { u: 14.6, d: 0, s: 1 },
    { u: 16.1, d: -0.2, s: 2 }, { u: 17.1, d: -0.5, s: 2 }, { u: 18, d: 0.55, s: 2 }, { u: 19.7, d: -0.7, s: 1 }, { at: [786, 2807], s: 3 }, { u: 20.47, d: -0.45, s: 2 },
    { u: 21.56, d: -0.2, s: 2 }, { u: 22.49, d: -0.65, s: 3 }, { u: 23.4, d: 0.7, s: 2 }, { u: 24.54, d: -0.7, s: 1 }, { u: 25.44, d: 0, s: 1 }, { u: 26.35, d: -0.65, s: 3 },
  ],
  hazards: [
    { kind: 'carrellino', pts: [[2780, 2530], [2810, 2740], [2850, 3000]], wait: 110 }, { kind: 'carrellino', pts: [[2120, 3600], [2050, 3290], [1990, 3020]], wait: 120, phase: 0.4 },
    { kind: 'carrellino', pts: [[350, 1970], [680, 1880], [1010, 1810]], wait: 90, phase: 0.2 },
    { kind: 'carrellino', id: 'piazzale', pts: [[3680, 1400], [3430, 1440], [3130, 1480]], wait: 100 }, { kind: 'carrellino', id: 'piazzale', pts: [[2450, 1770], [2310, 1440], [2210, 1140]], wait: 90, phase: 0.5 },
  ],
  decals: [...RAILS.map((pts) => ({ kind: 'rails', pts })), ...[2.4, 4.2, 6.2, 9, 14.6, 16.4, 21, 25.2].map((u) => ({ kind: 'arrow', u }))],
  scenery: [
    ...[25.8, 0.3, 1.2].flatMap((u) => [-1, 1].map((side) => ({ kind: 'segnale', at: { u, side, off: 34 }, scale: 1 }))),
    { kind: 'gru', at: [3090, 1370], scale: 1.6, solid: true, r: 40 }, { kind: 'gru', at: [2570, 3070], scale: 1.6, solid: true, r: 40 }, { kind: 'gru', at: [1110, 2470], scale: 1.5, solid: true, r: 40 },
    { kind: 'respingente', at: [2060, 1550], scale: 1.2 }, { kind: 'respingente', at: [1720, 1250], scale: 1.2 },
  ],
  signs: { off: 40 },
  scatter: [
    { kinds: ['vagone'], n: 60, min: 80, max: 900, solid: true, r: 42, scale: [1, 1.3], gap: 170 },
    { kinds: ['balla', 'respingente'], n: 44, min: 46, max: 600, scale: [0.8, 1.2], gap: 100 },
    { kinds: ['segnale'], n: 24, min: 40, max: 300, scale: [0.9, 1.1], gap: 170 },
  ],
  states: {
    2: {
      set: { points: route(ways[2]), terrain: second.terrain, walls: [...second.walls, ...FIXED] },
      // I cartelli si vedono dal traguardo; la transenna chiude la via larga del primo giro.
      detour: { arrows: [{ u: 1.05, d: 0.5 }], barriers: second.barriers },
      marks: [
        { at: [2920, 730], r: 130, kind: 'cancello' }, { at: [2810, 1250], r: 150, kind: 'cancello' }, { at: [2100, 1160], r: 150, kind: 'cancello' },
        { at: [1370, 1340], r: 150, kind: 'cancello' }, { at: [1420, 2020], r: 150, kind: 'cancello' },
      ],
    },
    3: {
      set: { points: route(ways[3]), terrain: third.terrain, walls: [...third.walls, ...FIXED] },
      add: { ramps: [{ u: 5.25, d: 0, w: 150, power: 188 }, { u: 6.4, d: 0, w: 150, power: 188 }] },
      // Dritti due volte: oltre la curva stretta della rotonda e sopra i binari, dove le altre vie si staccano a destra.
      detour: {
        arrows: [{ u: 1.05, d: 0 }, { u: 5.85, d: 0 }],
        barriers: third.barriers,
      },
      marks: [
        { at: [3000, 780], r: 130, kind: 'cancello' }, { at: [3320, 1340], r: 150, kind: 'cancello' }, { at: [2780, 1710], r: 150, kind: 'cancello' },
        { at: [2190, 1710], r: 150, kind: 'cancello' }, { at: [1530, 1810], r: 150, kind: 'cancello' },
      ],
    },
  },
};
