// Il corridoio in cui si può guidare: strada, fascia di terreno accanto, scorciatoie. Il muro è il suo contorno, quindi è sempre
// chiuso: dietro non si arriva mai e nessun muro comincia in mezzo a un prato. Dove attorno c'è il vuoto o l'acqua il muro non serve.
import { CELL, GRID, SURF } from '../constants.js';
import { eachNearPolyline } from './raster.js';

export const VERGE = 190;                // larghezza della fascia aperta accanto alla strada, dove la definizione non mette un muro
const SHORE = 210;                       // se la riva o il ciglio sono più vicini di così, il bordo resta aperto fin lì
const NARROW = 0.28, FUNNEL = 0.6, NEAR = 70, WIDEN = 0.9; // quanto il bordo si stringe per unità di strada, vicino e lontano da lei, e quanto si allarga
const CUT_PAD = [22, 34], CUT_FLARE = 0.3; // margine ai lati delle scorciatoie: agli estremi e in mezzo
const OTHER = 500;                       // ascisse più lontane di così sono un altro tratto di strada: in mezzo ci va un muro
const PIT = new Set([SURF.VOID, SURF.WATER]);
const FAR = -40, SMALL = 900;            // valore di chi è lontano dal corridoio; celle dei buchi che non meritano un muro
const NONE = 0, ROAD = 1, CUT = 2, STREET = 3, OPEN = 4;

const cellOf = (x, y) => (x < 0 || y < 0 || x >= GRID * CELL || y >= GRID * CELL ? -1 : Math.floor(y / CELL) * GRID + Math.floor(x / CELL));

/** Per ogni campione e lato: larghezza della fascia fuori strada e indice del muro della definizione, se c'è. */
function verges(ctx, field, sides, verge) {
  const { path, length, surf } = ctx, n = path.length, ds = length / n;
  return [-1, 1].map((side) => {
    const width = new Float32Array(n).fill(verge), wall = new Int16Array(n).fill(-1);
    sides.forEach((w, id) => {
      if (w.side !== 'both' && (w.side === 'l') !== side < 0) return;
      const { s0, len } = w.from === undefined ? { s0: 0, len: length } : ctx.span(w), i0 = Math.round(s0 / ds), i1 = Math.round((s0 + len) / ds), off = w.off ?? 14;
      for (let i = i0; i <= i1; i++) { const q = i % n; if (wall[q] < 0 || off <= width[q]) { width[q] = off; wall[q] = id; } }
    });
    for (let i = 0; i < n; i++) {
      const p = path[i], nx = -Math.sin(p.ang) * side, ny = Math.cos(p.ang) * side, own = wall[i] >= 0;
      for (let d = 6; d <= (own ? width[i] + 10 : SHORE); d += CELL) {
        const k = cellOf(p.x + nx * (p.hw + d), p.y + ny * (p.hw + d));
        if (k < 0) break;
        const gap = Math.abs(field.along[k] - p.s);
        if (field.dist[k] < Infinity && Math.min(gap, length - gap) > OTHER) { width[i] = Math.max(12, Math.min(width[i], d - 14)); break; }
        if (own) continue;
        if (surf[k] === SURF.WALL) { width[i] = Math.min(width[i], d + 4); break; }   // un muro libero della definizione fa già da bordo
        if (PIT.has(surf[k])) { width[i] = Math.max(width[i], d + 26); break; }
      }
    }
    for (let turn = 0; turn < 2; turn++) {
      for (let i = n - 1; i >= 0; i--) { const next = width[(i + 1) % n]; width[i] = Math.min(width[i], next + ds * (next < NEAR ? NARROW : FUNNEL)); } // chi arriva largo è accompagnato in pista
      for (let i = 0; i < n; i++) width[i] = Math.min(width[i], width[(i + n - 1) % n] + ds * WIDEN);
    }
    const soft = width.map((_, i) => { let sum = 0; for (let j = -5; j <= 5; j++) sum += width[(i + j + n) % n]; return Math.max(12, Math.min(sum / 11, wall[i] >= 0 ? width[i] : Infinity)); });
    return { width: soft, wall };
  });
}

/** Quanto manca al bordo del corridoio in ogni cella: positivo dentro, negativo fuori. */
function fill(ctx, field, sides, def) {
  const { path, length } = ctx, n = path.length, ds = length / n, size = GRID * GRID;
  const room = new Float32Array(size).fill(FAR), from = new Uint8Array(size);
  for (let k = 0; k < size; k++) {
    if (field.dist[k] === Infinity) continue;
    const { width } = sides[field.lat[k] < 0 ? 0 : 1], f = field.along[k] / ds, i = Math.floor(f) % n, a = width[i], b = width[(i + 1) % n];
    const r = a + (b - a) * (f - Math.floor(f)) - (field.dist[k] - field.hw[k]);
    if (r > FAR) { room[k] = r; from[k] = ROAD; }
  }
  const add = (k, r, what) => { if (r > room[k]) { room[k] = r; from[k] = what; } };
  for (const c of ctx.cuts) {
    const m = c.pts.length - 1, step = Math.hypot(c.pts[1][0] - c.pts[0][0], c.pts[1][1] - c.pts[0][1]), [ends, mid] = CUT_PAD;
    eachNearPolyline(c.pts, c.hw + mid - FAR, (k, d, t, seg) => {
      const s = Math.min(seg + t, m - seg - t) * step;
      add(k, c.hw + Math.min(mid, ends + Math.max(0, s - c.hw - 60) * CUT_FLARE) - d, CUT);
    });
  }
  for (const q of ctx.streets) eachNearPolyline(q.pts, q.hw + 8 - FAR, (k, d) => add(k, q.hw + 8 - d, STREET));
  for (const [x, y, r] of def.open ?? []) eachNearPolyline([[x, y], [x, y]], r - FAR, (k, d) => add(k, r - d, OPEN));
  return { room, from };
}

/** Apre i buchi piccoli: tra una scorciatoia e la strada un'isoletta murata sarebbe solo un ostacolo. */
function openSmall(room) {
  const seen = new Uint32Array(room.length), list = new Int32Array(SMALL + 4), steps = [-1, 1, -GRID, GRID];
  let turn = 0;
  for (let k = GRID + 1; k < room.length - GRID - 1; k++) {
    if (room[k] > 0 || seen[k] || !(room[k - 1] > 0)) continue; // si parte solo da un orlo
    let end = 1, small = true;
    list[0] = k; seen[k] = ++turn;
    for (let h = 0; small && h < end; h++) for (const d of steps) {
      const m = list[h] + d;
      if (m < 0 || m >= room.length || room[m] > 0 || seen[m] === turn) continue;
      if (seen[m] || end >= SMALL) { small = false; break; }     // troppo grande, o attaccato a uno già visto grande
      seen[m] = turn; list[end++] = m;
    }
    if (small) for (let h = 0; h < end; h++) room[list[h]] = 1;
  }
}

/** Contorni chiusi di `room` = 0 (quadrati in marcia), col dentro sempre dalla stessa parte. */
function contours(room) {
  const next = new Map(), at = new Map();
  const cross = (a, b) => { // punto di passaggio sul lato tra due centri di cella, con la sua chiave
    const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * 2 + (hi - lo === 1 ? 0 : 1);
    if (!at.has(key)) {
      const t = room[lo] / (room[lo] - room[hi]), x = (lo % GRID) + 0.5, y = Math.floor(lo / GRID) + 0.5;
      at.set(key, hi - lo === 1 ? [(x + t) * CELL, y * CELL] : [x * CELL, (y + t) * CELL]);
    }
    return key;
  };
  for (let y = 0; y < GRID - 1; y++) for (let x = 0, k = y * GRID; x < GRID - 1; x++, k++) {
    const first = room[k] > 0;
    if (first === room[k + 1] > 0 && first === room[k + GRID] > 0 && first === room[k + GRID + 1] > 0) continue;
    const c = [k, k + 1, k + GRID + 1, k + GRID], inside = c.map((q) => room[q] > 0);
    for (let e = 0; e < 4; e++) if (inside[e] && !inside[(e + 1) % 4]) { // si esce qui: si rientra al primo lato che torna dentro
      let r = (e + 1) % 4;
      while (!(!inside[r] && inside[(r + 1) % 4])) r = (r + 1) % 4;
      next.set(cross(c[e], c[(e + 1) % 4]), cross(c[r], c[(r + 1) % 4]));
    }
  }
  const loops = [];
  for (const start of next.keys()) {
    const pts = [];
    for (let k = start; next.has(k);) { pts.push(at.get(k)); const q = next.get(k); next.delete(k); k = q; }
    if (pts.length > 2) loops.push(pts);
  }
  return loops;
}

/** Vero se (x,y) è nel corridoio. Le piste senza corridoio (arene, terre, prove) non hanno un fuori. */
export function inTube(track, x, y) {
  const k = cellOf(x, y);
  return !track.tube || (k >= 0 && (track.tube[k >> 3] >> (k & 7) & 1) === 1);
}

/**
 * Muri di una pista: `sides` sono quelli lungo la strada ({side, off, from, to, tex, h}), che qui decidono solo distanza e aspetto.
 * I muri liberi e quelli delle strade laterali sono già in `surf`. Rende le polilinee; `ctx.room(x, y)` dice poi quanto manca al muro.
 */
export function tubeWalls(ctx, field, sides, def) {
  const { path, length, surf } = ctx, n = path.length, ds = length / n, out = [];
  const plain = { tex: sides.find((w) => w.tex !== 'gate')?.tex ?? 'barrier', h: 24, ...def.verge };
  const edges = verges(ctx, field, sides, def.verge?.w ?? VERGE), { room, from } = fill(ctx, field, edges, def);
  openSmall(room);
  ctx.tube = new Uint8Array(room.length >> 3);
  for (let k = 0; k < room.length; k++) if (room[k] > 0 || ctx.isRoad[k]) ctx.tube[k >> 3] |= 1 << (k & 7);
  ctx.room = (x, y) => { const k = cellOf(x, y); return k < 0 || room[k] <= FAR ? -Infinity : room[k]; };
  for (const loop of contours(room)) {
    const m = loop.length;
    const pts = loop.map((p, i) => { const a = loop[(i + m - 1) % m], b = loop[(i + 1) % m]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
    const looks = pts.map(([x, y]) => {
      const k = cellOf(x, y), id = from[k] === ROAD ? edges[field.lat[k] < 0 ? 0 : 1].wall[Math.floor(field.along[k] / ds) % n] : -1;
      if (id >= 0) return id;
      return from[k] === STREET || PIT.has(surf[k]) || surf[k] === SURF.WALL ? null : -1;
    });
    // Un passo in più da ogni parte: il muro entra nell'acqua o in quello accanto e non lascia fessure.
    const kept = looks.map((id, i) => id ?? [1, 2].map((d) => looks[(i + d) % m] ?? looks[(i + m - d) % m]).find((q) => q !== null) ?? null);
    let first = kept.findIndex((id, i) => id !== kept[(i + m - 1) % m]);
    if (first < 0) first = 0;
    for (let i = 0, run = []; i <= m; i++) {
      const q = (first + i) % m, id = kept[q], last = kept[(q + m - 1) % m];
      if (run.length && (id !== last || i === m)) {
        if (id !== null || i === m) run.push(pts[q]);
        const look = last < 0 ? plain : { tex: sides[last].tex ?? 'barrier', h: sides[last].h ?? 26 };
        if (run.length > 1) out.push({ pts: run, h: look.h, tex: look.tex });
        run = [];
      }
      if (id !== null) run.push(pts[q]);
    }
  }
  return out;
}
