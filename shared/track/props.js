// Scenario, scatole, monete e ostacoli: dalle posizioni dichiarative ai dati della pista.
import { CELL, GRID, SURF, TICK, WORLD } from '../constants.js';
import { TAU, Rng, lerp, wrapAngle } from '../math.js';
import { curvature, polyLength, resample, smoothPolyline } from './spline.js';
import { HAZARD_KINDS } from './hazards.js';
import { roadClearance } from './walls.js';

const surfOf = (surf, x, y) => surf[Math.floor(y / CELL) * GRID + Math.floor(x / CELL)];

/**
 * Oggetti sparsi: {kinds, n, min, max, scale:[a,b], solid, r, on:[SURF]} con min/max distanza dal bordo strada.
 * Il generatore è seminato sull'id della pista: stessa pista, stesso scenario su ogni macchina.
 */
export function scatter(ctx, groups, seed) {
  const rng = new Rng(seed), out = [], taken = [...ctx.keepOut];
  for (const g of groups) {
    const on = g.on ?? [SURF.OFFROAD], gap = g.gap ?? 70;
    for (let placed = 0, tries = 0; placed < g.n && tries < g.n * 40; tries++) {
      const x = rng.range(70, WORLD - 70), y = rng.range(70, WORLD - 70), kind = rng.pick(g.kinds), scale = rng.range(...(g.scale ?? [0.9, 1.25]));
      if (!on.includes(surfOf(ctx.surf, x, y))) continue;
      if (taken.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < Math.max(gap, t.gap ?? 0) ** 2)) continue;
      const c = ctx.path.length ? roadClearance(ctx.path, x, y) : ctx.clearance(x, y);
      const r = g.solid ? Math.round((g.r ?? 14) * scale) : 0;
      if (c < (r ? Math.max(g.min, r + 40) : g.min) || c > g.max || ctx.nearCut(x, y, r + 20)) continue; // il corpo solido non deve sporgere sulla strada
      const o = { kind, x: Math.round(x), y: Math.round(y), scale: Math.round(scale * 100) / 100, solid: !!g.solid, r };
      out.push(o); taken.push(o); placed++;
    }
  }
  return out;
}

/** Cartelli di direzione e pile di gomme all'esterno delle curve strette (dove c'è terreno). */
export function curveSigns(ctx, { off = 34, minCurve = 1 / 330 } = {}) {
  const { path, surf } = ctx, k = curvature(path, 6), out = [], n = path.length;
  for (let i = 0; i < n; i++) {
    if (Math.abs(k[i]) < minCurve || i % 7) continue;
    const p = path[i], l = -Math.sign(k[i]) * (p.hw + off), x = p.x - Math.sin(p.ang) * l, y = p.y + Math.cos(p.ang) * l;
    if (surfOf(surf, x, y) !== SURF.OFFROAD || roadClearance(path, x, y) < off - 6 || ctx.nearCut(x, y, 30)) continue;
    out.push({ kind: i % 14 ? 'gomme' : 'freccia', x: Math.round(x), y: Math.round(y), scale: 1, solid: i % 14 !== 0, r: i % 14 ? 20 : 0, dir: Math.sign(k[i]) });
  }
  return out;
}

export function placeBoxes(ctx, defs) {
  return defs.flatMap((b) => b.at ? b.at.map((p) => ctx.loc(p)) : Array.from({ length: b.n ?? 5 }, (_, i) => {
    const n = b.n ?? 5, spread = b.spread ?? 0.74, c = b.d ?? 0;
    return ctx.loc({ u: b.u, ds: b.ds, d: n > 1 ? c + lerp(-spread, spread, i / (n - 1)) : c });
  })).map(({ x, y }) => ({ x, y }));
}

/** Monete in fila: {u, ds, n, step, d, d1, wave} oppure posizioni esplicite {at:[...]}. */
export function placeCoins(ctx, defs) {
  return defs.flatMap((c) => c.at ? c.at.map((p) => ctx.loc(p)) : Array.from({ length: c.n }, (_, i) => {
    const t = c.n > 1 ? i / (c.n - 1) : 0, d = lerp(c.d ?? 0, c.d1 ?? c.d ?? 0, t) + (c.wave ? Math.sin(t * TAU) * c.wave : 0);
    return ctx.loc({ u: c.u, ds: (c.ds ?? 0) + i * (c.step ?? 46), d });
  })).map(({ x, y }) => ({ x, y }));
}

/** Completa un ostacolo con i valori del suo tipo e risolve le posizioni relative alla strada. */
export function placeHazard(ctx, def) {
  const k = HAZARD_KINDS[def.kind], h = { kind: def.kind, r: def.r ?? k.r, hit: def.hit ?? k.hit, move: k.move, phase: def.phase ?? 0 };
  if (k.move === 'route') {
    let pts = def.lane ? ctx.lane(def.lane) : smoothPolyline(def.pts.map((p) => { const q = ctx.loc(p); return [q.x, q.y]; }), false);
    h.closed = !!def.lane?.closed;
    const len = polyLength(pts) + (h.closed ? Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) : 0);
    pts = h.closed ? resample([...pts, pts[0]], 40).slice(0, -1) : resample(pts, 40);
    h.pts = pts.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    h.travel = Math.round((len / (def.speed ?? k.speed)) * TICK);
    h.period = h.travel + (h.closed ? 0 : def.wait ?? 60);
    [h.x, h.y] = h.pts[0];
    return h;
  }
  const a = ctx.loc(def.a ?? def);
  h.x = a.x; h.y = a.y; h.ang = def.ang ?? a.ang ?? 0; h.period = def.period ?? k.period;
  if (k.move === 'patrol') {
    const b = ctx.loc(def.b);
    h.x2 = b.x; h.y2 = b.y; h.rest = def.rest ?? k.rest;
    if (k.fly) h.fly = def.fly ?? k.fly;
    if (k.sideways) h.sideways = true;
    delete h.ang;
  }
  if (k.move === 'press') h.rise = k.rise;
  if (k.move === 'jet') { h.on = def.on ?? k.on; h.warn = k.warn; }
  return h;
}

const mx = (x) => WORLD - x, ma = (a) => wrapAngle(Math.PI - a);
const flip = (o) => { const r = { ...o, x: mx(o.x) }; if (o.ang !== undefined) r.ang = ma(o.ang); return r; };
const flipGrid = (g) => { const r = new g.constructor(g.length); for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) r[y * GRID + x] = g[y * GRID + GRID - 1 - x]; return r; };
const flipPts = (pts) => pts.map(([x, y]) => [mx(x), y]);

/** Pista specchiata (destra e sinistra scambiate) a partire da quella normale. */
export function mirrorTrack(t) {
  return {
    ...t, mirror: true, surf: flipGrid(t.surf), edge: flipGrid(t.edge), along: flipGrid(t.along),
    path: t.path.map(flip), line: t.line.map(flip), starts: t.starts.map(flip), finish: flip(t.finish),
    walls: t.walls.map((w) => ({ ...w, pts: flipPts(w.pts) })), boxes: t.boxes.map(flip), coins: t.coins.map(flip),
    pads: t.pads.map(flip), ramps: t.ramps.map(flip), decals: t.decals.map(flip),
    scenery: t.scenery.map((o) => (o.dir ? { ...flip(o), dir: -o.dir } : flip(o))),
    hazards: t.hazards.map((h) => ({ ...flip(h), ...(h.x2 !== undefined && { x2: mx(h.x2) }), ...(h.pts && { pts: flipPts(h.pts) }), ...(h.sideways && { flip: true }) })),
    shortcuts: t.shortcuts.map((c) => ({ ...c, pts: flipPts(c.pts) })), nodes: t.nodes.map(flip), safe: t.safe,
  };
}
