// Disegno delle forme sulla griglia delle superfici.
import { CELL, GRID } from '../constants.js';

const cellRange = (lo, hi) => [Math.max(0, Math.floor(lo / CELL)), Math.min(GRID - 1, Math.floor(hi / CELL))];

/** Chiama fn(indiceCella, x, y) per ogni cella il cui centro è dentro il poligono. */
export function eachInPolygon(pts, fn) {
  let y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const [r0, r1] = cellRange(y0, y1), xs = [];
  for (let r = r0; r <= r1; r++) {
    const y = (r + 0.5) * CELL;
    xs.length = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil(xs[k] / CELL - 0.5)), c1 = Math.min(GRID - 1, Math.floor(xs[k + 1] / CELL - 0.5));
      for (let c = c0; c <= c1; c++) fn(r * GRID + c, (c + 0.5) * CELL, y);
    }
  }
}

/** Chiama fn(indiceCella, distanza, t, tratto) per le celle entro hw da ogni tratto della polilinea. */
export function eachNearPolyline(pts, hw, fn) {
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], ay = pts[i - 1][1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, l2 = dx * dx + dy * dy || 1;
    const [c0, c1] = cellRange(Math.min(ax, ax + dx) - hw, Math.max(ax, ax + dx) + hw);
    const [r0, r1] = cellRange(Math.min(ay, ay + dy) - hw, Math.max(ay, ay + dy) + hw);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const ox = (c + 0.5) * CELL - ax, oy = (r + 0.5) * CELL - ay;
      const t = Math.max(0, Math.min(1, (ox * dx + oy * dy) / l2)), d2 = (ox - dx * t) ** 2 + (oy - dy * t) ** 2;
      if (d2 <= hw * hw) fn(r * GRID + c, Math.sqrt(d2), t, i - 1);
    }
  }
}

/** Vertici del rettangolo orientato: l lungo ang, w di traverso. */
export function rectPts({ x, y, ang, w, l }) {
  const fx = (Math.cos(ang) * l) / 2, fy = (Math.sin(ang) * l) / 2, rx = (-Math.sin(ang) * w) / 2, ry = (Math.cos(ang) * w) / 2;
  return [[x + fx + rx, y + fy + ry], [x + fx - rx, y + fy - ry], [x - fx - rx, y - fy - ry], [x - fx + rx, y - fy + ry]];
}

/**
 * Campo della strada: per ogni cella entro `reach` dal bordo, distanza con segno dalla linea centrale
 * (positiva a destra), ascissa e indice del campione più vicino. Le celle lontane hanno dist = Infinity.
 */
export function roadField(path, length, reach) {
  const n = path.length, size = GRID * GRID;
  const dist = new Float32Array(size).fill(Infinity), lat = new Float32Array(size), along = new Float32Array(size);
  const hws = new Float32Array(size), ds = length / n;
  for (let i = 0; i < n; i++) {
    const a = path[i], b = path[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const R = Math.max(a.hw, b.hw) + reach, R2 = R * R;
    const [c0, c1] = cellRange(Math.min(a.x, b.x) - R, Math.max(a.x, b.x) + R);
    const [r0, r1] = cellRange(Math.min(a.y, b.y) - R, Math.max(a.y, b.y) + R);
    // Più vicine a questo tratto che ai vicini sono solo le celle di fianco: il margine copre lo spicchio tra due tratti in curva.
    const slack = R * 0.25 * Math.sqrt(l2), steep = Math.abs(dx) < 1e-6;
    for (let r = r0; r <= r1; r++) {
      const oy = (r + 0.5) * CELL - a.y;
      const p = steep ? 0 : (-slack - oy * dy) / dx, q = steep ? 0 : (l2 + slack - oy * dy) / dx;
      const from = steep ? c0 : Math.max(c0, Math.floor((a.x + Math.min(p, q)) / CELL - 1)), to = steep ? c1 : Math.min(c1, Math.ceil((a.x + Math.max(p, q)) / CELL));
      for (let c = from, k = r * GRID + from; c <= to; c++, k++) {
        const ox = (c + 0.5) * CELL - a.x;
        let t = (ox * dx + oy * dy) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ox - dx * t, ey = oy - dy * t, d2 = ex * ex + ey * ey;
        if (d2 > R2 || d2 >= dist[k]) continue;
        dist[k] = d2; // al quadrato fino a fine ciclo: evita milioni di radici
        lat[k] = dx * oy - dy * ox;
        along[k] = a.s + t * ds;
        hws[k] = a.hw + (b.hw - a.hw) * t;
      }
    }
  }
  for (let k = 0; k < size; k++) if (dist[k] !== Infinity) {
    const d = Math.sqrt(dist[k]);
    dist[k] = d; lat[k] = lat[k] < 0 ? -d : d;
    if (along[k] >= length) along[k] -= length;
  }
  return { dist, lat, along, hw: hws };
}
