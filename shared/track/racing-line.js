// Traiettoria ideale: curvatura minima dentro la fascia percorribile, più velocità consigliate.
import { CELL, GRID, KART_R, SURF } from '../constants.js';
import { clamp } from '../math.js';
import { curvature } from './spline.js';

const GOOD = new Set([SURF.ROAD, SURF.BOOST, SURF.RAMP, SURF.GLIDE, SURF.ICE, SURF.ANTIGRAV]);
const PASSABLE = new Set([...GOOD, SURF.SHALLOW, SURF.MUD]);
const BRAKE = 0.003;   // calo di (velocità²) consigliabile per unità di strada
// Velocità a cui il kart medio chiude una curva di raggio R sterzando senza derapare, col 10% di margine
// (lo sterzo gira di 2,35 − 0,8·v rad/s, v = frazione della velocità massima di 300 unità/s).
const cornerSpeed = (R) => (2.35 * R) / (330 + 0.8 * R);

const cellAt = (surf, x, y) => surf[Math.floor(y / CELL) * GRID + Math.floor(x / CELL)];

/** Fascia laterale [lo, hi] percorribile attorno al centro per ogni campione. */
function corridors(track, margin, inGap) {
  const { path, surf, scenery } = track, solids = scenery.filter((o) => o.solid);
  return path.map((p, i) => {
    const rx = -Math.sin(p.ang), ry = Math.cos(p.ang), lim = p.hw - margin;
    if (inGap[i]) return [-lim, lim];
    const allowed = GOOD.has(cellAt(surf, p.x, p.y)) ? GOOD : PASSABLE;
    const near = solids.filter((o) => (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < (p.hw + o.r + 40) ** 2);
    const free = (d) => {
      const x = p.x + rx * d, y = p.y + ry * d;
      return allowed.has(cellAt(surf, x, y)) && near.every((o) => (o.x - x) ** 2 + (o.y - y) ** 2 > (o.r + KART_R) ** 2);
    };
    const scan = (dir) => { let d = 0; while (d < p.hw && free(dir * (d + 4))) d += 4; return Math.min(lim, Math.max(0, d >= p.hw - 4 ? lim : d - 18)); };
    return [-scan(-1), scan(1)];
  });
}

export function buildLine(track, { margin = 34, via = [], inGap }) {
  const { path } = track, n = path.length, band = corridors(track, margin, inGap);
  for (const v of via) { // passaggi obbligati: frecce turbo e rampe che conviene prendere
    for (let k = -v.reach; k <= v.reach; k++) {
      const i = (v.i + k + n) % n, hw = path[i].hw, c = clamp(v.d * hw, band[i][0], band[i][1]);
      const play = 6 + (Math.abs(k) / v.reach) * 14;
      band[i] = [Math.max(band[i][0], c - play), Math.min(band[i][1], c + play)];
    }
  }
  const nx = path.map((p) => -Math.sin(p.ang)), ny = path.map((p) => Math.cos(p.ang)), d = new Float64Array(n);
  for (let i = 0; i < n; i++) d[i] = clamp(0, band[i][0], band[i][1]);
  // Rilassamento a passi via via più fini: i passi larghi spostano la linea in fretta, quelli fini la lisciano.
  for (const [step, rounds] of [[12, 60], [8, 60], [4, 80], [2, 60], [1, 60]]) {
    for (let r = 0; r < rounds; r++) for (let i = 0; i < n; i++) {
      const g = (k) => { const j = (i + k * step + n * 2) % n; return [path[j].x + nx[j] * d[j], path[j].y + ny[j] * d[j]]; };
      const a2 = g(-2), a = g(-1), b = g(1), b2 = g(2);
      const tx = (4 * (a[0] + b[0]) - a2[0] - b2[0]) / 6 - path[i].x, ty = (4 * (a[1] + b[1]) - a2[1] - b2[1]) / 6 - path[i].y;
      d[i] = clamp(tx * nx[i] + ty * ny[i], band[i][0], band[i][1]);
    }
  }
  const pts = path.map((p, i) => ({ x: p.x + nx[i] * d[i], y: p.y + ny[i] * d[i] }));
  const speed = curvature(pts, 4).map((k) => clamp(cornerSpeed(1 / Math.max(1e-5, Math.abs(k))), 0.5, 1));
  for (let r = 0; r < 2 * n; r++) { // due giri all'indietro: si comincia a rallentare prima della curva
    const i = (2 * n - 1 - r) % n, j = (i + 1) % n, ds = Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
    speed[i] = Math.min(speed[i], Math.sqrt(speed[j] ** 2 + 2 * BRAKE * ds));
  }
  return pts.map((p, i) => ({ x: p.x, y: p.y, speed: Math.round(speed[i] * 1000) / 1000 }));
}
