// Costruttore delle piste: da una definizione dichiarativa (defs/*.js) alla Track del contratto.
//
// Posizioni: [x, y] assolute, oppure {u, ds, d} relative alla strada. `u` è l'indice (anche frazionario) del punto
// di controllo, `ds` uno scarto in unità lungo la strada, `d` la frazione di semilarghezza (-1 sinistra, 1 destra);
// {u, side, off} sta fuori strada, a `off` unità dal bordo.
import { CELL, GRID, SURF } from '../constants.js';
import { clamp, wrapAngle } from '../math.js';
import { buildPath, circlePts, distToPolyline, resample, smoothPolyline } from './spline.js';
import { eachInPolygon, eachNearPolyline, rectPts, roadField } from './raster.js';
import { buildWalls, roadClearance, worldFence } from './walls.js';
import { buildLine } from './racing-line.js';
import { curveSigns, placeBoxes, placeCoins, placeHazard, scatter } from './props.js';

const PAVED = new Set([SURF.ROAD, SURF.ICE, SURF.ANTIGRAV, SURF.SHALLOW]);
const RAMP_L = 44, PAD_W = 58, PAD_L = 46;
const GRID_FIRST = 64, GRID_STEP = 40; // griglia di partenza: prima fila e passo tra i posti
const RUNWAY = 330;                    // rincorsa garantita dopo il rientro in pista prima di un salto

export const hashId = (id) => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const cellIdx = (x, y) => Math.floor(y / CELL) * GRID + Math.floor(x / CELL);

/** Strumenti di posizionamento lungo il percorso, comuni a tutte le fasi. */
function makeContext(def) {
  const { path, length, sOf } = buildPath(def.points, def.hw), n = path.length;
  const at = (s) => {
    s = ((s % length) + length) % length;
    const f = (s / length) * n, i = Math.floor(f) % n, t = f - Math.floor(f), a = path[i], b = path[(i + 1) % n];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ang: wrapAngle(a.ang + wrapAngle(b.ang - a.ang) * t), hw: a.hw + (b.hw - a.hw) * t, s };
  };
  const loc = (p) => {
    if (Array.isArray(p)) return { x: p[0], y: p[1], ang: p[2] ?? 0 };
    if (p.x !== undefined) return p;
    const c = at(sOf(p.u) + (p.ds ?? 0)), l = p.side ? p.side * (c.hw + p.off) : (p.d ?? 0) * c.hw;
    return { x: c.x - Math.sin(c.ang) * l, y: c.y + Math.cos(c.ang) * l, ang: c.ang, s: c.s, hw: c.hw };
  };
  const span = (z) => { const s0 = sOf(z.from) + (z.ds0 ?? 0); let len = sOf(z.to) + (z.ds1 ?? 0) - s0; if (len <= 0) len += length; return { s0: ((s0 % length) + length) % length, len }; };
  const lane = ({ from, to, d, closed }) => {
    const { s0, len } = closed ? { s0: 0, len: length } : span({ from, to }), k = Math.round(len / 40), out = [];
    for (let i = 0; i < (closed ? k : k + 1); i++) { const c = at(s0 + (len * i) / k), l = d * c.hw; out.push([c.x - Math.sin(c.ang) * l, c.y + Math.cos(c.ang) * l]); }
    return out;
  };
  return { path, length, sOf, at, loc, span, lane, keepOut: [] };
}

const inSpan = (s, sp, length) => { const d = s - sp.s0; return (d < 0 ? d + length : d) <= sp.len; };

export function paintTerrain(surf, terrain) {
  for (const t of terrain) {
    const put = (k) => { surf[k] = t.surf; };
    if (t.river) eachNearPolyline(resample(smoothPolyline(t.river, false), 24), t.hw, put);
    else if (t.circle) eachInPolygon(smoothPolyline(circlePts(...t.circle, 36, t.wob ?? 0.07, t.circle[0]), true, 4), put);
    else eachInPolygon(t.sharp ? t.poly : smoothPolyline(t.poly, true), put);
  }
}

/** Salti: rampa a tutta larghezza (o quasi) seguita da un vuoto. Rende rampe e intervalli di vuoto. */
function planJumps(ctx, jumps) {
  return jumps.map((j) => {
    const l = j.l ?? RAMP_L, r = ctx.loc({ u: j.u, ds: j.ds }), s0 = r.s + l / 2 + (j.lip ?? 6);
    const [d0, d1] = j.cover ?? [-1, 1];
    const p = ctx.loc({ u: j.u, ds: j.ds, d: (d0 + d1) / 2 });
    const ramp = { x: p.x, y: p.y, ang: r.ang, w: (d1 - d0) * r.hw + (j.cover ? 0 : 12), l, kind: j.kind ?? 'ramp', power: j.power ?? 200 };
    return { ramp, s0, len: j.gap, d0, d1, surf: j.surf ?? SURF.VOID, bypass: !!j.cover, sRamp: r.s - l / 2 };
  });
}

function rampFrom(ctx, r) {
  const p = ctx.loc(r);
  return { x: p.x, y: p.y, ang: wrapAngle((p.ang ?? 0) + (r.turn ?? 0)), w: r.w ?? 80, l: r.l ?? RAMP_L, kind: r.kind ?? 'ramp', power: r.power ?? 190 };
}

/** Muri a U che chiudono i due monconi di una strada laterale, dal bordo della pista in fuori. */
function streetWalls(path, { pts: [a, b], hw }) {
  return [[a, b], [b, a]].map(([end, other]) => {
    const l = Math.hypot(other[0] - end[0], other[1] - end[1]), fx = (other[0] - end[0]) / l, fy = (other[1] - end[1]) / l;
    const side = (k) => {
      const x = end[0] - fy * hw * k, y = end[1] + fx * hw * k;
      let d = 0;
      while (d < l && roadClearance(path, x + fx * (d + 4), y + fy * (d + 4)) > 12) d += 4;
      return [[x + fx * d, y + fy * d], [x, y]];
    };
    return { pts: [...side(1), ...side(-1).reverse()], tex: 'neon', h: 26, divider: true };
  });
}

/** Per ogni campione, l'ascissa a cui rimettere in pista chi cade lì: mai su un vuoto né senza rincorsa. */
function safeSpots(ctx, jumps, surf) {
  const { path, length } = ctx, n = path.length, ds = length / n;
  const solid = path.map((p) => {
    for (const d of [-0.35, 0, 0.35]) {
      const s = surf[cellIdx(p.x - Math.sin(p.ang) * d * p.hw, p.y + Math.cos(p.ang) * d * p.hw)];
      if (!PAVED.has(s) && s !== SURF.BOOST && s !== SURF.MUD) return false;
    }
    return true;
  });
  const target = path.map((_, i) => i * ds);
  for (const j of jumps) {
    for (let i = 0; i < n; i++) {
      const before = (((j.sRamp - i * ds) % length) + length) % length, total = j.s0 + j.len - j.sRamp;
      if (before > 0 && before < RUNWAY) target[i] = j.sRamp - RUNWAY;
      else if ((length - before) % length <= total + 40) target[i] = j.s0 + j.len + 60;
    }
  }
  return target.map((s) => {
    let i = ((Math.round(s / ds) % n) + n) % n;
    for (let k = 0; k < n && ![-2, 0, 2].every((o) => solid[(i + o + n) % n]); k++) i = (i + 1) % n;
    return i;
  });
}

export function buildTrack(def) {
  const ctx = makeContext(def), { path, length, loc, span } = ctx, n = path.length, size = GRID * GRID;
  const surf = new Uint8Array(size).fill(def.base ?? SURF.OFFROAD), edge = new Uint8Array(size), along = new Uint16Array(size), isRoad = new Uint8Array(size);
  Object.assign(ctx, { surf, isRoad });
  const bands = (def.bands ?? []).map((b) => ({ ...b, ...(b.from === undefined ? { s0: 0, len: length } : span(b)) }));
  const field = roadField(path, length, Math.max(8, ...bands.map((b) => b.w)));

  paintTerrain(surf, def.terrain ?? []);
  for (let k = 0; bands.length && k < size; k++) {
    if (field.dist[k] === Infinity) continue;
    const beyond = field.dist[k] - field.hw[k];
    if (beyond <= 0) continue;
    for (const b of bands)
      if (beyond <= b.w && (b.side === 'both' || (b.side === 'l') === field.lat[k] < 0) && inSpan(field.along[k], b, length)) surf[k] = b.surf;
  }

  const cuts = (def.shortcuts ?? []).map((c) => {
    const ends = c.pts.map(loc), raw = ends.map((p) => [p.x, p.y]);
    const pts = resample(smoothPolyline(raw, false), 32).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    let skip = ends[ends.length - 1].s - ends[0].s;
    if (skip < 0) skip += length;
    return { pts, hw: c.hw, needsBoost: !!c.needsBoost, surf: c.surf, s0: ends[0].s, skip };
  });
  // Strade laterali: si percorrono ma non contano come pista; servono agli incroci e aprono un varco nei muri.
  const streets = (def.streets ?? []).map((q) => ({ pts: q.pts, hw: q.hw }));
  for (const { pts: [a, b], hw } of streets) {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    eachInPolygon(rectPts({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, ang, w: hw * 2, l }), (k) => { surf[k] = SURF.ROAD; });
  }
  Object.assign(ctx, { cuts, openings: [...cuts, ...streets], nearCut: (x, y, pad) => [...cuts, ...streets].some((c) => distToPolyline(c.pts, x, y) < c.hw + pad) });
  for (const c of cuts) { // lungo la scorciatoia l'ascissa scorre da ingresso a uscita, così il progresso non salta
    const m = c.pts.length - 1, best = new Map();
    eachNearPolyline(c.pts, c.hw, (k, d, t, seg) => {
      if (d >= (best.get(k) ?? Infinity)) return;
      best.set(k, d);
      if (c.surf !== undefined) { surf[k] = c.surf; if (c.surf === SURF.ROAD) edge[k] = Math.max(edge[k], Math.max(1, Math.floor(c.hw - d))); }
      along[k] = Math.round(c.s0 + (c.skip * (seg + t)) / m) % Math.floor(length);
    });
  }

  const zones = (def.zones ?? []).map((z) => ({ d0: -1.01, d1: 1.01, ...z, ...span(z) }));
  const jumps = planJumps(ctx, def.jumps ?? []);
  const roadSurf = def.road ?? SURF.ROAD;
  for (let k = 0; k < size; k++) {
    if (!(field.dist[k] <= field.hw[k])) continue;
    isRoad[k] = 1;
    const s = field.along[k], d = field.lat[k] / field.hw[k];
    let v = roadSurf;
    for (const z of zones) if (d >= z.d0 && d <= z.d1 && inSpan(s, z, length)) v = z.surf;
    let gap = false;
    for (const j of jumps) if (d >= j.d0 && d <= j.d1 && inSpan(s, j, length)) { v = j.surf; gap = true; }
    surf[k] = v;
    along[k] = Math.min(65535, Math.floor(s));
    edge[k] = gap ? 0 : clamp(Math.floor(field.hw[k] - field.dist[k]), 1, 255);
  }

  const pads = (def.pads ?? []).map((p) => { const q = loc(p); return { x: q.x, y: q.y, ang: wrapAngle((q.ang ?? 0) + (p.turn ?? 0)), w: p.w ?? PAD_W, l: p.l ?? PAD_L }; });
  const ramps = [...jumps.map((j) => j.ramp), ...(def.ramps ?? []).map((r) => rampFrom(ctx, r))];
  for (const p of pads) eachInPolygon(rectPts(p), (k) => { surf[k] = SURF.BOOST; });
  for (const r of ramps) eachInPolygon(rectPts(r), (k) => { surf[k] = r.kind === 'glide' ? SURF.GLIDE : SURF.RAMP; });

  const wallDefs = [...(def.walls ?? [])];
  if (def.fence) wallDefs.push(worldFence(def.fence.margin ?? 40, def.fence.tex, def.fence.h ?? 40));
  for (const q of streets) wallDefs.push(...streetWalls(path, q));
  const walls = buildWalls(ctx, wallDefs);

  const boxes = placeBoxes(ctx, def.boxes ?? []), coins = placeCoins(ctx, def.coins ?? []);
  const hazards = (def.hazards ?? []).map((h) => placeHazard(ctx, h));
  const finish = { x: path[0].x, y: path[0].y, ang: path[0].ang, hw: path[0].hw };
  const props = (def.scenery ?? []).map((o) => {
    const p = loc(o.at);
    return { kind: o.kind, x: Math.round(p.x), y: Math.round(p.y), scale: o.scale ?? 1, solid: !!o.solid, r: o.solid ? o.r ?? 16 : 0 };
  });
  ctx.keepOut = props.map((o) => ({ x: o.x, y: o.y, gap: 40 + 60 * o.scale }));
  ctx.keepOut.push(...cuts.flatMap((c) => c.pts.map(([x, y]) => ({ x, y, gap: c.hw + 34 }))));
  const scenery = [
    { kind: 'arco', x: finish.x, y: finish.y, scale: Math.round(finish.hw) / 100, solid: false, r: 0 },
    ...props, ...(def.signs === false ? [] : curveSigns(ctx, def.signs)), ...scatter(ctx, def.scatter ?? [], hashId(def.id)),
  ];
  const decals = [
    { kind: 'finish', x: finish.x, y: finish.y, ang: finish.ang, w: finish.hw * 2, l: 32 },
    ...(def.decals ?? []).map((o) => { const p = loc(o); return { kind: o.kind, x: p.x, y: p.y, ang: wrapAngle((p.ang ?? 0) + (o.turn ?? 0)), w: o.w ?? 50, l: o.l ?? 60 }; }),
  ];
  const starts = Array.from({ length: 12 }, (_, i) => {
    const p = loc({ u: 0, ds: -(GRID_FIRST + i * GRID_STEP), d: i % 2 ? 0.42 : -0.42 });
    return { x: p.x, y: p.y, ang: p.ang };
  });

  const inGap = path.map((p) => jumps.some((j) => !j.bypass && inSpan(p.s, { s0: j.s0 - 8, len: j.len + 16 }, length)));
  const track = {
    id: def.id, mirror: false, arena: false, length, surf, edge, along, path, line: [], starts, finish, walls, boxes, coins, pads, ramps, decals, scenery, hazards,
    shortcuts: cuts.map(({ pts, hw, needsBoost, s0, skip }) => ({ pts, hw, needsBoost, s0, s1: (s0 + skip) % length })), nodes: [],
    gaps: jumps.map((j) => ({ s0: j.s0, s1: (j.s0 + j.len) % length, sRamp: j.sRamp, len: j.len, bypass: j.bypass, power: j.ramp.power, kind: j.ramp.kind })),
  };
  const via = (def.via ?? []).map((v) => ({ i: Math.round((loc(v).s / length) * n) % n, d: v.d ?? 0, reach: v.reach ?? 5 }));
  track.line = buildLine(track, { margin: def.lineMargin, via, inGap });
  track.safe = safeSpots(ctx, jumps, surf);
  return track;
}

/**
 * Il punto di rientro più vicino all'ascissa s. Se davanti c'è un salto il muso guarda la rampa, non la tangente della strada:
 * chi riparte tenendo solo l'acceleratore deve passare, non ricadere nello stesso vuoto.
 */
export function respawnFrom(track, s) {
  const { path, length } = track, n = path.length, i = ((Math.round((s / length) * n) % n) + n) % n, p = path[track.safe[Number.isNaN(i) ? 0 : i]];
  const jump = track.gaps.find((g) => !g.bypass && (((g.sRamp - p.s) % length) + length) % length < RUNWAY + 40);
  if (!jump) return { x: p.x, y: p.y, ang: p.ang };
  const q = path[Math.round((jump.sRamp / length) * n) % n];
  return { x: p.x, y: p.y, ang: Math.atan2(q.y - p.y, q.x - p.x) };
}
