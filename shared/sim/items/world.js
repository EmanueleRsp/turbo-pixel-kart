// Domande alla pista: superfici, muri, percorso. Nessuno stato di gara.
import { CELL, GRID, SURF } from '../../constants.js';
import { lerp, lerpAngle } from '../../math.js';

const WALL_REACH = 26;
const solidCache = new WeakMap();

export function surfOf(track, x, y) {
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  if (!(cx >= 0 && cy >= 0 && cx < GRID && cy < GRID)) return SURF.VOID;
  return track.surf[cy * GRID + cx];
}
export const isHole = (s) => s === SURF.VOID || s === SURF.WATER;
export const wallAt = (track, x, y) => surfOf(track, x, y) === SURF.WALL;
export const hasPath = (track) => !track.arena && !!track.path && track.path.length > 3;

/** Oggetti dello scenario contro cui si sbatte (elenco costruito una volta per pista). */
export function solids(track) {
  let list = solidCache.get(track);
  if (!list) solidCache.set(track, list = (track.scenery || []).filter((o) => o.solid && o.r > 0));
  return list;
}

/** Normale del muro vicino a (hx,hy), rivolta verso (fx,fy): prima dalla polilinea, che è esatta, poi dalla griglia. */
export function wallNormal(track, hx, hy, fx, fy) {
  let best = WALL_REACH ** 2, nx = 0, ny = 0;
  for (const w of track.walls || []) {
    for (let i = 1; i < w.pts.length; i++) {
      const [ax, ay] = w.pts[i - 1], [bx, by] = w.pts[i];
      const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
      if (!l2) continue;
      const t = Math.max(0, Math.min(1, ((hx - ax) * ex + (hy - ay) * ey) / l2));
      const px = ax + ex * t, py = ay + ey * t, d = (hx - px) ** 2 + (hy - py) ** 2;
      if (d >= best) continue;
      const l = Math.sqrt(l2), side = (fx - px) * -ey + (fy - py) * ex >= 0 ? 1 : -1;
      best = d; nx = (-ey / l) * side; ny = (ex / l) * side;
    }
  }
  if (nx || ny) return { x: nx, y: ny };
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
    if (wallAt(track, hx + i * CELL, hy + j * CELL)) { nx -= i; ny -= j; }
  }
  const l = Math.hypot(nx, ny);
  if (l > 0.01) return { x: nx / l, y: ny / l };
  const d = Math.hypot(fx - hx, fy - hy) || 1;
  return { x: (fx - hx) / d, y: (fy - hy) / d };
}

/** Vero se tra due punti non ci sono muri né vuoti. */
export function clearLine(track, x0, y0, x1, y1) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 7));
  for (let i = 1; i < n; i++) {
    const s = surfOf(track, lerp(x0, x1, i / n), lerp(y0, y1, i / n));
    if (s === SURF.WALL || isHole(s)) return false;
  }
  return true;
}

const wrapIdx = (i, n) => ((i % n) + n) % n;

/** Campione del percorso più vicino; con `from` cerca solo lì attorno, così non salta su un tratto parallelo. */
export function nearestSeg(track, x, y, from = -1) {
  const p = track.path, n = p.length;
  let best = Infinity, at = 0;
  const local = from >= 0 && from < n;
  for (let j = local ? -6 : 0, end = local ? 14 : n - 1; j <= end; j++) {
    const i = local ? wrapIdx(from + j, n) : j;
    const d = (p[i].x - x) ** 2 + (p[i].y - y) ** 2;
    if (d < best) { best = d; at = i; }
  }
  return at;
}

/** Punto del percorso all'indice frazionario `p`. */
export function pathAt(track, p) {
  const n = track.path.length, i = wrapIdx(Math.floor(p), n), f = p - Math.floor(p);
  const a = track.path[i], b = track.path[(i + 1) % n];
  return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), ang: lerpAngle(a.ang, b.ang, f), hw: lerp(a.hw, b.hw, f) };
}
/** Avanza l'indice frazionario di `dist` unità lungo il percorso. */
export function advance(track, p, dist) {
  const path = track.path, n = path.length;
  for (let guard = 0; dist > 0 && guard < 64; guard++) {
    const i = wrapIdx(Math.floor(p), n), a = path[i], b = path[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, left = (Math.floor(p) + 1 - p) * len;
    if (dist < left) { p += dist / len; break; }
    dist -= left; p = Math.floor(p) + 1;
  }
  return p >= n ? p - n : p;
}
/** Unità di percorso da `a` in avanti fino a `b` (indici), in [0, lunghezza). */
export function pathGap(track, a, b) {
  const n = track.path.length;
  let d = (b - a) % n;
  if (d < 0) d += n;
  return d * (track.length ? track.length / n : 16);
}
/** Come pathGap ma con segno: negativo se `b` è dietro. */
export function signedGap(track, a, b) {
  const g = pathGap(track, a, b), len = track.length || track.path.length * 16;
  return g > len / 2 ? g - len : g;
}
