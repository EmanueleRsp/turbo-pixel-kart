// Pista sintetica a stadio e gara minima: provano gli oggetti senza dipendere dalle piste vere né da race.js.
import { IO } from '../own.js';
import { CELL, GRID, MODE, NO_INPUT, PHASE, SURF } from '../../shared/constants.js';
import { Rng } from '../../shared/math.js';
import { createKart, stepKart } from '../../shared/sim/kart.js';
import { rankKarts, updateLap } from '../../shared/sim/progress.js';
import { initItems, stepItems } from '../../shared/sim/items.js';

const X0 = 1000, X1 = 3000, CY = 1500, R = 500, HW = 90;
const cache = new Map();

/** outside: 'grass' | 'wall' | 'void'. gap: buca nel rettilineo di sotto, tra x=1700 e x=1900. */
export function stadium({ outside = 'wall', gap = false } = {}) {
  const key = outside + gap;
  if (cache.has(key)) return cache.get(key);
  const surf = new Uint8Array(GRID * GRID), edge = new Uint8Array(GRID * GRID);
  for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
    const x = (c + 0.5) * CELL, y = (r + 0.5) * CELL;
    const d = x >= X0 && x <= X1 ? Math.abs(Math.abs(y - CY) - R) : Math.abs(Math.hypot(x - (x < X0 ? X0 : X1), y - CY) - R);
    let s = SURF.OFFROAD;
    if (d <= HW) { s = SURF.ROAD; edge[r * GRID + c] = Math.min(255, HW - d); }
    else if (outside === 'void') s = SURF.VOID;
    else if (outside === 'wall' && d > HW + 10 && d < HW + 24) s = SURF.WALL;
    if (gap && d <= HW && y > CY && x > 1700 && x < 1900) { s = SURF.VOID; edge[r * GRID + c] = 0; }
    surf[r * GRID + c] = s;
  }
  const length = 2 * (X1 - X0) + 2 * Math.PI * R, n = Math.round(length / 16), path = [];
  for (let i = 0; i < n; i++) {
    const s = (i / n) * length;
    // In alto verso +x, poi curva a destra (y cresce), in basso verso -x.
    let q = s, p;
    if (q < X1 - X0) p = { x: X0 + q, y: CY - R, ang: 0 };
    else if ((q -= X1 - X0) < Math.PI * R) { const a = q / R; p = { x: X1 + Math.sin(a) * R, y: CY - Math.cos(a) * R, ang: a }; }
    else if ((q -= Math.PI * R) < X1 - X0) p = { x: X1 - q, y: CY + R, ang: Math.PI };
    else { q -= X1 - X0; const a = q / R; p = { x: X0 - Math.sin(a) * R, y: CY + Math.cos(a) * R, ang: a - Math.PI }; }
    path.push({ ...p, hw: HW, s });
  }
  const starts = Array.from({ length: 12 }, (_, i) => ({ x: 2000 - i * 60, y: CY - R + (i % 2 ? 30 : -30), ang: 0 }));
  const track = {
    id: 'stadio', arena: false, laps: 3, length, surf, edge, path, starts, walls: [], scenery: [], ramps: [], shortcuts: [],
    line: path.map((p) => ({ x: p.x, y: p.y, speed: 1 })), nodes: [],
    respawnAt: (s) => path[Math.floor((((s % length) + length) % length) / length * n) % n],
  };
  cache.set(key, track);
  return track;
}

export function arena() {
  if (cache.has('arena')) return cache.get('arena');
  const surf = new Uint8Array(GRID * GRID).fill(SURF.VOID), edge = new Uint8Array(GRID * GRID);
  const a = 1200, b = 2800, inside = (v, m) => v > a - m && v < b + m;
  for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
    const x = (c + 0.5) * CELL, y = (r + 0.5) * CELL;
    if (inside(x, 0) && inside(y, 0)) { surf[r * GRID + c] = SURF.ROAD; edge[r * GRID + c] = 200; }
    else if (inside(x, 16) && inside(y, 16)) surf[r * GRID + c] = SURF.WALL;
  }
  const starts = Array.from({ length: 12 }, (_, i) => ({ x: 1500 + (i % 4) * 330, y: 1500 + Math.floor(i / 4) * 400, ang: 0 }));
  const track = {
    id: 'arena', arena: true, laps: 0, length: 0, surf, edge, path: [], line: [], starts, scenery: [], ramps: [], shortcuts: [],
    walls: [{ pts: [[a - 8, a - 8], [b + 8, a - 8], [b + 8, b + 8], [a - 8, b + 8], [a - 8, a - 8]], h: 26, tex: 'fence' }],
    nodes: [], respawnAt: () => starts[0],
  };
  cache.set('arena', track);
  return track;
}

/** Gara minima: stessi campi e stesso ordine di passo del contratto, senza urti tra kart né ostacoli. */
export function makeRace({ n = 4, track = stadium(), mode = MODE.RACE, seed = 7, cc = 100, items = true, power = true, balloons = 5 } = {}) {
  const race = {
    config: { mode, cc, seed, items, power, players: [] }, track, rng: new Rng(seed), tick: 0, phase: PHASE.RACING,
    karts: [], entities: [], nextEid: 1, events: [], finishOrder: [], inputs: [],
    emit(type, data = {}) {
      const k = race.karts[data.k];
      race.events.push({ type, k: -1, ...(k ? { x: k.x, y: k.y } : {}), ...data });
    },
    step() {
      race.tick++;
      race.events = [];
      for (const k of race.karts) stepKart(race, k, race.inputs[k.idx] || NO_INPUT);
      stepItems(race);
      if (!track.arena) for (const k of race.karts) updateLap(race, k);
      rankKarts(race).forEach((idx, i) => { race.karts[idx].rank = i + 1; });
      race.log.push(...race.events);
    },
    log: [],
  };
  for (let i = 0; i < n; i++) race.karts.push(createKart({ name: `p${i}`, char: IO, body: 'classico' }, i, race));
  if (mode === MODE.BATTLE) for (const k of race.karts) k.balloons = balloons;
  initItems(race);
  return race;
}

/** Mette il kart su un punto della pista: `s` ascissa, `off` scarto laterale a destra, `v` velocità. */
export function place(race, i, s, { off = 0, v = 0, z = 0 } = {}) {
  const k = race.karts[i], n = race.track.path.length;
  const seg = Math.round((s / race.track.length) * n) % n, p = race.track.path[seg];
  Object.assign(k, {
    x: p.x - Math.sin(p.ang) * off, y: p.y + Math.cos(p.ang) * off, z, ang: p.ang, seg, s: p.s, speed: v, onGround: z <= 0,
    vx: Math.cos(p.ang) * v, vy: Math.sin(p.ang) * v, lap: 1, cp: Math.floor((p.s / race.track.length) * 8), prog: p.s, safeS: p.s,
  });
  return k;
}
export function rankByPlace(race) {
  [...race.karts].sort((a, b) => b.prog - a.prog).forEach((k, i) => { k.rank = i + 1; });
}

export function give(race, i, id, charges) {
  const k = race.karts[i], c = { boomerang: 3, fuoco: 10, otto: 8, buccia3: 3, disco3: 3, cacciatore3: 3, peperone3: 3 };
  const slot = k.items[0] ? 1 : 0;
  k.items[slot] = { id, charges: charges ?? c[id] ?? 1 };
  k.roulette[slot] = 0;
}
export const setInput = (race, i, input) => { race.inputs[i] = { ...NO_INPUT, ...input }; };
export function run(race, ticks, each) {
  for (let i = 0; i < ticks; i++) { race.step(); if (each && each(i) === false) return i; }
  return ticks;
}
/** Preme e rilascia il pulsante, conservando gli altri comandi. */
export function tap(race, i, extra = {}) {
  const base = race.inputs[i] || NO_INPUT;
  setInput(race, i, { ...base, ...extra, item: true }); race.step();
  setInput(race, i, { ...base, ...extra, item: false }); race.step();
  setInput(race, i, { ...base, item: false });
}
export const seen = (race, type, test = () => true) => race.log.filter((e) => e.type === type && test(e));
export const ofType = (race, type) => race.entities.filter((e) => e.type === type);
/** Kart in fila ben distanziati, 0 davanti a tutti. Nelle arene restano dove sono. */
export function far(race) {
  if (race.track.arena) return;
  const n = race.karts.length, gap = n > 6 ? 500 : 300;
  race.karts.forEach((k, i) => place(race, i, 400 + (n - 1 - i) * gap));
  rankByPlace(race);
}
