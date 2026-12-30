// Pareti: polilinee parallele alla strada o libere, tagliate dove invaderebbero strada e scorciatoie.
import { SURF, WORLD } from '../constants.js';
import { distToPolyline, simplify, smoothPolyline, resample } from './spline.js';
import { eachNearPolyline } from './raster.js';
import { tubeWalls } from './tube.js';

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

function freeWall(ctx, w) {
  let pts = w.pts;
  if (w.smooth) pts = smoothPolyline(pts, w.closed);
  if (w.closed) pts = [...pts, pts[0]];
  if (w.divider) return [pts];
  const ok = ([x, y]) => (!ctx.path.length || roadClearance(ctx.path, x, y) > 8) && !nearShortcut(ctx.openings, x, y, 10);
  return splitRuns(resample(pts, 16), ok, () => false);
}

/** Costruisce le pareti della definizione e le disegna in surf. Quelle lungo la strada (`side`) sono il contorno del corridoio: tube.js. */
export function buildWalls(ctx, defs, field = null, def = null) {
  const out = [], sides = defs.filter((w) => !w.pts);
  const put = (runs, w) => { for (const run of runs) {
    const pts = simplify(run, 1.2, MAX_SEG);
    out.push({ pts, h: w.h ?? 26, tex: w.tex ?? 'barrier' });
    eachNearPolyline(pts, WALL_HALF, (k) => { if (w.divider || !ctx.isRoad[k]) ctx.surf[k] = SURF.WALL; });
  } };
  for (const w of defs) if (w.pts) put(freeWall(ctx, w), w);
  if (field) for (const w of tubeWalls(ctx, field, sides, def)) put([w.pts], w);
  return out;
}

/** Recinto ai margini del mondo per i temi con terreno: oltre c'è solo il vuoto. */
export function worldFence(margin, tex, h) {
  const a = margin, b = WORLD - margin, c = 260;
  return { pts: [[a + c, a], [b - c, a], [b, a + c], [b, b - c], [b - c, b], [a + c, b], [a, b - c], [a, a + c]], closed: true, tex, h };
}
