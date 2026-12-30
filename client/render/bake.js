// Prepara la mappa del suolo: un indice di tavolozza per unità di mondo (4096×4096) più le riduzioni.
// I bordi della strada si ricavano dalla linea centrale esatta, non dalla griglia da 4 unità, così le curve
// sono lisce anche a un palmo dalla telecamera.
import { SURF, CELL, GRID, WORLD } from '/shared/constants.js';
import { clamp } from '/shared/math.js';
import { average, halve, mix, pack, parseColor, shade } from './color.js';
import { Palette, CYCLE, CYCLE_BASE, CYCLE_END, IDX_VOID } from './palette.js';

const KERB_W = 9, KERB_LEN = 16;
const GEOM_ZONE = 14;                 // fascia lungo il bordo valutata pixel per pixel
const BASE_LIMIT = 84, DARK_LIMIT = 190;
const SPECIAL = new Set([SURF.BOOST, SURF.RAMP, SURF.GLIDE]);
const DRIVABLE = new Set([SURF.ROAD, SURF.ICE, SURF.ANTIGRAV, SURF.BOOST, SURF.RAMP, SURF.GLIDE]);
export const isPit = (s) => s === SURF.VOID || s === SURF.WATER;

const FALLBACK = {
  [SURF.OFFROAD]: '#4f9a3c', [SURF.ROAD]: '#77767e', [SURF.WALL]: '#6a6258', [SURF.ICE]: '#bfe6f2',
  [SURF.ANTIGRAV]: '#3a3560', [SURF.MUD]: '#7a5a34', [SURF.SHALLOW]: '#5cc8d8',
};

/** Rumore a valori con dissolvenza, per le macchie larghe del fuoristrada. */
function makeNoise(seed) {
  const n = 64, t = new Float32Array(n * n);
  let s = seed >>> 0 || 7;
  for (let i = 0; i < t.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; t[i] = s / 4294967296; }
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = t[(yi & 63) * n + (xi & 63)], b = t[(yi & 63) * n + ((xi + 1) & 63)];
    const c = t[((yi + 1) & 63) * n + (xi & 63)], d = t[((yi + 1) & 63) * n + ((xi + 1) & 63)];
    return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
  };
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Celle speciali (turbo, rampe, planata) prendono il fondo dei vicini: il disegno esatto lo fanno i rettangoli. */
function baseClasses(surf) {
  const cls = Uint8Array.from(surf);
  let open = [];
  for (let i = 0; i < cls.length; i++) if (SPECIAL.has(cls[i])) open.push(i);
  while (open.length) {
    const next = [], set = [];
    for (const i of open) {
      let pick = -1;
      for (const d of [1, -1, GRID, -GRID]) {
        const c = cls[i + d];
        if (c === undefined || SPECIAL.has(c) || c === SURF.WALL) continue;
        if (pick < 0 || (DRIVABLE.has(c) && !DRIVABLE.has(pick)) || isPit(pick)) pick = c;
      }
      if (pick < 0) next.push(i); else set.push(i, isPit(pick) ? SURF.ROAD : pick);
    }
    if (!set.length) { for (const i of next) cls[i] = SURF.ROAD; break; }
    for (let k = 0; k < set.length; k += 2) cls[set[k]] = set[k + 1];
    open = next;
  }
  return cls;
}

/** Geometria della strada: distanza dalla linea centrale e ascissa esatte vicino a un campione noto. */
function makeRoadGeometry(track) {
  const p = track.path || [], n = p.length;
  if (track.arena || n < 8) return null;
  const step = track.length / n || 16;
  const curve = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 4) % n].ang, b = p[(i + 4) % n].ang;
    const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
    if (turn / (8 * step) > 1 / 620) for (let k = -5; k <= 5; k++) curve[(i + k + n) % n] = 1;
  }
  // Tra due curve vicine il cordolo continua: un pezzetto di riga in mezzo sembrerebbe un difetto.
  for (let i = 0, run = 0; i < n * 2; i++) {
    if (!curve[i % n]) { run++; continue; }
    if (run > 0 && run < 12 && i > run) for (let k = 1; k <= run; k++) curve[(i - k + n) % n] = 1;
    run = 0;
  }
  const out = { d: 0, s: 0, hw: 0, nx: 0, ny: 0, side: 1, curve: 0 };
  return {
    out,
    at(x, y, along) {
      const base = Math.round(along / step);
      let best = Infinity;
      for (let k = -3; k <= 2; k++) {
        const i = (((base + k) % n) + n) % n, a = p[i], b = p[(i + 1) % n];
        const ex = b.x - a.x, ey = b.y - a.y, len2 = ex * ex + ey * ey || 1;
        const t = clamp(((x - a.x) * ex + (y - a.y) * ey) / len2, 0, 1);
        const dx = x - a.x - ex * t, dy = y - a.y - ey * t, d2 = dx * dx + dy * dy;
        if (d2 < best) {
          best = d2;
          out.s = (i + t) * step; out.hw = a.hw + (b.hw - a.hw) * t; out.curve = curve[i];
          out.nx = dx; out.ny = dy; out.side = ex * dy - ey * dx < 0 ? -1 : 1;
        }
      }
      out.d = Math.sqrt(best);
      const m = out.d || 1;
      out.nx /= m; out.ny /= m;
      return out;
    },
  };
}

/**
 * Le scorciatoie con il fondo della strada si disegnano insieme a lei: il bordo è quello dell'unione delle due, così all'incrocio
 * i cordoli si incontrano ad angolo invece di spezzarsi. null se non ce ne sono.
 */
function makeJoinGeometry(track, geom) {
  const cuts = (track.shortcuts || []).filter((c) => c.surf === SURF.ROAD && c.pts?.length > 1);
  if (!cuts.length || !geom) return null;
  const near = new Uint8Array(GRID * GRID), path = track.path, step = track.length / path.length;
  for (const { pts, hw } of cuts) for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey || 1, R = hw + 16;
    for (let cy = Math.max(0, Math.floor((Math.min(ay, by) - R) / CELL)); cy <= Math.min(GRID - 1, (Math.max(ay, by) + R) / CELL); cy++) {
      for (let cx = Math.max(0, Math.floor((Math.min(ax, bx) - R) / CELL)); cx <= Math.min(GRID - 1, (Math.max(ax, bx) + R) / CELL); cx++) {
        const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL, t = clamp(((x - ax) * ex + (y - ay) * ey) / l2, 0, 1);
        if ((x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2 <= R * R) near[cy * GRID + cx] = 1;
      }
    }
  }
  const out = { e: 0, s: 0, curve: 1, road: -Infinity, side: 1, roadS: 0, hw: 0, d: 0 };
  let along = 0;
  return {
    out, near,
    /** Prima dei pixel di una cella: il tratto di strada più vicino. */
    enter(x, y) {
      let best = Infinity;
      for (let i = 0; i < path.length; i++) { const d = (path[i].x - x) ** 2 + (path[i].y - y) ** 2; if (d < best) { best = d; along = i * step; } }
    },
    at(x, y) {
      const g = geom.at(x, y, along);
      out.road = out.e = g.hw - g.d; out.s = out.roadS = g.s; out.curve = g.curve; out.side = g.side; out.d = g.d; out.hw = g.hw;
      for (const { pts, hw } of cuts) {
        let best = Infinity, s = 0, bs = 0;
        for (let i = 1; i < pts.length; i++) {
          const [ax, ay] = pts[i - 1], ex = pts[i][0] - ax, ey = pts[i][1] - ay, len = Math.hypot(ex, ey) || 1;
          const t = clamp(((x - ax) * ex + (y - ay) * ey) / (len * len), 0, 1), d2 = (x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2;
          if (d2 < best) { best = d2; bs = s + t * len; }
          s += len;
        }
        const e = hw - Math.sqrt(best);
        if (e > out.e) { out.e = e; out.s = bs; out.curve = 1; }
      }
      return out;
    },
  };
}

/** Le strade di una terra: stessa forma di makeJoinGeometry, ma il bordo è quello dell'unione di tutti i suoi tratti. */
function makeLandGeometry(track) {
  if (!track.strips) return null;
  const near = new Uint8Array(GRID * GRID), BUCKET = 64, B = WORLD / BUCKET, segs = Array.from({ length: B * B }, () => null), REACH = GEOM_ZONE + 10;
  for (const { pts, hw } of track.strips) {
    let s = 0;
    for (let i = Math.min(1, pts.length - 1); i < pts.length; i++) {
      const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[i], ex = bx - ax, ey = by - ay, len = Math.hypot(ex, ey), R = hw + REACH, seg = { ax, ay, ex, ey, l2: len * len || 1, len, hw, s };
      s += len;
      const c = (v) => clamp(Math.floor(v / BUCKET), 0, B - 1);
      for (let y = c(Math.min(ay, by) - R); y <= c(Math.max(ay, by) + R); y++) for (let x = c(Math.min(ax, bx) - R); x <= c(Math.max(ax, bx) + R); x++) (segs[y * B + x] ??= []).push(seg);
    }
  }
  const out = { e: 0, s: 0, curve: 0, road: 0, side: 1, roadS: 0, hw: 1, d: 0 };
  let list = [];
  const at = (x, y) => {
    out.e = -Infinity;
    for (const g of list) {
      const t = clamp(((x - g.ax) * g.ex + (y - g.ay) * g.ey) / g.l2, 0, 1), dx = x - g.ax - g.ex * t, dy = y - g.ay - g.ey * t, e = g.hw - Math.sqrt(dx * dx + dy * dy);
      if (e > out.e) { out.e = e; out.s = g.s + t * g.len; }
    }
    return out;
  };
  const enter = (x, y) => { list = segs[Math.min(B - 1, (y / BUCKET) | 0) * B + Math.min(B - 1, (x / BUCKET) | 0)] ?? []; };
  for (let cy = 1; cy < GRID - 1; cy++) for (let cx = 1; cx < GRID - 1; cx++) {
    enter(cx * CELL, cy * CELL);
    if (!list.length || Math.abs(at((cx + 0.5) * CELL, (cy + 0.5) * CELL).e) > GEOM_ZONE) continue;
    // Solo dove la strada confina col terreno: muri, acqua e guadi hanno il loro bordo.
    let plain = true;
    for (let j = -1; j <= 1 && plain; j++) for (let i = -1; i <= 1; i++) { const s = track.surf[(cy + j) * GRID + cx + i]; if (s !== SURF.ROAD && s !== SURF.OFFROAD) { plain = false; break; } }
    if (plain) near[cy * GRID + cx] = 1;
  }
  return { out, near, enter, at };
}

/**
 * Suolo di una pista. `states`: le sue versioni nei tre giri; la tavolozza le contiene tutte, così `bakeStates` può preparare le altre
 * senza rifare questa. `zones`: nelle terre, i suoli delle zone nell'ordine di `track.regions`.
 */
export function bakeGround(track, ground, { states = [track], zones = [] } = {}) {
  const pal = new Palette();
  const present = new Set();
  for (const t of new Set([track, ...states])) for (const s of baseClasses(t.surf)) present.add(s);

  // --- colori di base ---
  const mats = {}, limit = BASE_LIMIT + (zones.length ? 34 : 0);
  const order = [SURF.ROAD, SURF.OFFROAD, SURF.ICE, SURF.ANTIGRAV, SURF.MUD, SURF.SHALLOW, SURF.WALL];
  const kerb = (ground.kerb || ['#e23b3b', '#ffffff']).map((c) => pal.add(parseColor(c)));
  const kerbRim = pal.add(shade(parseColor(ground.kerb?.[0] ?? '#e23b3b'), 0.45));
  const line = pal.add(parseColor(ground.line, 0xffffffff)), edgeLine = pal.add(parseColor(ground.edgeLine, 0xffffffff));
  const white = pal.add(pack(244, 244, 238)), black = pal.add(pack(34, 32, 44));
  const texture = (g, s) => {
    const px = g.mats?.[s] ?? (s === SURF.OFFROAD || s === SURF.ROAD ? null : g.mats?.[SURF.OFFROAD]);
    const m = new Uint8Array(4096);
    if (px && (present.has(s) || s === SURF.ROAD || s === SURF.OFFROAD)) for (let i = 0; i < 4096; i++) m[i] = pal.add(px[i], limit);
    else m.fill(px ? 0 : pal.add(parseColor(FALLBACK[s]), limit));
    return m;
  };
  for (const s of order) mats[s] = texture(ground, s);
  // Ogni zona ha i suoi terreni; ciò che cambia poco da un tema all'altro (ghiaccio, muri) resta quello della terra.
  const zoneMats = [mats, ...zones.map((g) => ({ ...mats, ...Object.fromEntries([SURF.ROAD, SURF.OFFROAD, SURF.MUD, SURF.SHALLOW].filter((s) => present.has(s)).map((s) => [s, texture(g, s)])) }))];
  // Prima delle riduzioni, che altrimenti riempirebbero la tavolozza lasciando fuori i colori del vuoto.
  const lava = track.theme === 'vulcano';
  const pitFrames = (ground.matsVoid?.length ? ground.matsVoid : [ground.mats?.[SURF.WATER] || ground.mats?.[SURF.VOID]]).filter(Boolean);
  const pitAvg = pitFrames.length ? average(pitFrames[0]) : pack(20, 22, 48);
  for (const f of pitFrames) for (const c of new Set(f)) pal.add(c, limit + 14);
  const foam = [pal.add(lava ? mix(pitAvg, pack(255, 240, 150), 200) : mix(pitAvg, 0xffffffff, 190)), pal.add(mix(pitAvg, lava ? pack(60, 16, 20) : 0xffffffff, 90))];
  const roadAvg = ground.mats?.[SURF.ROAD] ? average(ground.mats[SURF.ROAD]) : parseColor(FALLBACK[SURF.ROAD]);
  const offAvg = ground.mats?.[SURF.OFFROAD] ? average(ground.mats[SURF.OFFROAD]) : parseColor(FALLBACK[SURF.OFFROAD]);
  const sideBase = ground.side ? parseColor(ground.side) : present.has(SURF.WATER) && !present.has(SURF.VOID) ? offAvg : mix(roadAvg, offAvg, 200);
  const side = [pal.add(shade(sideBase, 0.72)), pal.add(shade(sideBase, 0.5)), pal.add(shade(sideBase, 0.34))];
  // Seconda tinta del fuoristrada: macchie larghe che rompono la ripetizione della mattonella.
  const light = new Uint8Array(256);
  for (let i = 0; i < 256; i++) light[i] = i;
  const offColors = new Set(zoneMats.flatMap((m) => [...new Set(m[SURF.OFFROAD])]));
  for (const i of offColors) light[i] = pal.add(shade(pal.colors[i], 1.09), limit + 14 + (zones.length ? 0 : offColors.size));
  pal.buildDark(0.68, DARK_LIMIT);
  const dark = pal.dark;

  /** Disegna `track` a grandezza naturale su L0; con `only` soltanto le tessere segnate. */
  const draw = (track, L0, only = null) => {
    const { surf, edge, along } = track, cls = baseClasses(surf), out = { L0, only };
    const noise = makeNoise(track.id?.length * 977 + 13);
    const geom = makeRoadGeometry(track), joins = track.land ? makeLandGeometry(track) : makeJoinGeometry(track, geom);
    const w = new Float32Array(16);
    const pitAnti = CYCLE.antigrav;
    // I salti hanno il ciglio dritto: si taglia sull'ascissa e sullo scarto laterale esatti.
    const gaps = geom ? track.gaps || [] : [];
    const gapAt = (s, d) => gaps.some((g) => (((s - g.s0) % track.length) + track.length) % track.length <= g.len && d >= (g.d0 ?? -2) && d <= (g.d1 ?? 2));

    const cellClass = (x, y) => (x < 0 || y < 0 || x >= WORLD || y >= WORLD ? SURF.VOID : cls[(y >> 2) * GRID + (x >> 2)]);
    /** Che cosa c'è fuori dalla strada nei pressi di una cella. */
    const outside = (cx, cy) => {
      for (let q = 1; q <= 4; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i += Math.abs(j) === q ? 1 : q * 2) {
        const nx = cx + i, ny = cy + j;
        if (nx >= 0 && ny >= 0 && nx < GRID && ny < GRID && !(edge[ny * GRID + nx] > 0) && !(along[ny * GRID + nx] > 0 && isPit(cls[ny * GRID + nx])) && cls[ny * GRID + nx] !== SURF.WALL) return cls[ny * GRID + nx];
      }
      return SURF.OFFROAD;
    };
    // Zona di una cella: il confine ondeggia e si sgrana, così due suoli si mescolano invece di toccarsi lungo una riga.
    const { region } = track;
    const zoneAt = (cx, cy) => {
      const wob = (BAYER[(cy & 3) * 4 + (cx & 3)] - 7.5) * 0.7, x = cx + (noise(cx / 11, cy / 11) - 0.5) * 22 + wob, y = cy + (noise(cy / 11 + 9, cx / 11 + 5) - 0.5) * 22 - wob;
      return zoneMats[region[clamp(y | 0, 0, GRID - 1) * GRID + clamp(x | 0, 0, GRID - 1)]];
    };
    let mats = zoneMats[0];
    const matAt = (c, x, y, lit) => {
      if (isPit(c)) return IDX_VOID;
      const i = (mats[c] || mats[SURF.ROAD])[(y & 63) * 64 + (x & 63)];
      return lit && c === SURF.OFFROAD ? light[i] : i;
    };
    /** Cordolo, riga di bordo o fondo, data la distanza `e` dal bordo e l'ascissa `s`. */
    const trim = (c, e, s, curve, x, y, lit) => {
      if (c === SURF.ANTIGRAV) return e >= 2 && e < 6 ? pitAnti + (((s / 10) | 0) & 7) : e < 2 ? black : matAt(c, x, y);
      if (c === SURF.OFFROAD || c === SURF.MUD || c === SURF.SHALLOW) return matAt(c, x, y, lit);
      if (curve) {
        if (e < KERB_W) return kerb[((s / KERB_LEN) | 0) & 1];
        if (e < KERB_W + 1.5) return kerbRim;
      } else if (e >= 3.5 && e < 6.5) return edgeLine;
      return matAt(c, x, y);
    };

    for (let cy = 0; cy < GRID; cy++) {
      for (let cx = 0; cx < GRID; cx++) {
        if (only && !only[(cy >> 4) * TILES + (cx >> 4)]) { cx |= 15; continue; }
        const ci = cy * GRID + cx, c = cls[ci], e = edge[ci];
        if (region) mats = zoneAt(cx, cy);
        const xl = cx > 0 ? -1 : 0, xr = cx < GRID - 1 ? 1 : 0, yt = cy > 0 ? -GRID : 0, yb = cy < GRID - 1 ? GRID : 0;
        const lit = c === SURF.OFFROAD && noise(cx / 34, cy / 34) * 0.7 + noise(cx / 9, cy / 9) * 0.3 > 0.42 + BAYER[(cy & 3) * 4 + (cx & 3)] / 90;
        const uniform = cls[ci + xl] === c && cls[ci + xr] === c && cls[ci + yt] === c && cls[ci + yb] === c
          && cls[ci + yt + xl] === c && cls[ci + yt + xr] === c && cls[ci + yb + xl] === c && cls[ci + yb + xr] === c;
        const x0 = cx * CELL, y0 = cy * CELL;
        if (uniform && (e === 0 || e > GEOM_ZONE)) {
          if (isPit(c)) {
            for (let j = 0; j < 4; j++) { const o = (y0 + j) * WORLD + x0; L0[o] = L0[o + 1] = L0[o + 2] = L0[o + 3] = IDX_VOID; }
            continue;
          }
          const m = mats[c] || mats[SURF.ROAD];
          for (let j = 0; j < 4; j++) {
            const o = (y0 + j) * WORLD + x0, t = ((y0 + j) & 63) * 64 + (x0 & 63);
            if (lit) { L0[o] = light[m[t]]; L0[o + 1] = light[m[t + 1]]; L0[o + 2] = light[m[t + 2]]; L0[o + 3] = light[m[t + 3]]; }
            else { L0[o] = m[t]; L0[o + 1] = m[t + 1]; L0[o + 2] = m[t + 2]; L0[o + 3] = m[t + 3]; }
          }
          continue;
        }
        // Cella di confine: si cerca un vicino dentro la strada per agganciarsi alla geometria esatta.
        let hint = -1, hasOut = false, byWall = false, pitNear = 0;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            const nx = cx + i, ny = cy + j;
            if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
            const k = ny * GRID + nx;
            if (edge[k] > 0) { if (hint < 0 || edge[k] < edge[hint]) hint = k; } else hasOut = true;
            if (cls[k] === SURF.WALL) byWall = true; else if (isPit(cls[k])) pitNear = cls[k];
          }
        }
        let exact = false;
        if (geom && hint >= 0) {
          const hx = ((hint % GRID) + 0.5) * CELL, hy = (((hint / GRID) | 0) + 0.5) * CELL;
          const g = geom.at(hx, hy, along[hint]);
          exact = Math.abs(g.hw - g.d - edge[hint]) < 7;
        }
        // Fianco di un salto: la strada lì manca, ma la griglia sa ancora a che ascissa si è.
        let brink = false;
        if (gaps.length && hint < 0 && pitNear) {
          for (const k of [ci, ci + xl, ci + xr, ci + yt, ci + yb]) if (isPit(cls[k]) && along[k] > 0) {
            const g = geom.at(((k % GRID) + 0.5) * CELL, (((k / GRID) | 0) + 0.5) * CELL, along[k]);
            if (Math.abs(g.hw - g.d) < 10 && gapAt(g.s, (g.side * g.d) / g.hw)) { hint = k; exact = brink = true; break; }
          }
        }
        const join = joins !== null && joins.near[ci] === 1;
        if (join) { exact = true; joins.enter(x0 + 2, y0 + 2); }
        for (let j = 0; j < 4; j++) {
          for (let i = 0; i < 4; i++) {
            const x = x0 + i, y = y0 + j, px = x + 0.5, py = y + 0.5;
            let inside = 0, dist = -1, s = 0, curve = 1, lat = 0, onRoad = true;
            if (join) {
              const g = joins.at(px, py);
              dist = g.e; s = g.s; curve = g.curve; inside = dist >= 0 ? 1 : 2; onRoad = g.road >= 0; lat = (g.side * g.d) / g.hw;
            } else if (exact) {
              const g = geom.at(px, py, along[hint]);
              lat = (g.side * g.d) / g.hw;
              dist = g.hw - g.d; s = g.s; curve = g.curve; inside = dist >= 0 ? 1 : 2;
              if (dist >= 0 && dist <= GEOM_ZONE && DRIVABLE.has(cellClass((px + g.nx * (dist + 7)) | 0, (py + g.ny * (dist + 7)) | 0))) dist = 99;
            }
            // Pesi B-spline sulle 9 celle: contorni morbidi tra le superfici.
            const tx = (i + 0.5) / 4 - 0.5, ty = (j + 0.5) / 4 - 0.5;
            const wx0 = 0.5 * (0.5 - tx) ** 2, wx2 = 0.5 * (0.5 + tx) ** 2, wx1 = 1 - wx0 - wx2;
            const wy0 = 0.5 * (0.5 - ty) ** 2, wy2 = 0.5 * (0.5 + ty) ** 2, wy1 = 1 - wy0 - wy2;
            w.fill(0);
            let eSum = 0, eW = 0, group = 0, pit = 0;
            for (let b = -1; b <= 1; b++) {
              const wy = b < 0 ? wy0 : b ? wy2 : wy1;
              for (let a = -1; a <= 1; a++) {
                const k = clamp(cy + b, 0, GRID - 1) * GRID + clamp(cx + a, 0, GRID - 1);
                const q = wy * (a < 0 ? wx0 : a ? wx2 : wx1), isIn = edge[k] > 0;
                if (isPit(cls[k])) pit += q;
                if (isIn) { eSum += edge[k] * q; eW += q; }
                if (inside && isIn !== (inside === 1)) continue;
                w[cls[k]] += q; group += q;
              }
            }
            let best = c, bw = 0;
            if (group > 0) for (let k = 0; k < 12; k++) if (w[k] > bw) { bw = w[k]; best = k; }
            if (brink && inside === 2 && isPit(best)) best = outside(cx, cy);
            if (join && group === 0) best = inside === 2 ? outside(cx, cy) : SURF.ROAD;
            if (exact && inside === 1 && gaps.length && pitNear) {
              if (onRoad && gapAt(join ? joins.out.roadS : s, lat)) { best = pitNear; dist = -99; } else if (isPit(best)) best = c && !isPit(c) ? c : SURF.ROAD;
            }
            let idx;
            if (isPit(best)) {
              const land = exact ? (dist > -7 ? 1 : 0) : 1 - pit;
              idx = best === SURF.WATER && (exact ? land : land > 0.12) ? foam[exact ? (dist > -4 ? 0 : 1) : land > 0.28 ? 0 : 1] : IDX_VOID;
            } else if (exact && inside === 1) idx = trim(best, dist, s, curve, x, y, lit);
            else if (!exact && !byWall && best !== SURF.WALL && eW > 0.5 && hasOut) idx = trim(best, (eSum / eW) * (2 * eW - 1), track.arena ? x + y : along[ci], track.land ? 0 : 1, x, y, lit);
            else {
              idx = matAt(best, x, y, lit);
              if (exact && dist > -2 && !DRIVABLE.has(best)) idx = dark[idx];
            }
            L0[y * WORLD + x] = idx;
          }
        }
      }
    }
    paintMarkings(track, out, { line, white, black, dark, pal, geom });
    paintShadows(track, out, dark);
    return cls;
  };

  const L0 = new Uint8Array(WORLD * WORLD), cls = draw(track, L0);
  const baked = { pal, side, pitFrames, pitAvg, lava, hasVoid: present.has(SURF.VOID), hasWater: present.has(SURF.WATER) };
  const mips = buildMips(L0, pal);
  baked.levels = mips.levels;
  baked.pit = buildPit(pitFrames, pitAvg, pal);
  baked.outside = outsideClass(cls);
  baked.outMips = isPit(baked.outside) ? null : tileMips(mats[baked.outside] || mats[SURF.OFFROAD], pal);
  const fog = parseColor(ground.fog, 0xffe8c8a0);
  pal.buildColormap(fog);
  baked.skids = createSkids(baked.levels, dark);
  /** Ridisegna sul posto le tessere segnate come sono in un'altra versione della pista, riduzioni comprese. */
  baked.redraw = (t, only) => { draw(t, L0, only); mips.refresh(only); };
  baked.finish = () => pal.buildColormap(fog);
  baked.patches = new Map();
  return baked;
}

const TILES = WORLD / 64;             // tessere da 64 unità per lato: il pezzo più piccolo che cambia

/** Tessere in cui due versioni della stessa pista si disegnano diverse, con un giro di margine. */
export function diffTiles(a, b) {
  const hit = new Uint8Array(TILES * TILES), out = new Uint8Array(TILES * TILES);
  for (let k = 0; k < GRID * GRID; k++) if (a.surf[k] !== b.surf[k] || a.edge[k] !== b.edge[k] || a.along[k] !== b.along[k]) hit[((k / GRID) >> 4) * TILES + ((k % GRID) >> 4)] = 1;
  const touch = (x, y, q) => {
    const at = (v) => clamp(Math.floor(v / 64), 0, TILES - 1);
    for (let j = at(y - q); j <= at(y + q); j++) for (let i = at(x - q); i <= at(x + q); i++) hit[j * TILES + i] = 1;
  };
  a.path?.forEach((p, i) => { const q = b.path[i % b.path.length]; if (a.path.length !== b.path.length || Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 0.01) { touch(p.x, p.y, p.hw); touch(q.x, q.y, q.hw); } });
  // Ciò che si dipinge sopra: chi c'è in una sola delle due, o non è identico, si ridisegna.
  const only = (list, other, mark) => { const has = new Set(other.map((o) => JSON.stringify(o))); for (const o of list || []) if (!has.has(JSON.stringify(o))) mark(o); };
  const both = (key, mark) => { only(a[key], b[key] || [], mark); only(b[key], a[key] || [], mark); };
  for (const key of ['pads', 'ramps', 'decals']) both(key, (o) => touch(o.x, o.y, Math.hypot(o.w, o.l) / 2));
  both('scenery', (o) => touch(o.x, o.y, 95));
  both('walls', (w) => { for (let i = 1; i < w.pts.length; i++) { const [ax, ay] = w.pts[i - 1], [bx, by] = w.pts[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 32) || 1; for (let k = 0; k <= n; k++) touch(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, 16); } });
  for (let y = 0; y < TILES; y++) for (let x = 0; x < TILES; x++) {
    if (hit[y * TILES + x]) for (let j = Math.max(0, y - 1); j <= Math.min(TILES - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(TILES - 1, x + 1); i++) out[j * TILES + i] = 1;
  }
  return out;
}

const copyTile = (levels, t, from) => {
  const tx = t % TILES, ty = (t / TILES) | 0, data = from ?? new Uint8Array(5461);
  for (let l = 0, o = 0; l <= 6; l++) {
    const n = 64 >> l, S = levels[l].size, L = levels[l].data;
    for (let y = 0; y < n; y++, o += n) {
      const at = (ty * n + y) * S + tx * n;
      if (from) L.set(data.subarray(o, o + n), at); else data.set(L.subarray(at, at + n), o);
    }
  }
  return data;
};

/**
 * Suolo della prima versione più le tessere delle altre, tutte pronte prima del via: `baked.patches` va da Track a Map(tessera → pixel).
 * `pause`: tra un pezzo e l'altro si lascia respirare la pagina.
 */
export async function bakeStates(states, ground, pause = async () => {}, zones = []) {
  const base = states[0], all = [...new Set(states)], baked = bakeGround(base, ground, { states, zones });
  if (all.length < 2) return baked;
  const only = new Uint8Array(TILES * TILES);
  for (const t of all.slice(1)) diffTiles(base, t).forEach((v, i) => { only[i] |= v; });
  const list = [...only.keys()].filter((i) => only[i]), grab = () => new Map(list.map((i) => [i, copyTile(baked.levels, i)]));
  baked.patches.set(base, grab());
  for (const t of all.slice(1)) {
    await pause();
    baked.redraw(t, only);
    baked.patches.set(t, grab());
  }
  for (const [i, data] of baked.patches.get(base)) copyTile(baked.levels, i, data);
  baked.finish();
  return baked;
}

/** Porta il suolo a un'altra versione un po' per volta: `step(n)` scrive al massimo n tessere, da quelle più vicine ai punti `near`. */
export function createSwitch(baked) {
  let queue = [], tiles = null, shown = null;
  return {
    get busy() { return queue.length > 0; },
    to(track, near = []) {
      const next = baked.patches.get(track);
      if (!next || track === shown) return;
      // Le sgommate vanno tolte prima: cancellate dopo, rimetterebbero i pixel di prima.
      baked.skids.clear(); baked.skids.pause(true);
      shown = track; tiles = next;
      const far = (t) => Math.min(...near.map((c) => (((t % TILES) + 0.5) * 64 - c.x) ** 2 + (((t / TILES) | 0) * 64 + 32 - c.y) ** 2), 1e12);
      queue = [...next.keys()].map((t) => [far(t), t]).sort((a, b) => b[0] - a[0]).map((e) => e[1]);
    },
    step(n = Infinity) {
      while (n-- > 0 && queue.length) { const t = queue.pop(); copyTile(baked.levels, t, tiles.get(t)); }
      if (!queue.length) baked.skids.pause(false);
    },
  };
}

/** Superficie prevalente sul bordo del mondo: oltre la mappa il terreno continua con quella. */
function outsideClass(cls) {
  const n = new Uint32Array(16);
  for (let i = 0; i < GRID; i++) { n[cls[i]]++; n[cls[(GRID - 1) * GRID + i]]++; n[cls[i * GRID]]++; n[cls[i * GRID + GRID - 1]]++; }
  let b = 0;
  for (let i = 1; i < 16; i++) if (n[i] > n[b]) b = i;
  return b === SURF.WALL ? SURF.OFFROAD : b;
}

/** Percorre i pixel di un rettangolo orientato; fn(avanti, laterale, indiceAttuale) → nuovo indice o -1. */
function paintRect({ L0, only }, r, fn) {
  const c = Math.cos(r.ang), s = Math.sin(r.ang), hl = r.l / 2, hw = r.w / 2;
  const ex = Math.abs(c) * hl + Math.abs(s) * hw, ey = Math.abs(s) * hl + Math.abs(c) * hw;
  const x0 = Math.max(0, Math.floor(r.x - ex)), x1 = Math.min(WORLD - 1, Math.ceil(r.x + ex));
  const y0 = Math.max(0, Math.floor(r.y - ey)), y1 = Math.min(WORLD - 1, Math.ceil(r.y + ey));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - r.x, dy = y + 0.5 - r.y, f = dx * c + dy * s, v = -dx * s + dy * c;
      if (f < -hl || f > hl || v < -hw || v > hw) continue;
      if (only && !only[(y >> 6) * TILES + (x >> 6)]) continue;
      const o = y * WORLD + x, i = fn(f, v, L0[o]);
      if (i >= 0) L0[o] = i;
    }
  }
}

function paintMarkings(track, out, { line, white, black, dark, pal, geom }) {
  const p = track.path || [];
  if (geom) {
    // Tacche scure vicino ai bordi dell'asfalto ogni 48 unità: scorrono accanto al kart e fanno sentire la velocità.
    for (let i = 0; i < p.length; i += 3) {
      const a = p[i], nx = -Math.sin(a.ang), ny = Math.cos(a.ang);
      if (track.surf[((a.y / CELL) | 0) * GRID + ((a.x / CELL) | 0)] !== SURF.ROAD) continue;
      for (const side of [-1, 1]) {
        const x = a.x + nx * side * (a.hw - 24), y = a.y + ny * side * (a.hw - 24);
        if (DRIVABLE.has(track.surf[((y / CELL) | 0) * GRID + ((x / CELL) | 0)])) paintRect(out, { x, y, ang: a.ang, w: 5, l: 18 }, (f, v, o) => (o >= CYCLE_BASE || o === IDX_VOID ? -1 : dark[o]));
      }
    }
    // Tratteggio centrale, non sulle superfici speciali.
    for (let i = 0; i < p.length; i++) {
      if (i % 5 > 1) continue;
      const a = p[i], b = p[(i + 1) % p.length];
      if (track.surf[((a.y / CELL) | 0) * GRID + ((a.x / CELL) | 0)] !== SURF.ROAD) continue;
      paintRect(out, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ang: a.ang, w: 4, l: Math.hypot(b.x - a.x, b.y - a.y) + 1 }, (f, v, o) => (o === IDX_VOID ? -1 : line));
    }
  }
  const puddle = pal.add(mix(pal.colors[white], pack(70, 120, 190), 170)), puddleLt = pal.add(pack(190, 222, 240));
  const steel = pal.add(pack(196, 204, 216)), sleeper = pal.add(pack(74, 58, 52));
  for (const d of track.decals || []) {
    const hl = d.l / 2, hw = d.w / 2;
    if (d.kind === 'finish') continue;
    if (d.kind === 'arrow') {
      paintRect(out, d, (f, v, o) => {
        if (o === IDX_VOID) return -1;
        const head = hl * 0.1, a = Math.abs(v);
        return f > head ? (a < hw * (1 - (f - head) / (hl - head)) ? line : -1) : a < hw * 0.36 ? line : -1;
      });
    } else if (d.kind === 'conveyor') {
      paintRect(out, d, (f, v) => {
        if (Math.abs(v) > hw - 3) return ((f / 6) | 0) & 1 ? black : dark[line];
        return CYCLE.conveyor + ((Math.floor((f + Math.abs(v) * 0.5) / 4) % 8) + 8) % 8;
      });
    } else if (d.kind === 'rails') {
      // Traversine sul pietrisco; sull'asfalto restano le due rotaie a raso col solco scuro.
      const c = Math.cos(d.ang), s = Math.sin(d.ang);
      paintRect(out, d, (f, v, o) => {
        if (o >= CYCLE_BASE || o === IDX_VOID) return -1;
        const a = Math.abs(Math.abs(v) - 14), x = d.x + f * c - v * s, y = d.y + f * s + v * c;
        if (a < 1.6) return steel;
        if (a < 3) return dark[o];
        return track.surf[((y / CELL) | 0) * GRID + ((x / CELL) | 0)] === SURF.OFFROAD && (d.s0 + f + hl) % 18 < 7 ? sleeper : -1;
      });
    } else if (d.kind === 'crack') {
      const bend = (f) => Math.sin(f * 0.21 + d.x) * hw * 0.35 + Math.sin(f * 0.53 + d.y) * hw * 0.2;
      paintRect(out, d, (f, v, o) => {
        if (o >= CYCLE_BASE) return -1;
        const k = 1 - Math.abs(f) / hl, a = Math.abs(v - bend(f));
        const branch = Math.abs(v - bend(f) - (f - hl * 0.1) * 0.8) < 1 && f > hl * 0.1 && f < hl * 0.6;
        return a < 2.2 * k || branch ? black : a < 3.4 * k ? dark[o] : -1;
      });
    } else if (d.kind === 'puddle') {
      paintRect(out, d, (f, v, o) => {
        const r = (f / hl) ** 2 + (v / hw) ** 2 + Math.sin(f * 0.3) * 0.08 + Math.sin(v * 0.37) * 0.08;
        if (r > 0.92 || o >= CYCLE_BASE) return -1;
        return r > 0.78 ? dark[o] : (f / hl + 0.3) ** 2 * 6 + (v / hw + 0.25) ** 2 * 3 < 0.5 ? puddleLt : puddle;
      });
    }
  }
  // Traguardo: quattro file di scacchi larghe quanto la strada.
  if (track.finish && !track.arena) {
    const q = 11, f0 = track.finish, w = f0.hw * 2;
    paintRect(out, { x: f0.x, y: f0.y, ang: f0.ang, w, l: q * 4 }, (f, v) => {
      if (Math.abs(f) > q * 2 - 1.5) return black;
      return (Math.floor(f / q) + Math.floor(v / q)) & 1 ? white : black;
    });
  }
  // Galloni con la punta verso il senso di marcia: ai lati la stessa fascia sta più indietro che al centro.
  const chevron = (list, base, size) => {
    for (const r of list) {
      paintRect(out, r, (f, v) => {
        const a = Math.abs(v), rim = Math.min(r.w / 2 - a, r.l / 2 - Math.abs(f));
        if (rim < 2) return black;
        if (rim < 4) return white;
        return base + ((Math.floor((f + a * 0.8) / size) % 8) + 8) % 8;
      });
    }
  };
  chevron(track.pads || [], CYCLE.boost, 4);
  chevron((track.ramps || []).filter((r) => r.kind !== 'glide'), CYCLE.ramp, 5);
  chevron((track.ramps || []).filter((r) => r.kind === 'glide'), CYCLE.glide, 5);
}

/** Ombre fisse: sole da nord-ovest, ellissi sotto gli oggetti e fascia dietro le pareti. */
function paintShadows(track, { L0, only }, dark) {
  const done = new Uint8Array((WORLD * WORLD) >> 3);   // un bit per unità: ogni punto si scurisce una volta sola
  const darken = (x, y) => {
    if (x < 0 || y < 0 || x >= WORLD || y >= WORLD || (only && !only[(y >> 6) * TILES + (x >> 6)])) return;
    const o = y * WORLD + x;
    if (L0[o] >= CYCLE_BASE || done[o >> 3] & (1 << (o & 7))) return;
    done[o >> 3] |= 1 << (o & 7);
    L0[o] = dark[L0[o]];
  };
  for (const s of track.scenery || []) {
    if (['fiore', 'conchiglia', 'arco', 'pianeta', 'stellina', 'anello', 'satellite', 'isolotto', 'relitto'].includes(s.kind)) continue;
    const r = Math.min(70, Math.max(7, s.r ? s.r * 1.2 : 10 * Math.min(2, s.scale || 1))), rx = r * 1.25;
    for (let y = -r; y <= r; y++) for (let x = -rx; x <= rx; x++) if ((x / rx) ** 2 + (y / r) ** 2 < 1) darken((s.x + x + 5) | 0, (s.y + y + 4) | 0);
  }
  for (const wl of track.walls || []) {
    for (let i = 1; i < wl.pts.length; i++) {
      const [ax, ay] = wl.pts[i - 1], [bx, by] = wl.pts[i], len = Math.hypot(bx - ax, by - ay), n = Math.ceil(len);
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / (n || 1), y = ay + ((by - ay) * k) / (n || 1);
        for (let t = 0; t < 13; t++) darken((x + t) | 0, (y + t * 0.8) | 0);
      }
    }
  }
}

/** Media 2×2 sugli indici, riquantizzata; i colori animati si propagano a campione, i pozzi a maggioranza. */
function buildMips(L0, pal) {
  const levels = [{ size: WORLD, bits: 12, data: L0 }];
  const { colors } = pal;
  let known = pal.n;
  const cycAvg = pal.cycles.map((c) => pal.add(average(Uint32Array.from(c.colors))));
  for (let l = 1; l <= 6; l++) levels.push({ size: WORLD >> l, bits: 12 - l, data: new Uint8Array((WORLD >> l) ** 2) });
  /** Rifà il livello l nel rettangolo dato, in unità di quel livello. */
  const reduce = (l, x0, y0, x1, y1) => {
    const src = levels[l - 1].data, S = levels[l - 1].size, N = S >> 1, out = levels[l].data;
    for (let y = y0; y < y1; y++) {
      let i = y * 2 * S + x0 * 2, o = y * N + x0;
      for (let x = x0; x < x1; x++, i += 2, o++) {
        const a = src[i], b = src[i + 1], c = src[i + S], d = src[i + S + 1];
        if (a === b && a === c && a === d) { out[o] = a < CYCLE_BASE || a === IDX_VOID || l < 3 ? a : a < CYCLE_END ? cycAvg[(a - CYCLE_BASE) >> 3] : a; continue; }
        const v = (a === 255) + (b === 255) + (c === 255) + (d === 255);
        if (v >= 2) { out[o] = IDX_VOID; continue; }
        const cy = a >= CYCLE_BASE && a < 255 ? a : b >= CYCLE_BASE && b < 255 ? b : c >= CYCLE_BASE && c < 255 ? c : d >= CYCLE_BASE && d < 255 ? d : 0;
        if (cy) { out[o] = l < 3 ? cy : cycAvg[(cy - CYCLE_BASE) >> 3]; continue; }
        const A = a === 255 ? b : a, B = b === 255 ? a : b, C = c === 255 ? d : c, D = d === 255 ? c : d;
        const p = colors[A], q = colors[B], r = colors[C], s = colors[D];
        const rb = ((p & 0xff00ff) + (q & 0xff00ff) + (r & 0xff00ff) + (s & 0xff00ff)) / 4;
        const g = ((p & 0xff00) + (q & 0xff00) + (r & 0xff00) + (s & 0xff00)) / 4;
        const col = (0xff000000 | (rb & 0xff00ff) | (g & 0xff00)) >>> 0;
        // I primi due livelli arricchiscono la tavolozza finché c'è posto, poi si usa il colore più vicino.
        const near = pal.nearest(col);
        out[o] = pal.n < CYCLE_BASE && far(colors[near], col) ? pal.add(col) : near;
      }
    }
  };
  const shades = () => { for (let i = known; i < pal.n; i++) pal.dark[i] = pal.nearest(shade(colors[i], 0.68)); known = pal.n; };
  for (let l = 1; l <= 6; l++) reduce(l, 0, 0, WORLD >> l, WORLD >> l);
  shades();
  return {
    levels,
    refresh(only) {
      for (let l = 1; l <= 6; l++) { const n = 64 >> l; for (let t = 0; t < only.length; t++) if (only[t]) { const x = (t % TILES) * n, y = ((t / TILES) | 0) * n; reduce(l, x, y, x + n, y + n); } }
      shades();
    },
  };
}
const far = (a, b) => Math.abs((a & 255) - (b & 255)) + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) + Math.abs(((a >> 16) & 255) - ((b >> 16) & 255)) > 26;

/** Riduzioni di una mattonella quadrata di indici, 64×64 o più grande (potenza di due). */
function tileMips(tile, pal) {
  const bits = Math.log2(tile.length) / 2, size = 1 << bits;
  let cur = { w: size, h: size, px: Uint32Array.from(tile, (i) => pal.colors[i]) };
  const out = [{ bits, data: tile }];
  for (let b = bits - 1; b >= 0; b--) { cur = halve(cur.px, cur.w, cur.h); out.push({ bits: b, data: Uint8Array.from(cur.px, (c) => pal.nearest(c)) }); }
  return out;
}

/** Fotogrammi del vuoto o dell'acqua, con riduzioni. */
function buildPit(frames, avg, pal) {
  const src = frames.length ? frames : [new Uint32Array(4096).fill(avg)];
  return src.map((px) => {
    const idx = new Uint8Array(px.length), known = new Map();
    for (let i = 0; i < px.length; i++) { let v = known.get(px[i]); if (v === undefined) known.set(px[i], v = pal.nearest(px[i])); idx[i] = v; }
    return tileMips(idx, pal);
  });
}

/** Segni di gomme e bruciature scritti nella mappa e cancellati in ordine quando il registro è pieno. */
function createSkids(levels, dark) {
  const CAP = 60000, addr = new Uint32Array(CAP), old = new Uint8Array(CAP), lvl = new Uint8Array(CAP);
  const marked = [new Set(), new Set()];
  let head = 0, count = 0, paused = false;
  const undo = (k) => { levels[lvl[k]].data[addr[k]] = old[k]; marked[lvl[k]].delete(addr[k]); };
  const put = (l, a) => {
    const L = levels[l].data, v = L[a];
    if (v >= CYCLE_BASE || dark[v] === v || marked[l].has(a)) return;
    if (count === CAP) undo(head); else count++;
    addr[head] = a; old[head] = v; lvl[head] = l;
    marked[l].add(a);
    L[a] = dark[v];
    head = (head + 1) % CAP;
  };
  return {
    /** Mentre il suolo cambia non si scrive: i segni finirebbero su tessere che stanno per essere sostituite. */
    pause(on) { paused = on; },
    stamp(x, y, r, density = 1) {
      if (paused) return;
      for (let l = 0; l < 2; l++) {
        const S = levels[l].size, cx = x / (1 << l), cy = y / (1 << l), q = Math.max(0.6, r / (1 << l)), n = Math.ceil(q);
        for (let j = -n; j <= n; j++) {
          for (let i = -n; i <= n; i++) {
            const px = Math.floor(cx + i), py = Math.floor(cy + j);
            if (i * i + j * j > q * q || px < 0 || py < 0 || px >= S || py >= S) continue;
            if (density < 1 && ((px * 7 + py * 13) & 15) / 16 >= density) continue;
            put(l, py * S + px);
          }
        }
      }
    },
    clear() {
      for (let k = 0; k < count; k++) undo((head - 1 - k + CAP * 2) % CAP);
      head = count = 0;
    },
  };
}
