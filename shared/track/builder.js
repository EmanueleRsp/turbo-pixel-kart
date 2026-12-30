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
import { barrierWalls, contradicts, placeDetour } from './detour.js';
import { curveSigns, offTheWall, placeBoxes, placeCoins, placeTrials, keepScatter, placeHazard, scatter } from './props.js';

const PAVED = new Set([SURF.ROAD, SURF.ICE, SURF.ANTIGRAV, SURF.SHALLOW]);
const RAMP_L = 44, PAD_W = 58, PAD_L = 46;
const GRID_FIRST = 64, GRID_STEP = 40; // griglia di partenza: prima fila e passo tra i posti
const REACH = 240;                     // oltre il bordo si cercano la riva più vicina e gli altri tratti di strada
const RUNWAY = 330;                    // rincorsa garantita dopo il rientro in pista prima di un salto

/** Binario lungo una polilinea: un rettangolo per tratto, con la distanza dall'inizio (`s0`) per non spezzare le traversine. */
function rails({ pts, w = 46 }) {
  const line = resample(smoothPolyline(pts, false, 8), 40);
  let s0 = 0;
  return line.slice(1).map((b, i) => {
    const a = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), seg = { kind: 'rails', x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), w, l: l + 2, s0 };
    s0 += l;
    return seg;
  });
}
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
    if (t.strips) for (const { pts, hw } of t.strips) eachNearPolyline(pts.length > 1 ? pts : [pts[0], pts[0]], hw, put);
    else if (t.river) eachNearPolyline(resample(smoothPolyline(t.river, false), 24), t.hw, put);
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

/** `first`: la pista dello stato 1, quando se ne costruisce un altro: lo scenario sparso resta dov'era, salvo dove ora dà noia. */
export function buildTrack(def, first = null) {
  const ctx = makeContext(def), { path, length, loc, span } = ctx, n = path.length, size = GRID * GRID;
  const surf = new Uint8Array(size).fill(def.base ?? SURF.OFFROAD), edge = new Uint8Array(size), along = new Uint16Array(size), isRoad = new Uint8Array(size);
  Object.assign(ctx, { surf, isRoad });
  const bands = (def.bands ?? []).map((b) => ({ ...b, ...(b.from === undefined ? { s0: 0, len: length } : span(b)) }));
  const field = roadField(path, length, Math.max(REACH, ...bands.map((b) => b.w)));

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
    return { id: c.id ?? null, pts, hw: c.hw, needsBoost: !!c.needsBoost, surf: c.surf, s0: ends[0].s, skip };
  });
  // Strade laterali: si percorrono ma non contano come pista; servono agli incroci e aprono un varco nei muri.
  const streets = (def.streets ?? []).map((q) => ({ pts: q.pts, hw: q.hw }));
  for (const { pts: [a, b], hw } of streets) {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    eachInPolygon(rectPts({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, ang, w: hw * 2, l }), (k) => { surf[k] = SURF.ROAD; });
  }
  Object.assign(ctx, { cuts, streets, openings: [...cuts, ...streets], nearCut: (x, y, pad) => [...cuts, ...streets].some((c) => distToPolyline(c.pts, x, y) < c.hw + pad) });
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

  const blocks = barrierWalls(ctx, def.detour), wallDefs = [...(def.walls ?? []), ...blocks];
  if (def.fence) wallDefs.push(worldFence(def.fence.margin ?? 40, def.fence.tex, def.fence.h ?? 40));
  for (const q of streets) wallDefs.push(...streetWalls(path, q));
  const walls = buildWalls(ctx, wallDefs, field, def);

  const boxes = placeBoxes(ctx, def.boxes ?? []), coins = placeCoins(ctx, def.coins ?? []);
  // Lettere e casse restano dove sono nel primo stato anche se poi la strada attorno si sposta.
  const { letters, crates } = first ?? placeTrials(ctx, def);
  const hazards = (def.hazards ?? []).map((h) => placeHazard(ctx, h));
  const finish = { x: path[0].x, y: path[0].y, ang: path[0].ang, hw: path[0].hw };
  const detour = placeDetour(ctx, def.detour, blocks, jumps, first);
  const props = (def.scenery ?? []).map((o) => {
    const p = loc(o.at);
    return offTheWall(ctx, { kind: o.kind, x: Math.round(p.x), y: Math.round(p.y), scale: o.scale ?? 1, solid: !!o.solid, r: o.solid ? o.r ?? 16 : 0 });
  });
  ctx.keepOut = props.map((o) => ({ x: o.x, y: o.y, gap: 40 + 60 * o.scale }));
  ctx.keepOut.push(...cuts.flatMap((c) => c.pts.map(([x, y]) => ({ x, y, gap: c.hw + 34 }))));
  const loose = first ? keepScatter(ctx, first) : scatter(ctx, def.scatter ?? [], hashId(def.id));
  const scenery = [
    { kind: 'arco', x: finish.x, y: finish.y, scale: Math.round(finish.hw) / 100, solid: false, r: 0 },
    ...props, ...(def.signs === false ? [] : curveSigns(ctx, { ...def.signs, mute: (s, dir) => contradicts(detour, length, s, dir) })), ...loose,
  ];
  const decals = [
    { kind: 'finish', x: finish.x, y: finish.y, ang: finish.ang, w: finish.hw * 2, l: 32 },
    ...(def.decals ?? []).filter((o) => o.kind === 'rails').flatMap(rails),
    ...(def.decals ?? []).filter((o) => o.kind !== 'rails').map((o) => { const p = loc(o); return { kind: o.kind, x: p.x, y: p.y, ang: wrapAngle((p.ang ?? 0) + (o.turn ?? 0)), w: o.w ?? 50, l: o.l ?? 60 }; }),
  ];
  const starts = Array.from({ length: 12 }, (_, i) => {
    const p = loc({ u: 0, ds: -(GRID_FIRST + i * GRID_STEP), d: i % 2 ? 0.42 : -0.42 });
    return { x: p.x, y: p.y, ang: p.ang };
  });

  const inGap = path.map((p) => jumps.some((j) => !j.bypass && inSpan(p.s, { s0: j.s0 - 8, len: j.len + 16 }, length)));
  const marks = (def.marks ?? []).map((m) => { const p = loc(m.at); return { x: p.x, y: p.y, r: m.r ?? 90, kind: m.kind }; });
  const track = {
    id: def.id, state: def.state ?? 1, mood: def.mood ?? null, marks, detour, mirror: false, arena: false, length, surf, edge, along, tube: ctx.tube, path, line: [], starts, finish, walls, boxes, coins, letters, crates, crystals: [], pads, ramps, decals, scenery, loose, hazards,
    shortcuts: cuts.map(({ id, pts, hw, surf: made, needsBoost, s0, skip }) => ({ id, pts, hw, surf: made, needsBoost, s0, s1: (s0 + skip) % length })), nodes: [],
    gaps: jumps.map((j) => ({ s0: j.s0, s1: (j.s0 + j.len) % length, sRamp: j.sRamp, len: j.len, d0: j.d0, d1: j.d1, bypass: j.bypass, power: j.ramp.power, kind: j.ramp.kind })),
  };
  const via = (def.via ?? []).map((v) => ({ i: Math.round((loc(v).s / length) * n) % n, d: v.d ?? 0, reach: v.reach ?? 5 }));
  track.line = buildLine(track, { margin: def.lineMargin, via, inGap });
  track.safe = safeSpots(ctx, jumps, surf);
  return track;
}

const LANES = 3, ROW = 3, ROWS = 4;      // posti di rientro: tre corsie, una fila ogni tre campioni, dodici kart in quattro file
const MIN_RUN = 150;                     // rincorsa minima: la rampa dà comunque la spinta che serve
const RAMP_ROOM = 30;                    // margine dal bordo che si vuole fino all'atterraggio
const FAR = 640;                         // chi a 200cc lascia il posto sulla freccia turbo mira al salto già da qui
const CLEAR = [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]];

/** Vero se un kart fermo in (x,y) poggia tutto su strada asciutta e senza oggetti addosso. */
function roomy(track, x, y) {
  for (const [dx, dy] of CLEAR) { const s = track.surf[cellIdx(x + dx, y + dy)]; if (!PAVED.has(s) && s !== SURF.BOOST) return false; }
  return track.scenery.every((o) => !o.solid || (o.x - x) ** 2 + (o.y - y) ** 2 > (o.r + 20) ** 2);
}

const onPad = (track, x, y) => CLEAR.some(([dx, dy]) => track.surf[cellIdx(x + dx, y + dy)] === SURF.BOOST);
const toRamp = (g, s, length) => (((g.sRamp - s) % length) + length) % length;
/** Il salto che si incontra ripartendo da `s` senza spazio per correggere, se c'è. */
const jumpAhead = ({ gaps, length }, s, reach = RUNWAY + 110) => gaps.find((g) => !g.bypass && toRamp(g, s, length) < reach);

/** Quanto resta tra una linea dritta da (x,y) verso `ang`, lunga `reach`, e il bordo della strada nel punto più stretto. */
function clearance(track, x, y, ang, reach, i) {
  const { path } = track, n = path.length, c = Math.cos(ang), s = Math.sin(ang);
  let room = Infinity;
  for (let d = 0; d <= reach; d += 16) {
    const px = x + c * d, py = y + s * d, far = (j) => (path[j % n].x - px) ** 2 + (path[j % n].y - py) ** 2;
    while (far(i + 1) < far(i)) i++;
    const p = path[i % n];
    room = Math.min(room, p.hw - Math.abs((py - p.y) * Math.cos(p.ang) - (px - p.x) * Math.sin(p.ang)));
  }
  return room;
}

/** Muso per chi riparte da (x,y) con un salto davanti: la linea dritta che passa la rampa e atterra più lontano dai bordi. */
function aimJump(track, x, y, i, s, jump) {
  const { path, length } = track, n = path.length, q = path[Math.round((jump.sRamp / length) * n) % n];
  const gap = (((jump.s0 - s) % length) + length) % length, reach = gap + jump.len + (jump.kind === 'glide' ? 480 : 110); // in planata si tocca terra molto oltre il vuoto
  let best = null;
  for (const f of [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6]) {
    const ang = Math.atan2(q.y + Math.cos(q.ang) * f * q.hw - y, q.x - Math.sin(q.ang) * f * q.hw - x), room = clearance(track, x, y, ang, reach, i);
    if (!best || room > best.room + 1) best = { ang, room };
  }
  return best;
}

/**
 * Posto del kart `slot` vicino al campione i. Ogni kart ha una corsia e una serie di file sue su tutta la pista, quindi due kart
 * non ricompaiono mai sovrapposti, da qualunque punto siano caduti, e il risultato dipende solo dal kart e dalla pista.
 * `fast` (200cc): sopra una freccia turbo si parte di scatto senza poter sterzare, quindi si cerca un altro posto; davanti a un salto solo se da lì lo si passa dritti.
 */
function slotNear(track, i, slot, fast) {
  const { path, safe } = track, n = path.length, group = ROW * ROWS, lane = (slot % LANES) - (LANES - 1) / 2, row = Math.floor(slot / LANES) % ROWS;
  const last = Math.floor(n / group) * group, first = Math.round((i - row * ROW) / group) * group + row * ROW;
  let best = null, plain = null, pad = null;
  for (let k = 0; k < 9; k++) { // prima il più vicino, poi un po' indietro e un po' avanti
    const q = first + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * group;
    if (q < 0 || q >= last) continue;
    const p = path[q], jump = jumpAhead(track, p.s, pad?.jump ? FAR : undefined);
    if (safe[q] !== q && !(jump && toRamp(jump, p.s, track.length) > MIN_RUN)) continue;
    const d = lane * clamp(p.hw - 34, 30, 44), x = p.x - Math.sin(p.ang) * d, y = p.y + Math.cos(p.ang) * d;
    if (!roomy(track, x, y)) continue;
    if (fast && onPad(track, x, y)) { pad ??= { x, y, jump, ang: jump ? aimJump(track, x, y, q, p.s, jump).ang : p.ang }; continue; }
    if (pad?.jump && !jump) continue;
    if (!jump) { if (!best) return { x, y, ang: p.ang }; plain ??= { x, y, ang: p.ang }; continue; }
    const { ang, room } = aimJump(track, x, y, q, p.s, jump);
    if (room >= RAMP_ROOM) return { x, y, ang };
    if (!best || room > best.room + 1) best = { x, y, ang, room };
  }
  return pad ?? (best && best.room < RAMP_ROOM / 2 ? plain : null) ?? best ?? centre(track, i);
}

/** In mezzo alla strada, col muso verso la rampa se davanti c'è un salto. */
function centre(track, i) {
  const { path, length } = track, p = path[i], jump = jumpAhead(track, p.s);
  if (!jump) return { x: p.x, y: p.y, ang: p.ang };
  const q = path[Math.round((jump.sRamp / length) * path.length) % path.length];
  return { x: p.x, y: p.y, ang: Math.atan2(q.y - p.y, q.x - p.x) };
}

/**
 * Il punto di rientro più vicino all'ascissa s. Se davanti c'è un salto il muso guarda la rampa, non la tangente della strada:
 * chi riparte tenendo solo l'acceleratore deve passare, non ricadere nello stesso vuoto.
 */
export function respawnFrom(track, s, slot = -1, fast = false) {
  const { path, length } = track, n = path.length, i = ((Math.round((s / length) * n) % n) + n) % n, at = track.safe[Number.isNaN(i) ? 0 : i];
  const { x, y, ang } = slot >= 0 ? slotNear(track, at, slot, fast) : centre(track, at);
  return { x, y, ang };
}
