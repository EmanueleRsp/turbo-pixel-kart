// Ciò che i bot sanno della pista, preparato una volta: la strada e ogni scorciatoia diventano un "binario"
// a passo costante con mezzeria, normali, traiettoria, fascia percorribile e oggetti già proiettati sopra.
import { CELL, GRAVITY, GRID, PACE, SURF, WORLD, isFast } from '../../constants.js';
import { angleDiff, clamp } from '../../math.js';
import { hazardState } from '../../track/index.js';
import { nearestSeg } from '../progress.js';

const STEP = 16;
const GOOD = new Set([SURF.ROAD, SURF.BOOST, SURF.RAMP, SURF.GLIDE, SURF.ICE, SURF.ANTIGRAV]);
const SLOW = new Set([...GOOD, SURF.SHALLOW]);
const ANY = new Set([...SLOW, SURF.MUD, SURF.OFFROAD]);
const SIDE_MARGIN = 20;      // distanza minima dal bordo quando di là c'è solo erba o un muro
const DROP_MARGIN = 34;      // e quando di là si cade
const DROP_REACH = 44;
const STRAIGHT = 1 / 620;    // sotto questa curvatura non si parla di curva
const EASE = 0.34;           // spostamento laterale ammesso per unità di strada quando la fascia si stringe
const LEAD = 13, LEAD_FAST = 18; // a 200cc la scorciatoia si imbocca da più lontano
export const TAIL = 16;  // campioni di strada attaccati prima e dopo una scorciatoia, per imboccarla e uscirne in curva dolce
const RUN_UP = 300, LEAP_MARGIN = 58;
const ARC_GAP = 5;           // campioni di dritto tollerati dentro la stessa curva

export const surfAtXY = (track, x, y) => (x >= 0 && y >= 0 && x < WORLD && y < WORLD ? track.surf[((y / CELL) | 0) * GRID + ((x / CELL) | 0)] : SURF.VOID);
export const deadly = (s) => s === SURF.VOID || s === SURF.WATER;
const mod = (a, n) => ((a % n) + n) % n;

function makeRail(pts, closed) {
  const n = pts.length, r = {
    n, closed, step: STEP, x: new Float64Array(n), y: new Float64Array(n), nx: new Float64Array(n), ny: new Float64Array(n),
    dl: new Float64Array(n), lo: new Float64Array(n), hi: new Float64Array(n), drop: new Uint8Array(n), curv: new Float64Array(n),
    arc: new Float64Array(n), arcLen: new Uint16Array(n), pickups: [], movers: [],
  };
  for (let i = 0; i < n; i++) {
    const a = pts[closed ? mod(i - 1, n) : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    r.x[i] = pts[i][0]; r.y[i] = pts[i][1];
    r.nx[i] = -(b[1] - a[1]) / l; r.ny[i] = (b[0] - a[0]) / l;
  }
  return r;
}

/** Fascia laterale percorribile attorno alla traiettoria, più stretta dove oltre il bordo si cade. */
function scanCorridor(track, r, i, hw, solids, inGap, fast) {
  if (inGap) { r.lo[i] = -hw + 40; r.hi[i] = hw - 40; return; }
  const at = (d) => surfAtXY(track, r.x[i] + r.nx[i] * d, r.y[i] + r.ny[i] * d), base = at(r.dl[i]);
  const ok = GOOD.has(base) ? GOOD : SLOW.has(base) ? SLOW : ANY;
  const near = solids.filter((o) => (o.x - r.x[i]) ** 2 + (o.y - r.y[i]) ** 2 < (hw + o.r + 60) ** 2);
  const free = (d) => ok.has(at(d)) && near.every((o) => (o.x - r.x[i] - r.nx[i] * d) ** 2 + (o.y - r.y[i] - r.ny[i] * d) ** 2 > (o.r + 16) ** 2);
  // A 200cc il margine dal vuoto vale anche se la traiettoria rasenta un buco, e si parte da dove la strada c'è.
  let from = r.dl[i];
  if (fast) for (let d = 4; !free(from) && d < hw; d += 4) for (const s of [1, -1]) if (Math.abs(r.dl[i] + s * d) <= hw && free(r.dl[i] + s * d)) from = r.dl[i] + s * d;
  const scan = (dir) => {
    let d = 0;
    while (Math.abs(from + dir * (d + 4)) <= hw && free(from + dir * (d + 4))) d += 4;
    let drop = false;
    for (let e = 4; e <= DROP_REACH && !drop; e += 4) {
      const s = at(from + dir * (d + e));
      if (s === SURF.WALL) break;
      drop = deadly(s);
    }
    if (drop) r.drop[i] = 1;
    return Math.max(fast && drop ? -Infinity : 0, d - (drop ? DROP_MARGIN : SIDE_MARGIN));
  };
  r.lo[i] = from - scan(-1); r.hi[i] = from + scan(1);
}

/** I restringimenti (buchi, ostacoli) si preparano da lontano: il limite rientra poco alla volta, mai di scatto. */
function easeCorridor(r) {
  for (const [lim, s] of [[r.lo, 1], [r.hi, -1]]) {
    for (const dir of [1, -1]) for (let q = 0; q < 2 * r.n; q++) {
      const i = dir > 0 ? q % r.n : r.n - 1 - (q % r.n), j = i - dir;
      if (!r.closed && (j < 0 || j >= r.n)) continue;
      const from = lim[mod(j, r.n)] - s * EASE * r.step;
      if ((from - lim[i]) * s > 0) lim[i] = from;
    }
  }
  for (let i = 0; i < r.n; i++) if (r.lo[i] > r.hi[i]) r.lo[i] = r.hi[i] = (r.lo[i] + r.hi[i]) / 2;
}

/** Curvatura della traiettoria e, per ogni campione, quanto resta della curva in cui ci si trova. */
function measureTurns(r) {
  const { n, closed } = r, idx = (i) => (closed ? mod(i, n) : clamp(i, 0, n - 1));
  const px = (i) => r.x[i] + r.nx[i] * r.dl[i], py = (i) => r.y[i] + r.ny[i] * r.dl[i];
  const head = (i) => { const a = idx(i - 2), b = idx(i + 2); return Math.atan2(py(b) - py(a), px(b) - px(a)); };
  for (let i = 0; i < n; i++) r.curv[i] = angleDiff(head(idx(i + 3)), head(idx(i - 3))) / (6 * STEP);
  const rounds = closed ? 2 : 1;
  let ang = 0, len = 0, idle = 0;
  for (let q = rounds * n - 1; q >= 0; q--) {
    const i = q % n, c = r.curv[i];
    if (Math.abs(c) >= STRAIGHT && c * ang >= 0) { ang += c * STEP; len++; idle = 0; }
    else if (Math.abs(c) >= STRAIGHT) { ang = c * STEP; len = 1; idle = 0; }
    else if (ang && ++idle <= ARC_GAP) len++;
    else { ang = 0; len = 0; }
    r.arc[i] = ang; r.arcLen[i] = len;
  }
}

/** Campione più vicino e scostamento laterale; `from` limita la ricerca a un intorno. */
export function projectOn(r, x, y, from = -1, back = 6, ahead = 12) {
  let best = 0, bd = Infinity;
  const a = from < 0 ? 0 : from - back, b = from < 0 ? r.n - 1 : from + ahead;
  for (let j = a; j <= b; j++) {
    const i = r.closed ? mod(j, r.n) : j;
    if (i < 0 || i >= r.n) continue;
    const d = (r.x[i] - x) ** 2 + (r.y[i] - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
export const lateral = (r, i, x, y) => (x - r.x[i]) * r.nx[i] + (y - r.y[i]) * r.ny[i];
/** Unità di strada da `a` a `b` lungo il binario, con segno. */
export function along(r, a, b) {
  let d = b - a;
  if (r.closed) { if (d > r.n / 2) d -= r.n; else if (d < -r.n / 2) d += r.n; }
  return d * r.step;
}

function placePickups(track, r, hwOf) {
  const add = (kind, list, reach) => list.forEach((o, id) => {
    const i = projectOn(r, o.x, o.y), d = lateral(r, i, o.x, o.y);
    if (kind !== 'solid' && (d < r.lo[i] - 12 || d > r.hi[i] + 12)) return; // fuori dalla fascia sicura: non vale il rischio
    if (Math.hypot(o.x - r.x[i], o.y - r.y[i]) > hwOf(i) + reach) return;
    r.pickups.push({ kind, id, i, d, half: o.w ? o.w / 2 : o.r || 0, glide: o.kind === 'glide' });
  });
  add('solid', (track.scenery || []).filter((o) => o.solid), 0);
  add('box', track.boxes, 0); add('coin', track.coins, 0); add('pad', track.pads, 0); add('ramp', track.ramps, 0);
}

/** Tratto di binario che ogni ostacolo mobile può occupare: fuori da lì il bot non lo guarda nemmeno. */
function placeMovers(track, r, hwOf) {
  for (const h of track.hazards || []) {
    const seen = [], T = h.period || 600;
    for (let q = 0; q < 48; q++) {
      const st = hazardState(h, (T * q) / 48), i = projectOn(r, st.x, st.y);
      if (Math.hypot(st.x - r.x[i], st.y - r.y[i]) < hwOf(i) + h.r + 14) seen.push(i);
    }
    if (!seen.length) continue;
    const first = seen[0], rel = seen.map((i) => along(r, first, i));
    r.movers.push({ h, i: first, from: Math.min(...rel) - 40, to: Math.max(...rel) + 40 });
  }
}

/** Quanto oltre il vuoto si può mirare restando sulla strada lungo la retta che parte dalla rampa. */
function pastLanding(r, path, g, length) {
  const idx = (s) => Math.round(mod(s, length) / r.step) % r.n, on = (i) => [r.x[i] + r.nx[i] * r.dl[i], r.y[i] + r.ny[i] * r.dl[i]];
  const a = on(idx(g.sRamp));
  for (let far = 230; far > 70; far -= 20) {
    const b = on(idx(g.s0 + g.len + far));
    let ok = true;
    for (let t = 0; t <= 1 && ok; t += 0.05) {
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, i = projectOn(r, x, y, idx(g.sRamp), 4, 60);
      ok = Math.abs(lateral(r, i, x, y)) < path[i].hw - 38;
    }
    if (ok) return far;
  }
  return 70;
}

/** Quanto si può volare da una rampa restando sulla strada: oltre, si atterra fuori. Solo a 200cc, dove i salti si allungano. */
function measureLeaps(track, r) {
  for (const o of r.pickups) {
    if (o.kind !== 'ramp' || o.glide) continue;
    const { x, y, ang, power } = track.ramps[o.id];
    o.air = (2 * power) / PACE / GRAVITY; o.far = 200; // secondi in aria, unità di volo
    for (let i = o.i; o.far < 480; o.far += 20) {
      const px = x + Math.cos(ang) * o.far, py = y + Math.sin(ang) * o.far;
      i = projectOn(r, px, py, i, 0, 40);
      const d = lateral(r, i, px, py);
      if (d < r.lo[i] + 10 || d > r.hi[i] - 10) break;
    }
  }
}

const plain = new WeakMap(), quick = new WeakMap();
/** Binari della pista: `rails[0]` è la strada, gli altri le scorciatoie nell'ordine di track.shortcuts. A 200cc margini e salti si misurano apposta. */
export function courseOf(track, cc = 0) {
  const courses = isFast(cc) ? quick : plain;
  let c = courses.get(track);
  if (!c) courses.set(track, c = build(track, isFast(cc)));
  return c;
}

function build(track, fast) {
  const { path, line, length } = track, n = path.length, solids = (track.scenery || []).filter((o) => o.solid);
  const main = makeRail(path.map((p) => [p.x, p.y]), true);
  main.step = length / n;
  const inGap = (s) => (track.gaps || []).some((g) => !g.bypass && mod(s - g.s0 + 12, length) <= g.len + 24);
  for (let i = 0; i < n; i++) main.dl[i] = lateral(main, i, line[i].x, line[i].y);
  for (let i = 0; i < n; i++) scanCorridor(track, main, i, path[i].hw, solids, inGap(path[i].s), fast);
  for (const g of track.gaps || []) if (!g.bypass) for (let i = 0; i < n; i++) {
    // Attorno ai salti ci si tiene lontani dai fianchi: in aria non si corregge.
    const d = mod(path[i].s - g.sRamp + 200, length), room = Math.max(24, path[i].hw - LEAP_MARGIN);
    if (d > 200 + mod(g.s0 - g.sRamp, length) + g.len + 200) continue;
    main.drop[i] = 1;
    main.lo[i] = clamp(main.lo[i], -room, room); main.hi[i] = clamp(main.hi[i], -room, room);
  }
  easeCorridor(main);
  measureTurns(main);
  // In salto si va dritti: già prima della rampa si punta oltre l'atterraggio, o si finisce all'esterno della curva dopo.
  main.leap = new Float64Array(n);
  for (const g of track.gaps || []) {
    if (g.bypass || g.kind === 'glide') continue;
    const land = mod(g.s0 - g.sRamp, length) + g.len + pastLanding(main, path, g, length);
    for (let i = 0; i < n; i++) { const d = mod(path[i].s - g.sRamp + RUN_UP, length); if (d < RUN_UP + land - 60) main.leap[i] = RUN_UP + land - d; }
  }
  placePickups(track, main, (i) => path[i].hw);
  placeMovers(track, main, (i) => path[i].hw);

  const cuts = (track.shortcuts || []).map((sc) => {
    const inI = nearestSeg(track, ...sc.pts[0]), outI = nearestSeg(track, ...sc.pts[sc.pts.length - 1]), before = fast ? LEAD_FAST : LEAD;
    const onLine = (i) => { const p = line[mod(i, n)]; return [p.x, p.y]; };
    const lead = Array.from({ length: 6 }, (_, q) => onLine(inI - before + q)), tail = Array.from({ length: 7 }, (_, q) => onLine(outI + TAIL - 6 + q));
    const inner = sc.pts.slice(1, -1), pts = soften(resample([...lead, ...inner, ...tail])), r = makeRail(pts, false), m = r.n;
    const inside = (i) => i > before && i < m - TAIL, hwOf = (i) => (inside(i) ? sc.hw : 100);
    for (let i = 0; i < m; i++) scanCorridor(track, r, i, hwOf(i), solids, false, fast);
    easeCorridor(r);
    measureTurns(r);
    placePickups(track, r, hwOf);
    placeMovers(track, r, hwOf);
    // Dove finisce l'asfalto: è lì che va acceso il turbo.
    let soft = 0;
    while (soft < m - 1 && GOOD.has(surfAtXY(track, r.x[soft], r.y[soft]))) soft++;
    return Object.assign(r, { needsBoost: !!sc.needsBoost, hw: sc.hw, lead: before, inI, outI, inD: lateral(main, inI, ...sc.pts[0]), soft });
  });
  if (fast) for (const r of [main, ...cuts]) measureLeaps(track, r);
  return { rails: [main, ...cuts], lap: length };
}

function resample(pts) {
  const out = [[...pts[0]]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay);
    for (let d = STEP - carry; d <= l; d += STEP) out.push([ax + ((bx - ax) * d) / l, ay + ((by - ay) * d) / l]);
    carry = (carry + l) % STEP;
  }
  return out;
}

/** Media mobile sui punti: arrotonda gli innesti senza spostare i tratti già dolci. */
function soften(pts) {
  for (let pass = 0; pass < 3; pass++) {
    pts = pts.map((p, i) => {
      const w = Math.min(4, i, pts.length - 1 - i);
      let x = 0, y = 0;
      for (let q = -w; q <= w; q++) { x += pts[i + q][0]; y += pts[i + q][1]; }
      return [x / (2 * w + 1), y / (2 * w + 1)];
    });
  }
  return pts;
}
