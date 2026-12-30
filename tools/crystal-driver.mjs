// Una persona simulata nella prova dei cristalli: gira al largo dalle casse, prende dalla rampa ciò che sta in aria, usa turbo e bombe.
// Chi non conosce il posto va al cristallo più comodo; chi lo conosce (`route`) segue il giro migliore, trovato qui da `bestRoute`.
import { CELL, CHARACTERS, GRID, KARTS, MODE, PHASE, PLAIN_CHAR } from '../shared/constants.js';
import { Rng, angleDiff, clamp } from '../shared/math.js';
import { createRace } from '../shared/sim/race.js';
import { cruiseSpeed } from '../shared/sim/kart.js';
import { deadly, surfAtXY } from '../shared/sim/ai/course.js';
import { aimAt, cornerSpeed } from '../shared/sim/ai/wheel.js';
import { getTrack, hazardState } from '../shared/track/index.js';
import { rampTo } from '../shared/track/arena.js';

const STEP = 48, ROOM = 22, PASS = 19;      // maglia della mappa e spazio minimo attorno a un punto e lungo un tratto
const TURN = 90;                            // quante unità di strada costa girare di un radiante
const RUN_UP = 170, LANDING = 230;          // rincorsa prima della rampa, e dove si ricade
const DETOUR = { must: 170, good: 45, straight: 25, idle: 8 };   // di quanto si allunga per una scatola, da quando serve davvero a quando non serve
const GATE = 96;                            // da dove ci si mette in riga per passare tra due casse
const PATIENCE = 420;                       // tick su uno stesso cristallo prima di provare altro
const LOB = 0.83, LOB_V = 290;              // volo della bomba: secondi, e velocità in più di chi la lancia
const at = (x, y) => Math.floor(y / CELL) * GRID + Math.floor(x / CELL), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// --- La mappa di chi guida: l'arena con le casse ancora in piedi ---------------------------------------------------------------
const crateList = (race) => race.entities.filter((e) => !e.dead && (e.type === 'cassa' || e.type === 'instabile'));
function mapWith(track, crates) {
  const edge = track.edge.slice(), solids = track.scenery.filter((o) => o.solid && track.edge[at(o.x, o.y)] > 0);
  for (const e of crates) {
    const R = 90, g = (v) => clamp(Math.floor(v / CELL), 0, GRID - 1);
    for (let y = g(e.y - R); y <= g(e.y + R); y++) for (let x = g(e.x - R); x <= g(e.x + R); x++) {
      const d = Math.max(0, Math.hypot((x + 0.5) * CELL - e.x, (y + 0.5) * CELL - e.y) - e.r), k = y * GRID + x;
      if (d < edge[k]) edge[k] = d;
    }
  }
  const room = (x, y) => Math.min(edge[at(x, y)] ?? 0, ...solids.map((o) => Math.hypot(o.x - x, o.y - y) - o.r));
  const base = track.nodes, xs = base.map((n) => n.x), ys = base.map((n) => n.y), x0 = Math.min(...xs) - 96, x1 = Math.max(...xs) + 96, y0 = Math.min(...ys) - 96, y1 = Math.max(...ys) + 96, nodes = [], id = new Map(), w = Math.ceil((x1 - x0) / STEP) + 1;
  for (let y = y0, j = 0; y <= y1; y += STEP, j++) for (let x = x0, i = 0; x <= x1; x += STEP, i++) if (room(x, y) >= ROOM) { id.set(j * w + i, nodes.length); nodes.push({ x, y, links: [], i, j }); }
  const free = (a, b) => [0.2, 0.4, 0.6, 0.8].every((t) => room(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t) >= PASS);
  nodes.forEach((a, n) => { for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) { const m = a.i + dx < 0 || a.i + dx >= w ? undefined : id.get((a.j + dy) * w + a.i + dx); if (m !== undefined && free(a, nodes[m])) { a.links.push(m); nodes[m].links.push(n); } } });
  // Tra due casse vicine la maglia può non cadere nel varco: attorno a ogni cristallo si aggiungono i suoi quattro ingressi.
  for (const p of track.crystals) for (const [dx, dy] of [[0, 0], [64, 0], [-64, 0], [0, 64], [0, -64]]) {
    const a = { x: p.x + dx, y: p.y + dy, links: [] }, n = nodes.length;
    if (room(a.x, a.y) < ROOM) continue;
    nodes.push(a);
    for (let m = 0; m < n; m++) if (dist(a, nodes[m]) < 80 && free(a, nodes[m])) { a.links.push(m); nodes[m].links.push(n); }
  }
  return Object.assign(Object.create(track), { edge, nodes, hurdles: crates.map(({ x, y, type }) => ({ x, y, type })) });
}
const near = (map, p) => { let b = 0, d = Infinity; map.nodes.forEach((n, i) => { const q = dist(n, p) + (n.links.length ? 0 : 1e4); if (q < d) { d = q; b = i; } }); return b; };
/** Quanto dista ogni nodo da `p`, e da che nodo ci si arriva. */
function spread(map, p) {
  const from = near(map, p), far = new Float64Array(map.nodes.length).fill(Infinity), back = new Int32Array(map.nodes.length).fill(-1), queue = [from];
  far[from] = dist(map.nodes[from], p);
  for (let q = 0; q < queue.length; q++) for (const b of map.nodes[queue[q]].links) {
    const d = far[queue[q]] + dist(map.nodes[queue[q]], map.nodes[b]);
    if (d < far[b] - 1e-6) { far[b] = d; back[b] = queue[q]; queue.push(b); }
  }
  return { far, back, from };
}

/**
 * I modi di prendere un cristallo: [{kind, p, enter, exit, ang, axis}]. Per terra basta arrivarci. In aria serve la rincorsa, poi si vola nel verso
 * della rampa e si ricade più in là. Chiuso tra le casse, si passa dritti da un varco all'altro: uno per ogni verso in cui c'è posto.
 */
export function waysTo(map, p, runUp = RUN_UP) {
  const r = p.z ? rampTo(map, p) : null, toward = (o, ang, back, on) => ({ enter: { x: o.x - Math.cos(ang) * back, y: o.y - Math.sin(ang) * back }, exit: { x: o.x + Math.cos(ang) * on, y: o.y + Math.sin(ang) * on } });
  if (r) {
    const ang = Math.atan2(p.y - r.y, p.x - r.x);
    let back = 80;
    // Si prende la rincorsa finché c'è strada, e mai da sopra una freccia che spingerebbe di lato.
    const fits = (b) => { const x = r.x - Math.cos(ang) * b, y = r.y - Math.sin(ang) * b; return map.edge[at(x, y)] > 26 && !map.pads.some((q) => Math.hypot(q.x - x, q.y - y) < 48); };
    while (back < runUp && fits(back + 10)) back += 10;
    const land = toward(r, ang, back, LANDING), { x, y } = land.exit;
    return [{ kind: 'rampa', p, axis: r, ang, wide: deadly(surfAtXY(map, x, y)), ...land }];   // `wide`: senza turbo di là non ci si arriva
  }
  if (map.hurdles.filter((h) => dist(h, p) < 82).length > 1) {
    const list = [];
    for (let q = 0; q < 24; q++) {
      const ang = (q * Math.PI) / 12 - Math.PI, g = toward(p, ang, GATE, GATE);
      let room = Infinity;
      for (let f = -GATE; f <= GATE; f += 6) room = Math.min(room, map.edge[at(p.x + Math.cos(ang) * f, p.y + Math.sin(ang) * f)] || 0);
      if (room >= PASS) list.push({ kind: 'varco', p, axis: p, ang, room, ...g });
    }
    // Di versi quasi uguali resta il più largo.
    const best = list.filter((a) => !list.some((b) => b !== a && Math.abs(angleDiff(a.ang, b.ang)) < 0.6 && (b.room > a.room || (b.room === a.room && b.ang < a.ang))));
    if (best.length) return best;
  }
  return [{ kind: 'terra', p, axis: null, ang: null, enter: p, exit: p }];
}

// --- Il giro di chi conosce il posto --------------------------------------------------------------------------------------------
const routes = new Map();
/** Gli ordini che costano meno strada e meno curve partendo dal primo posto, dal migliore: [{order, cost}]. `tries`: quante partenze a caso della ricerca. */
export function routesOf(id, tries = 40) {
  if (routes.has(id)) return routes.get(id);
  const track = getTrack(id), map = mapWith(track, [...track.tnt.map((c) => ({ ...c, type: 'cassa', r: 11 })), ...track.unstable.map((c) => ({ ...c, type: 'instabile', r: 12 }))]);
  const ways = track.crystals.flatMap((p, i) => waysTo(map, p).map((w) => ({ ...w, i }))), of = track.crystals.map((_, i) => ways.map((w, a) => [w, a]).filter(([w]) => w.i === i).map(([, a]) => a)), n = of.length;
  // Da ogni uscita a ogni entrata: strada, e verso con cui si parte e si arriva.
  const dir = (u, v) => Math.atan2(v.y - u.y, v.x - u.x), skip = (list) => list.find((q) => dist(q, list[0]) > 100) ?? list.at(-1), legs = [...ways, { exit: track.starts[0], ang: track.starts[0].ang }].map((a) => {
    const s = spread(map, a.exit);
    return ways.map((b) => {
      const path = [b.enter], end = near(map, b.enter);
      for (let i = end; i >= 0; i = s.back[i]) path.push(map.nodes[i]);
      path.push(a.exit);
      const head = dir(skip(path), path[0]), out = dir(path.at(-1), skip([...path].reverse()));
      return { out, in: head, d: Math.min(1e6, s.far[end] + dist(map.nodes[end], b.enter)) + (b.ang === null ? 0 : dist(b.enter, b.exit) + TURN * Math.abs(angleDiff(b.ang, head))), end: b.ang ?? head };
    });
  });
  // Per ogni modo di prendere l'ultimo cristallo, il costo migliore fin lì.
  const cost = (order) => {
    let prev = [[ways.length, 0, track.starts[0].ang]];
    for (const i of order) prev = of[i].map((a) => {
      let best = Infinity, head = 0;
      for (const [b, c, h] of prev) { const l = legs[b][a], q = c + l.d + TURN * Math.abs(angleDiff(l.out, h)); if (q < best) { best = q; head = l.end; } }
      return [a, best, head];
    });
    return Math.min(...prev.map((q) => q[1]));
  };
  const rng = new Rng(77), found = new Map();
  for (let t = 0; t < tries; t++) {
    let order = of.map((_, i) => [rng.next(), i]).sort((a, b) => a[0] - b[0]).map((e) => e[1]), best = cost(order), better = true;
    while (better) {
      better = false;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const moved = [...order]; moved.splice(j, 0, ...moved.splice(i, 1));
        for (const o of i < j ? [moved, [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)]] : [moved]) { const c = cost(o); if (c < best - 1e-6) { best = c; order = o; better = true; } }
      }
    }
    found.set(order.join(), { order, cost: best });
  }
  routes.set(id, [...found.values()].sort((a, b) => a.cost - b.cost));
  return routes.get(id);
}
const learned = new Map();
const rookie = (id, cc) => (route, i) => { const r = runCrystals({ track: id, cc, seed: i + 1, seconds: 200, route, who: { char: CHARACTERS[(i * 2) % CHARACTERS.length].id, body: KARTS[i % KARTS.length].id } }); return r.ticks + r.left * 1e4; };
/**
 * Il giro imparato: tra i più promettenti sulla carta, quello che alla guida riesce più in fretta. Si provano tutti poche volte, poi più a lungo i migliori. `run(route, i)`: i tick dell'i-esima corsa di chi impara, e chi è
 * lo dice `who`: ognuno ha il giro che riesce meglio a lui.
 */
export function bestRoute(id, cc = 150, { tries = 40, runs = 3, finals = 6, more = 12, run = rookie(id, cc), who = '' } = {}) {
  const key = `${id}:${cc}:${who}`;
  if (!learned.has(key)) {
    const time = (route, from, n) => Array.from({ length: n }, (_, i) => run(route, from + i)).reduce((a, b) => a + b, 0), fast = (a, b) => a.ticks - b.ticks;
    const best = routesOf(id).slice(0, tries).map(({ order }) => ({ order, ticks: time(order, 0, runs) })).sort(fast).slice(0, finals);
    learned.set(key, best.map(({ order, ticks }) => ({ order, ticks: ticks + time(order, runs, more) })).sort(fast)[0].order);
  }
  return learned.get(key);
}

// --- Alla guida -----------------------------------------------------------------------------------------------------------------
/** Una persona frena se davanti c'è acqua o lava; quasi ferma, si gira sul posto finché non ha strada davanti. */
function mindTheEdge(track, k, out) {
  if (!k.onGround || k.spinT > 0) return;
  const wet = (t, a) => deadly(surfAtXY(track, k.x + Math.cos(a) * t, k.y + Math.sin(a) * t)), way = Math.atan2(k.vy, k.vx), v = Math.hypot(k.vx, k.vy);
  const soon = v > 40 && [0.1, 0.2, 0.3, 0.42].some((t) => wet(v * t, way));
  if (soon) { out.accel = false; out.brake = true; out.drift = false; }
  else if (v <= 60 && (wet(30, k.ang) || wet(50, k.ang))) { out.accel = out.brake = true; out.drift = false; out.steer = Math.sign(out.steer) || 1; }
}

/** → {think(): comandi}. `rng`: il caso di chi guida, quando quello della gara è sempre lo stesso. `route`: l'ordine dei cristalli di chi conosce il posto.
 *  `quick`: quanto è pronto a scrollarsi una cassa e a usare gli oggetti (0..1). `late`: quanti tick ci mette lo sterzo a rispondere; chi lo sa guarda più lontano e prende più rincorsa. */
export function createGatherer(race, k, rng = race.rng, { route = null, quick = 0.8, late = 0 } = {}) {
  const { track, rule } = race, aim = { steer: 0, turn: 0, err: 0, need: 0 };
  const start = 58 + rng.next() * (quick > 0.6 ? 60 : 110), slow = Math.round(rng.range(20, 70) * (1 - quick) + 8), beat = Math.round(24 - 9 * quick);
  let map = null, ways = null, w = null, left = -1, goal = -1, since = 0, flying = false, gift = -1, crateT = 0, press = 0, field = null, way = null, wayT = 0, slide = 0, slideT = 0, rest = 0, stuck = 0, back = 0, wait = false;
  const missed = rule.got.map(() => 0);     // quante volte si è provato invano: la volta dopo ci si arriva con calma, senza derapare

  /** Si va dritti fino a `p` senza sfiorare niente? Ai due capi lo spazio può essere meno, se è lì che sta il kart o la meta. */
  function clearTo(p) {
    const d = dist(k, p), n = Math.ceil(d / 12), edge = (x, y) => map.edge[at(x, y)] || 0, from = edge(k.x, k.y), to = edge(p.x, p.y);
    for (let i = 1; i < n; i++) if (edge(k.x + ((p.x - k.x) * i) / n, k.y + ((p.y - k.y) * i) / n) < Math.min(PASS, from - 1 + i * 3, to - 1 + (n - i) * 3)) return false;
    return true;
  }
  const errTo = (p) => angleDiff(Math.atan2(p.y - k.y, p.x - k.x), k.ang);
  function look() { const list = crateList(race); if (list.length !== left) { left = list.length; map = mapWith(track, list); ways = track.crystals.map((p) => waysTo(map, p, RUN_UP + late * 5)); field = null; if (goal >= 0 && !flying && !rule.got[goal]) w = pick(goal).way; } }
  const follower = () => (route ? route.find((i) => !rule.got[i] && i !== goal) : undefined);
  /** Il modo più svelto di prendere il cristallo `i` da qui, pensando a dove si va dopo. */
  function pick(i, far = null) {
    let best = null, least = Infinity;
    const next = route ? ways[route.find((j) => !rule.got[j] && j !== i)]?.[0].enter : null;
    for (const q of ways[i]) {
      const to = q.enter, d = far ? far[near(map, to)] : dist(k, to), head = Math.atan2(to.y - k.y, to.x - k.x);
      const c = d + 70 * Math.abs(errTo(to)) + (q.ang === null ? 0 : dist(to, q.exit) * 0.5 + TURN * Math.abs(angleDiff(q.ang, head))) + (next ? dist(q.exit, next) + (q.ang === null ? 0 : TURN * Math.abs(angleDiff(Math.atan2(next.y - q.exit.y, next.x - q.exit.x), q.ang))) : 0);
      if (c < least) { least = c; best = q; }
    }
    return { way: best, cost: least };
  }

  function choose() {
    const open = rule.got.map((g, i) => (g ? -1 : i)).filter((i) => i >= 0), was = goal;
    if (was >= 0 && !rule.got[was]) missed[was]++;
    since = 0; flying = false; field = null; way = null;
    if (route) { goal = follower() ?? open[0]; w = pick(goal, spread(map, k).far).way; return; }
    const { far } = spread(map, k);
    let best = Infinity;
    for (const i of open) {
      const p = track.crystals[i], q = pick(i, far), c = q.cost + (i === was && open.length > 1 ? 600 : 0);
      if (c < best) { best = c; goal = i; w = q.way; }
    }
  }

  /** Quanto si è avanti e di lato rispetto alla rampa o al varco, nel verso in cui si passa. */
  function onAxis() { const c = Math.cos(w.ang), s = Math.sin(w.ang), dx = k.x - w.axis.x, dy = k.y - w.axis.y; return { c, s, f: dx * c + dy * s, l: dy * c - dx * s }; }
  /** Già quasi in linea: si va dritti, poi si vola o si passa. */
  function lined() {
    const { c, s, f, l } = onAxis(), ramp = w.kind === 'rampa', room = -f - (ramp ? 40 : 56);
    return room > 0 && room < 300 && Math.abs(l) < (ramp ? 22 : 9) + room * 0.3 && Math.abs(angleDiff(w.ang, k.ang)) < 0.35 + room * 0.006 && Math.hypot(k.vx, k.vy) < 140 + room * 2.4 && clearTo({ x: w.axis.x - c * 24, y: w.axis.y - s * 24 });
  }
  /** Saltando adesso si finirebbe addosso a qualcosa che passa? Chi è alle prime armi non ci bada. */
  function crossed() {
    if (w.kind !== 'rampa' || quick < 0.5) return false;
    const { c, s, f } = onAxis(), v = Math.max(260, cruiseSpeed(race, k)) * (k.items.some((q) => q?.id === 'peperone') ? 1.3 : 1);
    return track.hazards.some((h) => {
      const now = hazardState(h, race.hazardTick), g = (now.x - w.axis.x) * c + (now.y - w.axis.y) * s;
      if (g < 0 || g > 260) return false;
      const st = hazardState(h, race.hazardTick + Math.round(((g - f) / v) * 60));
      return st.active && Math.abs((st.y - w.axis.y) * c - (st.x - w.axis.x) * s) < h.r + 26;
    });
  }
  /** Lungo la linea della rampa o del varco, fino in fondo anche dopo aver preso il cristallo. */
  function follow(out) {
    const { c, s, f, l } = onAxis(), ramp = w.kind === 'rampa', end = ramp ? dist(w.axis, w.p) + 40 : 66;
    if (f > end || (ramp && k.onGround && (f > 50 || (f > -100 && Math.abs(l) > w.axis.w / 2 - 6))) || (!ramp && Math.abs(l) > 60) || k.spinT > 0 || k.respawnT > 0) { flying = false; return false; }
    const ahead = f + Math.max(ramp ? 56 : 44, (0.3 + late * 0.02) * k.speed), p = ramp && f > -20 ? w.p : { x: w.axis.x + c * ahead, y: w.axis.y + s * ahead };
    aimAt(race, k, p.x, p.y, aim);
    out.steer = aim.steer; out.accel = true;
    const most = !ramp ? cruiseSpeed(race, k) * 0.8 : 999;
    if ((f < -30 && Math.abs(angleDiff(w.ang, k.ang)) > 0.4 && k.speed > 170) || k.speed > most) { out.accel = false; out.brake = k.speed > (ramp ? 220 : most * 1.1); }
    if (!k.onGround && k.trickOk > 0 && !k.tricked && k.trickOk < 26) out.drift = !k.prevDrift;
    return true;
  }

  /** Il punto verso cui sterzare: la meta se si vede, altrimenti il nodo in vista da cui la strada che resta è più corta. */
  function heading(to) {
    if (clearTo(to)) { way = null; return to; }
    if (way && --wayT > 0 && dist(k, way) > 40) return way;
    if (!field || field.to !== to) field = { to, far: spread(map, to).far };
    const cost = (n, i) => field.far[i] + dist(k, n) + 30 * Math.abs(errTo(n));
    const list = map.nodes.map((n, i) => [n, i]).filter(([n]) => { const d = dist(k, n); return d > 30 && d < 460; }).map(([n, i]) => [n, cost(n, i)]).sort((a, b) => a[1] - b[1]);
    way = (list.find(([n]) => clearTo(n)) ?? list[0] ?? [to])[0]; wayT = 8;
    return way;
  }
  /** Ciò che si muove sul cammino spinge la mira di lato. */
  function dodge() {
    let push = 0;
    const c = Math.cos(k.ang), s = Math.sin(k.ang);
    for (const h of [...track.hazards.map((q) => { const st = hazardState(q, race.hazardTick + 20); return st.active ? { x: st.x, y: st.y, r: q.r } : null; }), ...race.entities.map((e) => (!e.dead && (e.type === 'bomba' || e.type === 'esplosione') ? { x: e.x, y: e.y, r: 60 } : null))]) {
      if (!h) continue;
      const dx = h.x - k.x, dy = h.y - k.y, f = dx * c + dy * s, l = dy * c - dx * s;
      if (f > 0 && f < 190 && Math.abs(l) < h.r + 24) push -= (l >= 0 ? 1 : -1) * 0.6 * (1 - f / 260);
    }
    return clamp(push, -0.8, 0.8);
  }

  /** Verso `to` e, passandoci, già voltati verso `then`: si va forte quanto la curva permette, derapando se è larga. */
  function drive(to, then, out) {
    const p = heading(to);
    let { x, y } = p;
    const n = p === to ? then : to;
    if (n && p === to) { const d = dist(p, n) || 1; x += ((n.x - x) / d) * 14; y += ((n.y - y) / d) * 14; }   // si taglia dalla parte di dove si va dopo
    const turn = dodge(), d = Math.hypot(x - k.x, y - k.y);
    if (turn) { const a = Math.atan2(y - k.y, x - k.x) + turn, L = Math.max(90, Math.min(d, 160)); x = k.x + Math.cos(a) * L; y = k.y + Math.sin(a) * L; }
    aimAt(race, k, x, y, aim);
    const v = Math.max(0, k.speed), off = Math.abs(aim.err), cruise = cruiseSpeed(race, k);
    out.accel = true; out.steer = aim.steer;
    if (back > 0) { back--; out.accel = false; out.brake = true; out.steer = -Math.sign(aim.err) || 1; return; }
    if (v < 60 && off > 0.9 && k.onGround && !(k.spinT > 0)) { out.brake = true; out.steer = Math.sign(aim.err); return; }   // giravolta sul posto
    stuck = v < 40 && !(k.spinT > 0) && !(k.respawnT > 0) && !(k.stallT > 0) ? stuck + 1 : 0;
    if (stuck > 45) { stuck = 0; back = 34; }
    const bend = (2 * Math.sin(Math.min(off, 1.5))) / Math.max(30, d), slip = cornerSpeed(race, k, bend, true), grip = cornerSpeed(race, k, bend, false);
    if (rest > 0) rest--;
    const calm = w.axis && missed[goal] > 0 && dist(k, to) < 420;
    if (!slide && !rest && !calm && k.onGround && off > 0.7 && off < 2.2 && d > 120 && v > cruise * 0.55 && v > grip && !k.prevDrift) { slide = Math.sign(aim.err); slideT = 0; }
    if (slide) {
      slideT++; out.drift = true;
      if (!k.drift) out.steer = slide * Math.max(0.6, out.steer * slide);
      if ((!k.drift && slideT > 26) || (k.drift && (aim.err * slide < 0.14 || k.drift !== slide))) { slide = 0; rest = 14; out.drift = false; }
    }
    // Tra le casse ci si infila piano.
    const tight = map.hurdles.some((h) => dist(h, k) < 130 && Math.abs(errTo(h)) < 0.6), most = Math.min(slide ? slip : grip, tight ? cruise * 0.72 : 999);
    if (v > most * 1.04) { out.accel = false; out.brake = v > most * 1.25; }
    // Arrivando si guarda già la curva dopo: chi punta dritto e forte poi deve tornare indietro. Davanti a una rampa conta di più.
    if (n && p === to && !slide) {
      const after = Math.abs(angleDiff(Math.atan2(n.y - to.y, n.x - to.x), Math.atan2(to.y - k.y, to.x - k.x))), keep = calm ? 100 : w.axis ? clamp(cruise * (1.1 - after * 0.5), 110, cruise) : clamp(cruise * (1.35 - after * 0.33), 200, 999), most = Math.sqrt(keep * keep + 1000 * Math.max(0, d - 24));
      if (v > most) { out.accel = false; out.brake = v > most * 1.12; }
    }
  }

  /** Turbo sul dritto, contando anche la strada dopo se è in fila, e per il salto che lo chiede; la bomba dove cadrà vicino a una cassa che chiude ciò che si vuole. */
  function useItems(out, target, then) {
    const it = k.items[0];
    if (press > 0) { press--; out.item = press > 2; return; }
    if (!it || k.roulette[0] > 0 || !k.onGround || k.spinT > 0) return;
    const off = Math.abs(errTo(target)), d = dist(k, target), v = Math.max(0, k.speed);
    if (it.id === 'peperone') {
      if (w.wide) { if (flying && Math.abs(errTo(w.axis)) < 0.2 && Math.abs(onAxis().l) < 24) press = 5; return; }
      const on = then && Math.abs(angleDiff(Math.atan2(then.y - target.y, then.x - target.x), Math.atan2(target.y - k.y, target.x - k.x))) < 0.5 ? dist(target, then) : 0;
      if (!flying && d + on > 330 && d > 120 && off < 0.16 && clearTo(target)) press = 5;
    }
    else {
      const R = (v + LOB_V) * LOB + 28, x = k.x + Math.cos(k.ang) * R, y = k.y + Math.sin(k.ang) * R, prey = map.hurdles.filter((h) => track.crystals.some((c, i) => !rule.got[i] && dist(c, h) < 110));
      // Troppo piano ci si finirebbe dentro da soli, e con una cassa davanti al muso scoppierebbe subito.
      if (v < cruiseSpeed(race, k) * 0.6 || map.hurdles.some((h) => dist(h, k) < 150 && Math.abs(errTo(h)) < 0.5)) return;
      if ((off < 0.3 && prey.some((h) => Math.hypot(h.x - x, h.y - y) < 46)) || !prey.length) press = 5;
    }
  }
  /** Di quanto conviene allungare per la scatola `g`: tanto per il turbo che serve a un salto (niente se sta già sulla rincorsa), o per la bomba che da lì arriva a una gabbia ancora chiusa. */
  function worth(g, to) {
    if (g.item === 'peperone') return w.wide ? (Math.abs((g.y - w.axis.y) * Math.cos(w.ang) - (g.x - w.axis.x) * Math.sin(w.ang)) < 24 ? 0 : DETOUR.must) : dist(g, to) > 300 ? DETOUR.straight : DETOUR.idle;
    const shut = track.crystals.some((c, i) => { const d = dist(g, c); return !rule.got[i] && d > 400 && d < 720 && map.hurdles.filter((h) => dist(h, c) < 82).length > 2; });
    return shut ? DETOUR.good : DETOUR.idle;
  }
  function shake(out) {
    if (!(k.crateN > 0)) { crateT = 0; return; }
    if (++crateT < slow) return;
    out.drift = (crateT - slow) % beat === 0; slide = 0;
  }

  return {
    think() {
      const out = { steer: 0, accel: false, brake: false, drift: false, item: false, look: false, aim: 0 };
      look();
      if (race.phase === PHASE.COUNTDOWN) { out.accel = race.countdown <= start; return out; }
      if (race.phase !== PHASE.RACING || !rule.left) return out;
      if (!flying && (goal < 0 || rule.got[goal] || ++since > PATIENCE * (route ? 1.6 : 1))) choose();
      if (w.axis && !flying && k.onGround && lined()) { wait = crossed(); flying = !wait; } else wait = false;
      if (flying && follow(out)) { useItems(out, w.p); shake(out); return out; }
      if (rule.got[goal]) choose();
      let to = w.enter, then = w.axis ?? (route ? ways[follower()]?.[0].enter : null);
      // Una scatola si prende se serve più della strada che costa, e se c'è posto.
      if (k.items[0]) gift = -1;
      else if (gift < 0 || rule.gifts[gift]) gift = (track.gifts ?? []).findIndex((g, i) => !rule.gifts[i] && dist(k, g) < 420 && dist(k, g) + dist(g, to) - dist(k, to) < worth(g, to) && clearTo(g) && Math.abs(errTo(g)) < (w.wide ? 0.8 : 0.5));
      if (gift >= 0) { then = to; to = track.gifts[gift]; }
      drive(to, then, out);
      if (w.axis && gift < 0 && k.onGround && Math.abs(onAxis().l) < 60 && dist(k, to) < 70) { // arrivati alla rincorsa: ci si gira verso la rampa o il varco
        aimAt(race, k, w.axis.x, w.axis.y, aim); slide = 0;
        const off = Math.abs(aim.err);
        out.steer = off > 0.6 ? Math.sign(aim.err) : aim.steer; out.drift = false; out.accel = off < 0.6 || k.speed < 60; out.brake = off > 0.6;
        if (late && off < 0.6 && off > 0.25 && k.speed > 90) out.accel = false;   // chi ha le mani lente parte solo quando è dritto
      }
      if (wait) { out.accel = k.speed < 80; out.brake = k.speed > 120; out.drift = false; }
      mindTheEdge(track, k, out);
      useItems(out, to, then); shake(out);
      return out;
    },
  };
}

const person = (o) => ({ id: 'g1', name: 'Prova', char: PLAIN_CHAR, body: 'classico', bot: false, ...o });
/** Una prova intera con una persona simulata. `barren`: senza scatole. `each(race, k)` a ogni tick. */
export function runCrystals({ track, cc = 150, skill = 0.8, seed = 1, seconds = 600, who = {}, route = null, quick, barren = false, each }) {
  const t = getTrack(track), race = createRace({ trackId: track, mode: MODE.CRYSTALS, cc, seed: 1, items: false, rules: { crystals: { seconds } }, players: [person({ skill, ...who })] }, barren ? { track: { ...t, gifts: [] } } : {});
  const pilot = createGatherer(race, race.karts[0], new Rng(seed * 7919), { route, quick }), seen = { fall: 0, crateOn: 0, crateOff: 0, itemHit: 0, itemUse: 0 };
  while (!race.isOver()) {
    race.setInput(0, pilot.think());
    race.step();
    for (const e of race.events) if (seen[e.type] !== undefined) seen[e.type]++;
    each?.(race, race.karts[0]);
  }
  return { race, left: race.rule.left, falls: seen.fall, seen, ticks: race.tick - race.goTick };
}
