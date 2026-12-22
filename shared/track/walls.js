// Pareti: polilinee parallele alla strada o libere, tagliate dove invaderebbero strada e scorciatoie.
import { SURF, WORLD } from '../constants.js';
import { distToPolyline, simplify, smoothPolyline, resample } from './spline.js';
import { eachNearPolyline } from './raster.js';

export const WALL_HALF = 6;   // mezza grossezza rasterizzata: 12 unità, più di un tick di corsa a 200cc
const MAX_SEG = 96;           // tratti corti: la texture resta regolare e il disegno taglia meglio

/** Distanza di (x,y) dal bordo strada più vicino (negativa = dentro la strada). */
export function roadClearance(path, x, y) {
  let best = Infinity;
  for (let i = 0; i < path.length; i++) {
    const p = path[i], dx = p.x - x, dy = p.y - y, lim = best + p.hw;
    if (lim > 0 && dx * dx + dy * dy < lim * lim) best = Math.sqrt(dx * dx + dy * dy) - p.hw;
  }
  return best;
}

const nearShortcut = (cuts, x, y, pad) => cuts.some((c) => distToPolyline(c.pts, x, y) < c.hw + pad);

/** Spezza una fila di punti nei tratti validi; un vuoto breve all'interno di una curva stretta si ricuce. */
function splitRuns(pts, ok, canBridge) {
  const runs = [];
  let cur = [];
  for (const p of pts) {
    if (ok(p)) {
      if (!cur.length && runs.length) {
        const prev = runs[runs.length - 1], q = prev[prev.length - 1];
        if (canBridge(q, p)) cur = runs.pop();
      }
      cur.push(p);
    } else if (cur.length) { runs.push(cur); cur = []; }
  }
  if (cur.length) runs.push(cur);
  return runs.filter((r) => r.length > 3); // niente mozziconi tra due varchi
}

function sideWall(ctx, w, side) {
  const { path, length, sOf, openings: cuts } = ctx, n = path.length, ds = length / n, off = w.off ?? 14;
  const whole = w.from === undefined;
  const s0 = whole ? 0 : sOf(w.from) + (w.ds0 ?? 0);
  let s1 = whole ? length : sOf(w.to) + (w.ds1 ?? 0);
  if (s1 <= s0) s1 += length;
  const i0 = Math.round(s0 / ds), i1 = Math.round(s1 / ds), pts = [];
  for (let i = i0; i <= i1; i++) {
    const p = path[((i % n) + n) % n], l = side * (p.hw + off);
    pts.push([p.x - Math.sin(p.ang) * l, p.y + Math.cos(p.ang) * l]);
  }
  const ok = ([x, y]) => roadClearance(path, x, y) > off - 2.5 && !nearShortcut(cuts, x, y, 10)
    && x > 20 && y > 20 && x < WORLD - 20 && y < WORLD - 20;
  const bridge = (a, b) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d > 200) return false;
    for (let k = 0; k <= 6; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / 6, y = a[1] + ((b[1] - a[1]) * k) / 6;
      if (roadClearance(path, x, y) < off * 0.5 || nearShortcut(cuts, x, y, 10)) return false;
    }
    return true;
  };
  const runs = splitRuns(pts, ok, bridge);
  // Giro completo: l'ultimo tratto e il primo sono lo stesso muro.
  if (whole && runs.length > 1 && ok(pts[0])) runs[0] = [...runs.pop(), ...runs[0].slice(1)];
  return runs;
}

function freeWall(ctx, w) {
  let pts = w.pts;
  if (w.smooth) pts = smoothPolyline(pts, w.closed);
  if (w.closed) pts = [...pts, pts[0]];
  if (w.divider) return [pts];
  const ok = ([x, y]) => (!ctx.path.length || roadClearance(ctx.path, x, y) > 8) && !nearShortcut(ctx.openings, x, y, 10);
  return splitRuns(resample(pts, 16), ok, () => false);
}

/** Costruisce le pareti della definizione e le disegna in surf. */
export function buildWalls(ctx, defs) {
  const out = [];
  for (const w of defs) {
    const runs = w.pts ? freeWall(ctx, w)
      : w.side === 'both' ? [...sideWall(ctx, w, -1), ...sideWall(ctx, w, 1)]
      : sideWall(ctx, w, w.side === 'l' ? -1 : 1);
    for (const run of runs) {
      const pts = simplify(run, 1.2, MAX_SEG);
      out.push({ pts, h: w.h ?? 26, tex: w.tex ?? 'barrier' });
      eachNearPolyline(pts, WALL_HALF, (k) => { if (w.divider || !ctx.isRoad[k]) ctx.surf[k] = SURF.WALL; });
    }
  }
  return out;
}

/** Recinto ai margini del mondo per i temi con terreno: oltre c'è solo il vuoto. */
export function worldFence(margin, tex, h) {
  const a = margin, b = WORLD - margin, c = 260;
  return { pts: [[a + c, a], [b - c, a], [b, a + c], [b, b - c], [b - c, b], [a + c, b], [a, b - c], [a, a + c]], closed: true, tex, h };
}
