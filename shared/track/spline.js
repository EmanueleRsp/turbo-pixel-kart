// Curve: Catmull-Rom centripete, ricampionamento a passo uniforme, polilinee.
import { TAU, lerp, wrapAngle } from '../math.js';

const STEP = 16;          // passo della linea centrale in unità
const SMOOTH_PASSES = 10; // ammorbidisce i picchi di curvatura che Catmull-Rom lascia sui punti di controllo

/** Punto della Catmull-Rom centripeta tra b e c (t in 0..1). */
function catmull(a, b, c, d, t) {
  const kn = (p, q) => Math.max(1e-4, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])));
  const t1 = kn(a, b), t2 = t1 + kn(b, c), t3 = t2 + kn(c, d), u = t1 + (t2 - t1) * t;
  const out = [0, 0];
  for (let k = 0; k < 2; k++) {
    const a1 = ((t1 - u) * a[k] + u * b[k]) / t1;
    const a2 = ((t2 - u) * b[k] + (u - t1) * c[k]) / (t2 - t1);
    const a3 = ((t3 - u) * c[k] + (u - t2) * d[k]) / (t3 - t2);
    const b1 = ((t2 - u) * a1 + u * a2) / t2;
    const b2 = ((t3 - u) * a2 + (u - t1) * a3) / (t3 - t1);
    out[k] = ((t2 - u) * b1 + (u - t1) * b2) / (t2 - t1);
  }
  return out;
}

/** Curva fitta passante per i punti; `closed` la chiude su se stessa. */
export function smoothPolyline(pts, closed, perSeg = 12) {
  const n = pts.length, out = [];
  if (n < 3) return pts.map((p) => [p[0], p[1]]);
  const get = (i) => {
    if (closed) return pts[(i + n) % n];
    if (i < 0) return [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]];
    if (i >= n) return [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]];
    return pts[i];
  };
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++)
    for (let k = 0; k < perSeg; k++) out.push(catmull(get(i - 1), get(i), get(i + 1), get(i + 2), k / perSeg));
  if (!closed) out.push([pts[n - 1][0], pts[n - 1][1]]);
  return out;
}

/** Ricampiona una polilinea aperta a passo ~step, estremi compresi. */
export function resample(pts, step) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum[cum.length - 1], n = Math.max(1, Math.round(len / step)), out = [];
  for (let i = 0, j = 0; i <= n; i++) {
    const s = (len * i) / n;
    while (j < pts.length - 2 && cum[j + 1] < s) j++;
    const t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    out.push([lerp(pts[j][0], pts[j + 1][0], t), lerp(pts[j][1], pts[j + 1][1], t)]);
  }
  return out;
}

export function polyLength(pts) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return l;
}

/** Ricampiona un anello di {x,y,hw,u} a passo uniforme vicino a STEP. */
function resampleRing(ring, uMax) {
  const n = ring.length, cum = [0];
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const len = cum[n], m = Math.round(len / STEP), out = [];
  for (let i = 0, j = 0; i < m; i++) {
    const s = (len * i) / m;
    while (cum[j + 1] < s) j++;
    const a = ring[j], b = ring[(j + 1) % n], t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    const ub = j + 1 === n ? uMax : b.u;
    out.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), hw: lerp(a.hw, b.hw, t), u: lerp(a.u, ub, t), s });
  }
  return { ring: out, len };
}

/**
 * Linea centrale chiusa dai punti di controllo [x, y, hw?].
 * Rende `path` a passo uniforme e `sOf(u)`: ascissa del parametro u (3.5 = a metà tra il punto 3 e il 4).
 */
export function buildPath(points, hwDefault) {
  const n = points.length, per = 20, dense = smoothPolyline(points, true, per);
  const hwAt = (i) => points[(i + n) % n][2] ?? hwDefault;
  let ring = dense.map((p, i) => {
    const k = Math.floor(i / per), t = (i % per) / per, e = t * t * (3 - 2 * t);
    return { x: p[0], y: p[1], hw: lerp(hwAt(k), hwAt(k + 1), e), u: i / per };
  });
  ({ ring } = resampleRing(ring, n));
  for (let pass = 0; pass < SMOOTH_PASSES; pass++) {
    const src = ring, m = src.length;
    ring = src.map((p, i) => {
      const a = src[(i + m - 1) % m], b = src[(i + 1) % m];
      return { ...p, x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 };
    });
  }
  const res = resampleRing(ring, n), path = res.ring, m = path.length, len = res.len;
  for (let i = 0; i < m; i++) {
    const a = path[(i + m - 1) % m], b = path[(i + 1) % m];
    path[i].ang = wrapAngle(Math.atan2(b.y - a.y, b.x - a.x));
  }
  const us = path.map((p) => p.u);
  const sOf = (u) => {
    u = ((u % n) + n) % n;
    let lo = 0, hi = m - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (us[mid] <= u) lo = mid; else hi = mid - 1; }
    const u1 = lo + 1 < m ? us[lo + 1] : n;
    return ((lo + (u - us[lo]) / Math.max(1e-6, u1 - us[lo])) / m) * len;
  };
  return { path: path.map(({ x, y, ang, hw, s }) => ({ x, y, ang, hw, s })), length: len, sOf };
}

/** Curvatura con segno (1/raggio) in ogni punto di un anello di {x,y}. */
export function curvature(ring, reach = 3) {
  const n = ring.length;
  return ring.map((p, i) => {
    const a = ring[(i + n - reach) % n], b = ring[(i + reach) % n];
    const ux = p.x - a.x, uy = p.y - a.y, vx = b.x - p.x, vy = b.y - p.y;
    const den = Math.hypot(ux, uy) * Math.hypot(vx, vy) * Math.hypot(b.x - a.x, b.y - a.y);
    return den > 1e-6 ? (2 * (ux * vy - uy * vx)) / den : 0;
  });
}

/**
 * Tracciato a spigoli arrotondati: primo elemento il traguardo [x,y], poi angoli [x,y,raggio,hw?].
 * Il punto 0 è il traguardo; l'angolo k occupa i punti 1+3k (ingresso), 2+3k (vertice), 3+3k (uscita).
 */
export function corners(start, list) {
  const out = [start], n = list.length;
  for (let i = 0; i < n; i++) {
    const [x, y, r, hw] = list[i], p = list[(i + n - 1) % n], q = list[(i + 1) % n];
    let ax = p[0] - x, ay = p[1] - y, bx = q[0] - x, by = q[1] - y;
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    ax /= la; ay /= la; bx /= lb; by /= lb;
    const half = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by))) / 2, t = r / Math.tan(half);
    let mx = ax + bx, my = ay + by;
    const lm = Math.hypot(mx, my) || 1, k = (r / Math.sin(half) - r) / lm;
    out.push([x + ax * t, y + ay * t, hw], [x + mx * k, y + my * k, hw], [x + bx * t, y + by * t, hw]);
  }
  return out;
}

/** Semplifica una polilinea (Douglas-Peucker) e poi spezza i tratti più lunghi di maxSeg. */
export function simplify(pts, tol, maxSeg) {
  const keep = new Uint8Array(pts.length), stack = [[0, pts.length - 1]];
  keep[0] = keep[pts.length - 1] = 1;
  while (stack.length) {
    const [i, j] = stack.pop(), a = pts[i], b = pts[j];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    let best = tol, at = -1;
    for (let k = i + 1; k < j; k++) {
      const d = l < 1e-6 ? Math.hypot(pts[k][0] - a[0], pts[k][1] - a[1]) : Math.abs(dx * (pts[k][1] - a[1]) - dy * (pts[k][0] - a[0])) / l;
      if (d > best) { best = d; at = k; }
    }
    if (at > 0) { keep[at] = 1; stack.push([i, at], [at, j]); }
  }
  const slim = pts.filter((_, i) => keep[i]), out = [slim[0]];
  for (let i = 1; i < slim.length; i++) {
    const a = slim[i - 1], b = slim[i], k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxSeg);
    for (let j = 1; j <= k; j++) out.push([lerp(a[0], b[0], j / k), lerp(a[1], b[1], j / k)]);
  }
  return out.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
}

/** Distanza di (x,y) da una polilinea aperta. */
export function distToPolyline(pts, x, y) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], ay = pts[i - 1][1], dx = pts[i][0] - ax, dy = pts[i][1] - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2);
  }
  return Math.sqrt(best);
}

export const circlePts = (x, y, r, n = 24, wob = 0, seed = 0) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * TAU, k = r * (1 + wob * Math.sin(a * 3 + seed) + wob * 0.6 * Math.sin(a * 5 + seed * 2.3));
  return [x + Math.cos(a) * k, y + Math.sin(a) * k];
});
