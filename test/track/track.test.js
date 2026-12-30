import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARENAS, CC, GRAVITY, GRID, SURF, TRACKS, WORLD } from '../../shared/constants.js';
import { angleDiff } from '../../shared/math.js';
import { getTrack, hazardState, surfAt, trackPreview, trackStates } from '../../shared/track/index.js';
import { buildTrack } from '../../shared/track/builder.js';
import { buildArena } from '../../shared/track/arena.js';
import { roadClearance } from '../../shared/track/walls.js';
import { distToPolyline } from '../../shared/track/spline.js';
import { ARENA_DEFS, TRACK_DEFS } from '../../shared/track/defs/index.js';

const races = TRACKS.map((t) => getTrack(t.id)), arenas = ARENAS.map((t) => getTrack(t.id)), all = [...races, ...arenas];
const DEADLY = new Set([SURF.VOID, SURF.WATER]);
const drivable = (t, x, y) => { const s = surfAt(t, x, y); return !DEADLY.has(s) && s !== SURF.WALL; };
const paved = (t, x, y) => drivable(t, x, y) && surfAt(t, x, y) !== SURF.OFFROAD;
const at = (t, i) => t.path[((i % t.path.length) + t.path.length) % t.path.length];
const inJump = (t, s) => t.gaps.some((g) => !g.bypass && ((s - g.s0 + 16 + t.length) % t.length) <= g.len + 32);
const hash = (a) => { let h = 7; for (let i = 0; i < a.length; i++) h = (Math.imul(h, 31) + a[i]) | 0; return h; };
const KINDS = readFileSync(new URL('../../docs/CONTRATTI.md', import.meta.url), 'utf8');

test('campi e dimensioni del contratto', () => {
  for (const t of all) {
    assert.equal(t.surf.length, GRID * GRID); assert.ok(t.surf instanceof Uint8Array && t.edge instanceof Uint8Array && t.along instanceof Uint16Array);
    assert.equal(t.line.length, t.path.length); assert.equal(t.starts.length, 12);
    for (const k of ['walls', 'boxes', 'coins', 'pads', 'ramps', 'decals', 'scenery', 'hazards', 'shortcuts', 'nodes']) assert.ok(Array.isArray(t[k]), `${t.id}.${k}`);
    for (const o of t.scenery) assert.ok(KINDS.includes(o.kind), `scenario ${o.kind}`);
    for (const v of [...t.boxes, ...t.coins, ...t.scenery, ...t.starts, ...t.pads, ...t.ramps]) for (const n of Object.values(v)) assert.ok(typeof n !== 'number' || Number.isFinite(n), `${t.id}: numero non finito`);
  }
  for (const t of races) {
    assert.ok(t.length >= 7000 && t.length <= 15000, `${t.id} lunga ${t.length}`);
    for (const s of trackStates(t.id)) { const n = s.coins.filter((c) => !c.off).length; assert.ok(n >= 25 && n <= 60, `${t.id}: ${n} monete`); }
    assert.ok(t.boxes.length >= 12); assert.ok(t.shortcuts.length >= 1); assert.ok(t.ramps.length >= 1 && t.pads.length >= 3 && t.hazards.length >= 4);
  }
});

test('percorso chiuso, continuo, senza curve impossibili', () => {
  for (const t of races) t.path.forEach((p, i) => {
    const q = at(t, i + 1), d = Math.hypot(q.x - p.x, q.y - p.y);
    assert.ok(d > 14 && d < 18, `${t.id} passo ${d} al campione ${i}`);
    assert.ok(Math.abs(angleDiff(q.ang, p.ang)) < 0.16, `${t.id} piega ${angleDiff(q.ang, p.ang)} al campione ${i}`);
    assert.ok(p.hw >= 88 && p.hw <= 156);
    assert.ok(p.x - p.hw > 100 && p.y - p.hw > 100 && p.x + p.hw < WORLD - 100 && p.y + p.hw < WORLD - 100);
  });
});

test('tratti diversi della strada non si toccano', () => {
  for (const t of races) for (let i = 0; i < t.path.length; i += 2) for (let j = i + 40; j < t.path.length + i - 40 && j < t.path.length; j += 2) {
    const a = t.path[i], b = t.path[j];
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) - a.hw - b.hw > 40, `${t.id} campioni ${i} e ${j}`);
  }
});

test('mezzeria e traiettoria su fondo percorribile (tranne i salti)', () => {
  for (const t of races) t.path.forEach((p, i) => {
    const l = t.line[i];
    assert.ok(l.speed >= 0.5 && l.speed <= 1);
    assert.ok(Math.hypot(l.x - p.x, l.y - p.y) <= p.hw - 20, `${t.id} traiettoria fuori al campione ${i}`);
    if (inJump(t, p.s)) return;
    assert.ok(paved(t, p.x, p.y), `${t.id} mezzeria ${i}: superficie ${surfAt(t, p.x, p.y)} in ${p.x | 0},${p.y | 0}`);
    assert.ok(paved(t, l.x, l.y), `${t.id} traiettoria ${i}: superficie ${surfAt(t, l.x, l.y)} in ${l.x | 0},${l.y | 0}`);
    for (const o of t.scenery) if (o.solid) assert.ok(Math.hypot(o.x - l.x, o.y - l.y) > o.r + 14, `${t.id}: ${o.kind} sulla traiettoria`);
  });
});

test('nessun muro e nessun oggetto solido invade la strada', () => {
  for (const t of races) {
    for (let k = 0; k < t.surf.length; k++) if (t.surf[k] === SURF.WALL && t.edge[k]) assert.fail(`${t.id}: muro in strada`);
    for (const w of t.walls) for (const [x, y] of w.pts) assert.ok(roadClearance(t.path, x, y) > 5, `${t.id}: parete a ${roadClearance(t.path, x, y)}`);
    const own = t.scenery.filter((o) => o.solid && roadClearance(t.path, o.x, o.y) < o.r - 1);
    assert.ok(own.every((o) => o.kind === 'zucca'), `${t.id}: ${own.map((o) => o.kind)}`);
  }
});

test('edge e along coerenti con la strada', () => {
  for (const t of races) for (let i = 0; i < t.path.length; i += 5) {
    const p = t.path[i], k = Math.floor(p.y / 4) * GRID + Math.floor(p.x / 4);
    if (inJump(t, p.s)) continue;
    assert.ok(Math.abs(t.edge[k] - p.hw) < 6, `${t.id} edge ${t.edge[k]} hw ${p.hw}`);
    const d = Math.abs(t.along[k] - p.s);
    assert.ok(Math.min(d, t.length - d) < 8, `${t.id} along ${t.along[k]} s ${p.s}`);
  }
});

test('partenze valide', () => {
  for (const t of all) t.starts.forEach((s, i) => {
    assert.ok(paved(t, s.x, s.y), `${t.id} partenza ${i}`);
    for (const o of t.starts.slice(i + 1)) assert.ok(Math.hypot(o.x - s.x, o.y - s.y) > 38, `${t.id} partenze sovrapposte`);
    for (const o of t.scenery) if (o.solid) assert.ok(Math.hypot(o.x - s.x, o.y - s.y) > o.r + 20);
    for (const b of t.boxes) assert.ok(Math.hypot(b.x - s.x, b.y - s.y) > 40, `${t.id}: scatola sulla partenza ${i}`);
    if (t.arena) return;
    const f = t.finish, ahead = (s.x - f.x) * Math.cos(f.ang) + (s.y - f.y) * Math.sin(f.ang);
    assert.ok(ahead < -40, `${t.id} partenza ${i} oltre il traguardo`);
    assert.ok(Math.abs(angleDiff(s.ang, f.ang)) < 0.35, `${t.id} partenza ${i} storta di ${angleDiff(s.ang, f.ang)}`);
  });
  for (const t of races) for (const h of t.hazards) for (let tick = 0; tick < 900; tick += 5) {
    const st = hazardState(h, tick);
    if (st.active) for (const s of t.starts) assert.ok(Math.hypot(st.x - s.x, st.y - s.y) > h.r + 14, `${t.id}: ${h.kind} sulla griglia`);
  }
});

test('scatole e monete raggiungibili', () => {
  // In ogni stato valgono solo quelle accese: le altre tengono il posto nell'elenco e possono stare dove adesso c'è il vuoto.
  for (const t of races.flatMap((r) => trackStates(r.id))) for (const [name, list] of [['scatola', t.boxes], ['moneta', t.coins]]) for (const b of list) {
    if (b.off) continue;
    assert.ok(drivable(t, b.x, b.y), `${t.id} ${name} in ${b.x | 0},${b.y | 0} su ${surfAt(t, b.x, b.y)}`);
    assert.ok(roadClearance(t.path, b.x, b.y) < -14 || t.shortcuts.some((c) => distToPolyline(c.pts, b.x, b.y) < c.hw), `${t.id} ${name} fuori percorso`);
    for (const o of t.scenery) if (o.solid) assert.ok(Math.hypot(o.x - b.x, o.y - b.y) > o.r + 6, `${t.id} ${name} dentro ${o.kind}`);
  }
  for (const t of arenas) for (const b of [...t.boxes, ...t.coins]) {
    assert.ok(drivable(t, b.x, b.y), `${t.id} in ${b.x},${b.y} su ${surfAt(t, b.x, b.y)}`);
    assert.ok(t.nodes.some((n) => Math.hypot(n.x - b.x, n.y - b.y) < 125), `${t.id}: nessun nodo vicino a ${b.x},${b.y}`);
  }
});

test('scorciatoie percorribili dall\'inizio alla fine', () => {
  for (const t of races) for (const c of t.shortcuts) {
    const ends = [c.pts[0], c.pts[c.pts.length - 1]];
    for (const [x, y] of ends) assert.ok(paved(t, x, y), `${t.id}: imbocco fuori strada`);
    for (const [x, y] of c.pts) {
      assert.ok(drivable(t, x, y), `${t.id}: scorciatoia interrotta in ${x},${y} (${surfAt(t, x, y)})`);
      for (const o of t.scenery) if (o.solid) assert.ok(Math.hypot(o.x - x, o.y - y) > o.r + 16, `${t.id}: ${o.kind} nella scorciatoia`);
    }
    const own = c.pts.reduce((l, p, i) => (i ? l + Math.hypot(p[0] - c.pts[i - 1][0], p[1] - c.pts[i - 1][1]) : 0), 0), skip = (c.s1 - c.s0 + t.length) % t.length;
    assert.ok(own < skip, `${t.id}: la scorciatoia è più lunga della strada (${own | 0} contro ${skip | 0})`);
    assert.ok(skip < t.length * 0.25, `${t.id}: salta ${skip | 0} unità`);
  }
});

test('ogni salto obbligato si supera a 50cc con margine e atterra sulla strada', () => {
  const v = 300 * CC[50].speed * 0.87; // pilota e kart più lenti, spinta minima della rampa
  for (const t of races) for (const g of t.gaps) {
    if (g.kind === 'glide') continue; // le planate le prova la guida simulata
    const fly = (v * 2 * g.power) / GRAVITY, need = g.len + (g.s0 - g.sRamp) - 22;
    assert.ok(fly > need + 24, `${t.id}: volo ${fly | 0}, serve ${need | 0}`);
  }
});

test('rientro in pista sempre sicuro e con rincorsa', () => {
  for (const t of races) for (let s = -50; s < t.length + 50; s += 13) {
    const p = t.respawnAt(s);
    for (const a of [0, 1.6, 3.1, 4.7]) assert.ok(drivable(t, p.x + Math.cos(a) * 18, p.y + Math.sin(a) * 18), `${t.id} rientro da ${s}`);
    assert.ok(Math.abs(roadClearance(t.path, p.x, p.y)) > 60);
  }
  for (const t of arenas) for (const [x, y] of [[2048, 2048], [1300, 1300], [2700, 2100]]) { const p = t.respawnAt(0, x, y); assert.ok(paved(t, p.x, p.y)); }
});

test('specchio coerente', () => {
  for (const { id } of [...TRACKS, ...ARENAS]) {
    const a = getTrack(id), b = getTrack(id, { mirror: true });
    assert.equal(b.mirror, true); assert.equal(a.mirror, false); assert.equal(b.length, a.length);
    for (let k = 0; k < 4000; k++) {
      const c = (k * 257) % GRID, r = (k * 401) % GRID;
      assert.equal(b.surf[r * GRID + c], a.surf[r * GRID + GRID - 1 - c]); assert.equal(b.along[r * GRID + c], a.along[r * GRID + GRID - 1 - c]);
    }
    a.path.forEach((p, i) => { const q = b.path[i]; assert.ok(Math.abs(q.x - (WORLD - p.x)) < 1e-9 && q.y === p.y && Math.abs(Math.cos(q.ang) + Math.cos(p.ang)) < 1e-9); });
    a.hazards.forEach((h, i) => { for (const tick of [0, 77, 300, 1234]) {
      const p = hazardState(h, tick), q = hazardState(b.hazards[i], tick);
      assert.ok(Math.abs(p.x + q.x - WORLD) < 0.2 && Math.abs(p.y - q.y) < 1e-6 && p.active === q.active && p.z === q.z, `${id} ${h.kind}`);
      assert.ok(Math.abs(Math.cos(p.ang) + Math.cos(q.ang)) < 1e-6 || h.move === 'jet', `${id} ${h.kind} ang ${p.ang} ${q.ang}`);
    } });
  }
});

test('costruzione deterministica e sotto i 400 ms di processore a pista', () => {
  for (const [defs, build] of [[TRACK_DEFS, buildTrack], [ARENA_DEFS, buildArena]]) for (const [id, def] of Object.entries(defs)) {
    // Tempo di processore, il migliore di qualche giro: quello d'orologio dipende da cos'altro sta facendo il computer.
    const cpu = () => process.cpuUsage().user / 1000, ref = getTrack(id); let t, ms = Infinity;
    for (let k = 0; k < 4 && ms >= 400; k++) { const t0 = cpu(); t = build({ ...def, id }); ms = Math.min(ms, cpu() - t0); }
    assert.ok(ms < 400, `${id}: ${ms | 0} ms`);
    assert.equal(hash(t.surf), hash(ref.surf)); assert.equal(hash(t.along), hash(ref.along));
    assert.deepEqual(t.scenery, ref.scenery); assert.deepEqual(t.line, ref.line); assert.deepEqual(t.hazards, ref.hazards);
  }
});

test('ostacoli mobili: periodici, continui, dati semplici', () => {
  for (const t of all) for (const h of t.hazards) {
    assert.deepEqual(JSON.parse(JSON.stringify(h)), h);
    let prev = hazardState(h, 0);
    for (let k = 1; k <= h.period; k++) {
      const s = hazardState(h, k);
      for (const n of [s.x, s.y, s.z, s.ang, s.scale]) assert.ok(Number.isFinite(n));
      if (s.active && prev.active) assert.ok(Math.hypot(s.x - prev.x, s.y - prev.y) < 14, `${t.id} ${h.kind} salta al tick ${k}`);
      prev = s;
    }
    const a = hazardState(h, 41), b = hazardState(h, 41 + h.period);
    assert.ok(Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.y - b.y) < 1e-3 && a.active === b.active);
  }
});

test('arene: grafo connesso, archi reciproci e liberi', () => {
  for (const t of arenas) {
    assert.equal(t.length, 0); assert.ok(t.nodes.length > 60);
    const seen = new Set([0]), stack = [0];
    while (stack.length) for (const l of t.nodes[stack.pop()].links) if (!seen.has(l)) { seen.add(l); stack.push(l); }
    assert.equal(seen.size, t.nodes.length);
    t.nodes.forEach((n, i) => n.links.forEach((l) => {
      assert.ok(t.nodes[l].links.includes(i));
      for (let k = 0; k <= 10; k++) assert.ok(drivable(t, n.x + ((t.nodes[l].x - n.x) * k) / 10, n.y + ((t.nodes[l].y - n.y) * k) / 10));
    }));
  }
});

test('anteprime in 0..1', () => {
  for (const { id } of [...TRACKS, ...ARENAS]) { const { pts } = trackPreview(id); assert.ok(pts.length > 6); for (const p of pts) for (const v of p) assert.ok(v >= 0 && v <= 1); }
  assert.throws(() => trackPreview('inesistente')); assert.throws(() => getTrack('inesistente'));
});
