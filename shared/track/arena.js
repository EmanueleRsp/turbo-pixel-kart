// Arene di battaglia: un pavimento chiuso da muri, senza percorso, con un grafo navigabile per i bot.
import { CELL, GRID, SURF } from '../constants.js';
import { TAU, wrapAngle } from '../math.js';
import { circlePts, polyLength, resample, smoothPolyline } from './spline.js';
import { eachInPolygon, rectPts } from './raster.js';
import { buildWalls } from './walls.js';
import { placeHazard, scatter } from './props.js';
import { hashId, paintTerrain } from './builder.js';

const NODE_STEP = 120, NODE_CLEAR = 30, LINK_CLEAR = 20;
const BLOCKED = new Set([SURF.WALL, SURF.VOID, SURF.WATER]);

/** Distanza in unità di ogni cella dalla più vicina cella bloccata (due passate, ottagonale). */
function clearanceMap(surf) {
  const d = new Float32Array(GRID * GRID), D = CELL * Math.SQRT2;
  for (let k = 0; k < d.length; k++) d[k] = BLOCKED.has(surf[k]) ? 0 : 1e6;
  for (let y = 1; y < GRID; y++) for (let x = 1, k = y * GRID + 1; x < GRID - 1; x++, k++)
    if (d[k]) d[k] = Math.min(d[k], d[k - 1] + CELL, d[k - GRID] + CELL, d[k - GRID - 1] + D, d[k - GRID + 1] + D);
  for (let y = GRID - 2; y >= 0; y--) for (let x = GRID - 2, k = y * GRID + GRID - 2; x > 0; x--, k--)
    if (d[k]) d[k] = Math.min(d[k], d[k + 1] + CELL, d[k + GRID] + CELL, d[k + GRID + 1] + D, d[k + GRID - 1] + D);
  return d;
}

/** Grafo a maglia: nodi dove c'è spazio, archi (8 direzioni) dove si passa in linea retta. */
function buildNodes(outline, clear) {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const nx = Math.floor((Math.max(...xs) - x0) / NODE_STEP), ny = Math.floor((Math.max(...ys) - y0) / NODE_STEP);
  const ox = x0 + (Math.max(...xs) - x0 - nx * NODE_STEP) / 2, oy = y0 + (Math.max(...ys) - y0 - ny * NODE_STEP) / 2;
  const nodes = [], id = new Map();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = ox + i * NODE_STEP, y = oy + j * NODE_STEP;
    if (clear(x, y) >= NODE_CLEAR) { id.set(j * 1000 + i, nodes.length); nodes.push({ x: Math.round(x), y: Math.round(y), links: [], key: [i, j] }); }
  }
  const free = (a, b) => { for (let k = 1; k < 16; k++) if (clear(a.x + ((b.x - a.x) * k) / 16, a.y + ((b.y - a.y) * k) / 16) < LINK_CLEAR) return false; return true; };
  nodes.forEach((a, i) => {
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      const j = id.get((a.key[1] + dy) * 1000 + a.key[0] + dx);
      if (j !== undefined && free(a, nodes[j])) { a.links.push(j); nodes[j].links.push(i); }
    }
  });
  // Solo la componente connessa più grande: un bot non deve mai mirare a un nodo irraggiungibile.
  const comp = new Int32Array(nodes.length).fill(-1), sizes = [];
  nodes.forEach((_, i) => {
    if (comp[i] >= 0) return;
    const c = sizes.length, stack = [i];
    comp[i] = c; sizes.push(0);
    while (stack.length) { const q = stack.pop(); sizes[c]++; for (const l of nodes[q].links) if (comp[l] < 0) { comp[l] = c; stack.push(l); } }
  });
  const main = sizes.indexOf(Math.max(...sizes)), remap = new Map();
  nodes.forEach((_, i) => { if (comp[i] === main) remap.set(i, remap.size); });
  return nodes.filter((_, i) => comp[i] === main).map((q) => ({ x: q.x, y: q.y, links: q.links.map((l) => remap.get(l)) }));
}

export const arenaOutline = (def) => smoothPolyline(def.outline, true, def.sharp ? 1 : 8);

export function buildArena(def) {
  const size = GRID * GRID, surf = new Uint8Array(size).fill(def.base ?? SURF.OFFROAD), isRoad = new Uint8Array(size);
  const outline = arenaOutline(def), cx = outline.reduce((a, p) => a + p[0], 0) / outline.length, cy = outline.reduce((a, p) => a + p[1], 0) / outline.length;
  eachInPolygon(outline, (k) => { surf[k] = def.floor ?? SURF.ROAD; });
  paintTerrain(surf, def.terrain ?? []);
  const pads = (def.pads ?? []).map((p) => ({ w: 58, l: 46, ...p })), ramps = (def.ramps ?? []).map((r) => ({ w: 90, l: 44, kind: 'ramp', power: 190, ...r }));
  for (const p of pads) eachInPolygon(rectPts(p), (k) => { surf[k] = SURF.BOOST; });
  for (const r of ramps) eachInPolygon(rectPts(r), (k) => { surf[k] = r.kind === 'glide' ? SURF.GLIDE : SURF.RAMP; });

  const loc = (p) => (Array.isArray(p) ? { x: p[0], y: p[1], ang: p[2] ?? 0 } : p);
  const ctx = { path: [], cuts: [], openings: [], surf, isRoad, loc, keepOut: [], nearCut: () => false };
  const walls = buildWalls(ctx, [
    { pts: outline, closed: true, divider: true, tex: def.rim.tex, h: def.rim.h },
    ...def.walls.map((w) => ({ ...w, divider: true })),
  ]);
  const map = clearanceMap(surf);
  const clear = (x, y) => map[Math.floor(y / CELL) * GRID + Math.floor(x / CELL)] ?? 0;
  ctx.clearance = (x, y) => clear(x, y);
  const inside = new Uint8Array(size);
  eachInPolygon(outline, (k) => { inside[k] = 1; });
  const edge = new Uint8Array(size);
  for (let k = 0; k < size; k++) if (inside[k]) edge[k] = Math.min(255, map[k]);

  const boxes = def.boxes.map(([x, y]) => ({ x, y })), coins = def.coins.map(([x, y]) => ({ x, y }));
  const props = (def.scenery ?? []).map((o) => ({ kind: o.kind, x: o.at[0], y: o.at[1], scale: o.scale ?? 1, solid: !!o.solid, r: o.solid ? o.r ?? 16 : 0 }));
  ctx.keepOut = props.map((o) => ({ x: o.x, y: o.y, gap: 40 + 60 * o.scale }));
  const outer = { ...ctx, surf: surf.map((v, k) => (inside[k] ? SURF.WALL : v)) };
  const scenery = [...props, ...scatter(outer, def.scatter ?? [], hashId(def.id))];
  const solids = scenery.filter((o) => o.solid);
  const nodeClear = (x, y) => Math.min(clear(x, y), ...solids.map((o) => Math.hypot(o.x - x, o.y - y) - o.r));
  const nodes = buildNodes(outline, nodeClear);

  // Partenze: 12 nodi ben distanziati attorno al centro, rivolti verso il centro.
  const paved = nodes.filter((q) => surf[Math.floor(q.y / CELL) * GRID + Math.floor(q.x / CELL)] === (def.floor ?? SURF.ROAD));
  const starts = def.starts?.map(([x, y]) => ({ x, y, ang: Math.atan2(cy - y, cx - x) })) ?? Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * TAU + TAU / 24, tx = cx + Math.cos(a) * def.startR, ty = cy + Math.sin(a) * def.startR;
    const q = paved.reduce((b, c) => (Math.hypot(c.x - tx, c.y - ty) < Math.hypot(b.x - tx, b.y - ty) ? c : b));
    return { x: q.x, y: q.y, ang: wrapAngle(Math.atan2(cy - q.y, cx - q.x)) };
  });
  // Un anello di comodo attorno al centro: le arene non hanno percorso, ma chi legge path[0] o fa volare
  // la telecamera sul tracciato trova dati validi.
  const ring = resample([...circlePts(cx, cy, def.startR, 48), [cx + def.startR, cy]], 16).slice(0, -1);
  const path = ring.map(([x, y], i) => ({ x, y, ang: wrapAngle((i / ring.length) * TAU + Math.PI / 2), hw: 60, s: i * (polyLength([...ring, ring[0]]) / ring.length) }));
  return {
    id: def.id, mirror: false, arena: true, length: 0, surf, edge, along: new Uint16Array(size), path, line: path.map((p) => ({ x: p.x, y: p.y, speed: 0.9 })),
    starts, finish: { x: cx, y: cy, ang: 0, hw: 60 }, walls, boxes, coins, pads, ramps, decals: def.decals ?? [], scenery,
    hazards: (def.hazards ?? []).map((h) => placeHazard(ctx, h)), shortcuts: [], nodes, gaps: [],
  };
}

/** Rientro in arena: tra le partenze, quella più vicina a (x,y) se noto, altrimenti una scelta da s. */
export function arenaRespawn(track, s = 0, x, y) {
  const list = track.starts, i = Math.abs(Math.floor(s)) % list.length;
  if (x === undefined) return { ...list[i] };
  return { ...list.reduce((b, c) => (Math.hypot(c.x - x, c.y - y) < Math.hypot(b.x - x, b.y - y) ? c : b)) };
}
