// Pista sintetica, comandi e pilota automatico di prova per i test della simulazione.
import { IO } from '../own.js';
import { CELL, GRID, SURF, KART_R } from '../../shared/constants.js';
import { angleDiff, clamp } from '../../shared/math.js';
import { createRace } from '../../shared/sim/race.js';

const cell = (x, y) => Math.floor(y / CELL) * GRID + Math.floor(x / CELL);
export const ctl = (o = {}) => ({ steer: 0, accel: false, brake: false, drift: false, item: false, look: false, aim: 0, ...o });
export const GAS = ctl({ accel: true });

/** Rettangolo orientato dipinto sulla griglia. */
export function paintRect(track, { x, y, ang, w, l }, surf) {
  const c = Math.cos(ang), s = Math.sin(ang), R = Math.hypot(w, l) / 2;
  for (let py = y - R; py <= y + R; py += CELL / 2) for (let px = x - R; px <= x + R; px += CELL / 2) {
    const dx = px - x, dy = py - y;
    if (Math.abs(dx * c + dy * s) <= l / 2 && Math.abs(dy * c - dx * s) <= w / 2) track.surf[cell(px, py)] = surf;
  }
}
export function paintSegment(track, x0, y0, x1, y1, half, surf) {
  const l = Math.hypot(x1 - x0, y1 - y0);
  paintRect(track, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, ang: Math.atan2(y1 - y0, x1 - x0), w: half * 2, l: l + half * 2 }, surf);
}

/** Pista ad anello da una funzione t∈[0,1) → [x,y]. `base`: superficie attorno alla strada, `wall`: muro continuo oltre il bordo. */
export function loopTrack(curve, { hw = 90, base = SURF.OFFROAD, wall = 0, laps = 3 } = {}) {
  const N = 4000, fine = Array.from({ length: N }, (_, i) => curve(i / N)), cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + Math.hypot(fine[i % N][0] - fine[i - 1][0], fine[i % N][1] - fine[i - 1][1]));
  const length = cum[N], n = Math.round(length / 16), path = [];
  for (let i = 0, j = 0; i < n; i++) {
    const s = (i * length) / n;
    while (cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j]), a = fine[j], b = fine[(j + 1) % N];
    path.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, ang: 0, hw, s });
  }
  path.forEach((p, i) => { const a = path[(i + n - 1) % n], b = path[(i + 1) % n]; p.ang = Math.atan2(b.y - a.y, b.x - a.x); });
  const surf = new Uint8Array(GRID * GRID).fill(base), edge = new Uint8Array(GRID * GRID), along = new Uint16Array(GRID * GRID), dist = new Float32Array(GRID * GRID).fill(1e9);
  const reach = hw + (wall ? wall + 16 : 0);
  for (const p of path) {
    for (let r = Math.floor((p.y - reach) / CELL); r <= (p.y + reach) / CELL; r++) for (let c = Math.floor((p.x - reach) / CELL); c <= (p.x + reach) / CELL; c++) {
      if (r < 0 || c < 0 || r >= GRID || c >= GRID) continue;
      const i = r * GRID + c, d = Math.hypot((c + 0.5) * CELL - p.x, (r + 0.5) * CELL - p.y);
      if (d < dist[i]) { dist[i] = d; along[i] = p.s; }
    }
  }
  for (let i = 0; i < surf.length; i++) {
    if (dist[i] <= hw) { surf[i] = SURF.ROAD; edge[i] = Math.max(1, Math.floor(hw - dist[i])); }
    else if (wall && dist[i] > hw + wall && dist[i] <= reach) surf[i] = SURF.WALL;
  }
  const starts = Array.from({ length: 12 }, (_, i) => {
    const p = path[n - 4 - Math.round(i * 2.5)], side = i % 2 ? 34 : -34;
    return { x: p.x - Math.sin(p.ang) * side, y: p.y + Math.cos(p.ang) * side, ang: p.ang };
  });
  return {
    id: 'sintetica', name: 'Sintetica', theme: 'prato', laps, mirror: false, arena: false, length, surf, edge, along, path,
    line: path.map((p) => ({ x: p.x, y: p.y, speed: 1 })), starts, finish: { ...path[0] },
    walls: [], boxes: [], coins: [], pads: [], ramps: [], decals: [], scenery: [], hazards: [], shortcuts: [], nodes: [],
    respawnAt: (s) => { const p = path[Math.round((s / length) * n) % n]; return { x: p.x, y: p.y, ang: p.ang }; },
  };
}
export const oval = (rx, ry) => (t) => [2048 + rx * Math.cos(t * 2 * Math.PI), 2048 + ry * Math.sin(t * 2 * Math.PI)];
/** Stadio: due rettilinei lunghi `l` e due mezzi cerchi di raggio `r`. */
export const stadium = (l, r) => (t) => {
  const P = 2 * l + 2 * Math.PI * r;
  let s = t * P;
  if (s < l) return [2048 - l / 2 + s, 2048 - r];
  s -= l;
  if (s < Math.PI * r) { const a = -Math.PI / 2 + s / r; return [2048 + l / 2 + r * Math.cos(a), 2048 + r * Math.sin(a)]; }
  s -= Math.PI * r;
  if (s < l) return [2048 + l / 2 - s, 2048 + r];
  s -= l;
  const a = Math.PI / 2 + s / r;
  return [2048 - l / 2 + r * Math.cos(a), 2048 + r * Math.sin(a)];
};

export const player = (i, o = {}) => ({ id: 'p' + i, name: 'P' + i, char: IO, body: 'classico', bot: false, ...o });
export function makeRace(track, { n = 1, players, ...config } = {}) {
  return createRace({ trackId: track.id, mode: 'race', cc: 150, seed: 7, items: false, players: players ?? Array.from({ length: n }, (_, i) => player(i)), ...config }, { track });
}
/** Porta la gara al via. */
export function toGo(race, input = null) {
  while (race.phase === 'countdown') { if (input) race.karts.forEach((k) => race.setInput(k.idx, input)); race.step(); }
  return race;
}
/** Mette il kart in un punto con una velocità in avanti. */
export function place(k, x, y, ang, v = 0) {
  Object.assign(k, { x, y, ang, z: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vz: 0, speed: v, onGround: true });
  return k;
}

/** Pilota di prova: insegue la traiettoria, frena dove serve e, se `drift`, derapa nelle curve. `care`: se in derapata va largo alza il gas e frena. */
export function pilot(race, k, { drift = true, care = false } = {}) {
  const { line, path, length } = race.track, n = line.length, step = length / n, v = Math.max(80, k.speed);
  const at = (d) => line[(k.seg + Math.round(d / step)) % n];
  const p = at(60 + v * 0.32), want = angleDiff(Math.atan2(p.y - k.y, p.x - k.x), k.ang);
  const bend = angleDiff(path[(k.seg + Math.round((v * 0.75) / step)) % n].ang, path[(k.seg + 2) % n].ang);
  let hold = false, steer = clamp(want * 3.2, -1, 1);
  if (drift && k.drift) {
    hold = Math.abs(bend) > 0.12 || (k.driftLv === 0 && bend * k.drift > 0);
    if (want * k.drift < -0.35) hold = false;
    steer = clamp(want * 3 - k.drift * 0.35, -1, 1);
  } else if (drift && Math.abs(bend) > 0.42 && want * bend > 0 && k.speed > 170) { hold = true; steer = Math.sign(bend) * Math.max(0.5, Math.abs(steer)); }
  if (k.hopT > 0 && !k.drift) hold = drift;
  const fast = k.speed > 435 * at(v * 0.5).speed ** 1.2 && Math.abs(want) > 0.3, wide = care && k.drift !== 0 && want * k.drift > 0.3;
  return ctl({ accel: !fast && !wide, brake: (fast && Math.abs(want) > 0.7) || (wide && want * k.drift > 0.5), drift: hold, steer });
}

/** Quanto il cerchio del kart entra nei muri (0 = libero). */
export function wallDepth(track, k) {
  const R = k.shrinkT > 0 ? KART_R * 0.65 : KART_R;
  let near = R;
  for (let r = Math.floor((k.y - R) / CELL); r <= (k.y + R) / CELL; r++) for (let c = Math.floor((k.x - R) / CELL); c <= (k.x + R) / CELL; c++) {
    if (track.surf[r * GRID + c] !== SURF.WALL) continue;
    const dx = clamp(k.x, c * CELL, (c + 1) * CELL) - k.x, dy = clamp(k.y, r * CELL, (r + 1) * CELL) - k.y;
    near = Math.min(near, Math.hypot(dx, dy));
  }
  return R - near;
}

/** Piazzale: tutto asfalto, senza percorso. Per misurare raggi, salti e urti. */
export function openField(surf = SURF.ROAD) {
  const starts = Array.from({ length: 12 }, (_, i) => ({ x: 1400 + (i % 4) * 120, y: 1800 + Math.floor(i / 4) * 120, ang: 0 }));
  return {
    id: 'piazzale', name: 'Piazzale', theme: 'prato', laps: 0, mirror: false, arena: true, length: 0, surf: new Uint8Array(GRID * GRID).fill(surf),
    edge: new Uint8Array(GRID * GRID).fill(200), along: new Uint16Array(GRID * GRID), path: [], line: [], starts, finish: null,
    walls: [], boxes: [], coins: [], pads: [], ramps: [], decals: [], scenery: [], hazards: [], shortcuts: [], nodes: [],
    respawnAt: (s, x, y) => starts.reduce((a, b) => ((b.x - x) ** 2 + (b.y - y) ** 2 < (a.x - x) ** 2 + (a.y - y) ** 2 ? b : a)),
  };
}
