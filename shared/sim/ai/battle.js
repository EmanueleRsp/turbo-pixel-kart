// Battaglia: raccogliere oggetti, cacciare chi conviene, scappare quando resta poco, muovendosi sul grafo dell'arena.
import { CELL, GRID } from '../../constants.js';
import { angleDiff, clamp } from '../../math.js';
import { cruiseSpeed, isUntouchable } from '../kart.js';
import { hazardState } from '../../track/index.js';
import { mates } from '../teams.js';
import { unstick } from './drive.js';
import { pilotOf } from './persona.js';
import { aimsAt, armed, sees, watch } from './sight.js';
import { aimAt } from './wheel.js';

const PLAN = 24;            // tick tra due decisioni
const SIGHT = 620;          // oltre questa distanza un avversario interessa poco
const CLEAR = 21;           // spazio minimo ai lati per tagliare in linea retta

const aim = { steer: 0, turn: 0, err: 0, need: 0 };

// --- Grafo ----------------------------------------------------------------------------------------------------------
const maps = new WeakMap();
/** Per ogni nodo di arrivo, il passo successivo da ciascun altro nodo: calcolato alla prima richiesta e tenuto. */
function mapOf(track) {
  let m = maps.get(track);
  if (!m) maps.set(track, m = { next: new Map() });
  return m;
}
function routeTo(track, goal) {
  const m = mapOf(track);
  let next = m.next.get(goal);
  if (next) return next;
  const { nodes } = track, dist = new Float64Array(nodes.length).fill(Infinity), queue = [goal];
  next = new Int16Array(nodes.length).fill(-1);
  dist[goal] = 0; next[goal] = goal;
  // Bellman-Ford a coda: il grafo è piccolo e gli archi sono quasi uguali.
  for (let q = 0; q < queue.length; q++) {
    const a = queue[q];
    for (const b of nodes[a].links) {
      const d = dist[a] + Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
      if (d < dist[b] - 1e-6) { dist[b] = d; next[b] = a; queue.push(b); }
    }
  }
  m.next.set(goal, next);
  return next;
}
function nearestNode(track, x, y) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < track.nodes.length; i++) {
    const q = track.nodes[i], d = (q.x - x) ** 2 + (q.y - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
const near = [];
/** Il nodo da cui un kart entra nel grafo: il più vicino che raggiunge in linea retta, non quello dietro il muro. */
function entryNode(track, x, y) {
  near.length = 0;
  for (let i = 0; i < track.nodes.length; i++) {
    const q = track.nodes[i], d = Math.hypot(q.x - x, q.y - y);
    if (d > 24 && d < 340) near.push({ i, d });
  }
  near.sort((a, b) => a.d - b.d || a.i - b.i);
  for (let j = 0; j < near.length && j < 10; j++) if (open(track, x, y, track.nodes[near[j].i].x, track.nodes[near[j].i].y)) return near[j].i;
  return nearestNode(track, x, y);
}
/** Si va dritti da a a b restando lontani dai muri? */
function open(track, x0, y0, x1, y1) {
  const l = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(l / 14), at = (x, y) => track.edge[((y / CELL) | 0) * GRID + ((x / CELL) | 0)] || 0, from = at(x0, y0), to = at(x1, y1);
  for (let i = 1; i <= n; i++) {
    // Ai due capi lo spazio può essere poco (accostati a un muro, scatola contro la roccia): cresce passo dopo passo verso il centro.
    const room = Math.min(CLEAR, Math.max(6, from - 4 + i * 2), Math.max(6, to - 2 + (n - i) * 3));
    if (!(at(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n) >= room)) return false;
  }
  for (const o of solidsOf(track)) {
    if (Math.hypot(x0 - o.x, y0 - o.y) < o.r + 19 && (x1 - x0) * (x0 - o.x) + (y1 - y0) * (y0 - o.y) > 0) continue; // appoggiati, ma ci si allontana
    const t = clamp(((o.x - x0) * (x1 - x0) + (o.y - y0) * (y1 - y0)) / (l * l || 1), 0, 1);
    if (Math.hypot(x0 + (x1 - x0) * t - o.x, y0 + (y1 - y0) * t - o.y) < o.r + 19) return false;
  }
  return true;
}
const solidCache = new WeakMap();
function solidsOf(track) {
  let s = solidCache.get(track);
  if (!s) solidCache.set(track, s = track.scenery.filter((o) => o.solid && track.edge[((o.y / CELL) | 0) * GRID + ((o.x / CELL) | 0)] > 0));
  return s;
}

// --- Decisioni ------------------------------------------------------------------------------------------------------
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const WAY_TICKS = 26;                                // per quanto vale un punto intermedio
const SPOT = 80, SPOT_TICKS = 95, ROAM_TICKS = 110; // raggio del «fazzoletto», pazienza e durata dell'uscita
const TURN = 1.9;                                    // imbardata raggiunta davvero a bassa velocità (rad/s)
const slotFree = (k) => !k.items[0] || !k.items[1];

const HELP = 420;           // entro questa distanza da un compagno in difficoltà chi lo minaccia diventa la preda
/** Quanto conviene un avversario alla squadra: si aiuta chi sta per uscire e non si va in quattro sullo stesso. */
function teamwork(race, k, o) {
  let s = 0;
  for (const m of race.karts) {
    if (!mates(m, k) || m.out) continue;
    if (m.bot && m.ai.foe === o.idx) s += 90;
    if (m.balloons <= 2 && o.ai?.foe !== k.idx && dist(o, m) < 260 && dist(m, k) < HELP) s -= 130;
  }
  return s;
}
function pickFoe(race, k) {
  let best = -1, score = Infinity;
  for (const o of race.karts) {
    if (o === k || mates(o, k) || o.out || o.respawnT > 0 || o.ghostT > 0 || !sees(k, o)) continue;
    let s = dist(o, k) * (1 + 0.35 * Math.abs(angleDiff(Math.atan2(o.y - k.y, o.x - k.x), k.ang)) / Math.PI);
    if (o.starT > 0) s += 900;
    if (o.shieldT > 0 && !(k.shieldT > 0)) s += 300;
    if (isUntouchable(o)) s += 200;
    s -= (5 - o.balloons) * 25 * pilotOf(k).aggr;           // chi è quasi fuori fa gola
    if (k.team !== null) s += teamwork(race, k, o);
    if (o.idx === k.ai.foe) s -= 90;                        // non si cambia preda a ogni passo
    if (s < score) { score = s; best = o.idx; }
  }
  return best;
}
function pickBox(race, k) {
  let best = -1, score = Infinity;
  for (let i = 0; i < race.boxes.length; i++) {
    const b = race.track.boxes[i], back = race.boxes[i] > 0 ? (race.boxes[i] - race.tick) / 60 : 0;
    if (race.boxes[i] < 0) continue;
    const d = dist(b, k), ang = Math.abs(angleDiff(Math.atan2(b.y - k.y, b.x - k.x), k.ang));
    let s = d + ang * 70 + Math.max(0, back * 330 - d) + (back > 0.3 && d < 150 ? 260 : 0); // non si aspetta sul posto
    for (const o of race.karts) {
      if (o === k || o.out || !sees(k, o)) continue;
      if (dist(o, b) < d * 0.7) s += 60;                                                    // ci arriva prima qualcun altro
      if (mates(o, k) && o.bot && o.ai.goal === i && dist(o, b) < d) s += 220;              // è già di un compagno
    }
    if (i === k.ai.goal) s -= 80;
    if (s < score) { score = s; best = i; }
  }
  return best;
}

function plan(race, k) {
  if (k.ai.seekT > 0) return; // sta ancora cercando chi gli è sparito davanti
  const ai = k.ai, p = pilotOf(k), foe = pickFoe(race, k), o = race.karts[foe], d = o ? dist(o, k) : Infinity;
  ai.foe = foe;
  const weak = k.balloons <= 1 || (k.balloons === 2 && p.aggr < 0.5), hunted = o && !(k.veilT > 0) && (o.starT > 0 || aimsAt(o, k, 300)); // chi non si vede non è inseguito
  const mighty = k.starT > 40 || k.pepperT > 0;
  if (o && !mighty && ((weak && !armed(k) && d < 330) || (hunted && !armed(k)))) ai.mood = 'fuga';
  else if (o && (mighty || (armed(k) && d < SIGHT * (0.8 + 0.8 * p.aggr)) || race.karts.filter((q) => q !== k && !q.out && !mates(q, k)).length === 1 && armed(k))) ai.mood = 'caccia';
  else ai.mood = 'raccolta';
  if (ai.mood === 'raccolta' || slotFree(k)) ai.goal = pickBox(race, k);
}

function fleeSpot(race, k) {
  // Il nodo raggiungibile a media distanza più lontano da tutti, senza passare addosso a chi insegue.
  const { nodes } = race.track;
  let best = null, score = -Infinity;
  for (let i = k.idx % 3; i < nodes.length; i += 3) {
    const q = nodes[i], d = dist(q, k);
    if (d < 220 || d > 800) continue;
    let s = -d * 0.15;
    for (const o of race.karts) if (o !== k && !o.out && !mates(o, k) && sees(k, o)) s += Math.min(500, dist(q, o)) * 0.4 + (Math.abs(angleDiff(Math.atan2(q.y - k.y, q.x - k.x), Math.atan2(o.y - k.y, o.x - k.x))) < 0.6 && dist(o, k) < 400 ? -160 : 0);
    if (s > score) { score = s; best = q; }
  }
  return best;
}

/** Chi resta nello stesso fazzoletto (gira attorno a una scatola, torna nello stesso angolo) se ne va verso un nodo lontano. */
function roam(race, k) {
  const ai = k.ai, { nodes } = race.track;
  if (ai.roam > 0) { ai.roam--; return; }
  if (k.spinT > 0 || k.respawnT > 0 || Math.hypot(k.x - ai.px, k.y - ai.py) > SPOT) { ai.px = k.x; ai.py = k.y; ai.spotT = 0; return; }
  if (++ai.spotT < SPOT_TICKS) return;
  ai.spotT = 0; ai.roam = ROAM_TICKS; ai.dir = 0; ai.way = -1;
  for (let q = 0; q < 12; q++) {
    ai.flee = race.rng.int(nodes.length);
    const d = dist(nodes[ai.flee], k);
    if (d > 300 && d < 900) break;
  }
}

/** Punto da raggiungere secondo l'umore. */
function target(race, k) {
  const ai = k.ai, o = race.karts[ai.foe];
  if (ai.roam > 0 && race.track.nodes[ai.flee]) return race.track.nodes[ai.flee];
  if (ai.mood === 'caccia' && ai.seekT > 0) return { x: ai.seenX, y: ai.seenY };
  if (ai.mood === 'caccia' && o && !o.out) {
    const d = dist(o, k), lead = Math.min(0.6, d / 500);
    // Con armi da lancio si resta a qualche metro in coda; con stella e scatto si va addosso.
    return { x: o.x + o.vx * lead, y: o.y + o.vy * lead, ram: k.starT > 0 || k.shieldT > 0 || k.boostKind === 'pepper' };
  }
  if (ai.mood === 'fuga') { const q = race.track.nodes[ai.flee]; if (q) return q; }
  const b = race.track.boxes[ai.goal];
  return b || race.track.nodes[(k.idx * 17) % race.track.nodes.length];
}

/** Pericoli vicini sul cammino: spinge il punto di mira di lato. */
function dodge(race, k, ang) {
  let push = 0;
  const c = Math.cos(ang), s = Math.sin(ang), look = (x, y, r, w) => {
    const dx = x - k.x, dy = y - k.y, f = dx * c + dy * s, l = dy * c - dx * s;
    if (f > 0 && f < 190 && Math.abs(l) < r + 24) push -= (l >= 0 ? 1 : -1) * w * (1 - f / 260);
  };
  if (k.starT > 0) return 0;
  for (const e of race.entities) {
    if (e.dead || e.type === 'moneta' || e.type === 'corona') continue;
    if ((e.owner === k.idx && e.t < 30) || mates(race.karts[e.owner], k)) continue;
    look(e.x + e.vx * 0.15, e.y + e.vy * 0.15, e.type === 'esplosione' ? e.r : 14, 0.55);
  }
  for (const h of race.track.hazards) { const st = hazardState(h, race.hazardTick + 20); if (st.active) look(st.x, st.y, h.r, 0.6); }
  return clamp(push, -0.8, 0.8);
}

/** C'è un muro, un ostacolo o un altro kart subito davanti al muso? */
function blocked(race, k) {
  const { track } = race, x = k.x + Math.cos(k.ang) * 26, y = k.y + Math.sin(k.ang) * 26;
  if (!(track.edge[((y / CELL) | 0) * GRID + ((x / CELL) | 0)] >= 15)) return true;
  if (solidsOf(track).some((o) => Math.hypot(o.x - x, o.y - y) < o.r + 15)) return true;
  return race.karts.some((o) => o !== k && !o.out && Math.hypot(o.x - x, o.y - y) < 22);
}

/** Prossimo punto lungo il grafo: il nodo più lontano della strada ancora in vista. Niente spigoli, niente zig-zag. */
function waypoint(track, k, x, y) {
  const next = routeTo(track, nearestNode(track, x, y));
  let i = entryNode(track, k.x, k.y), seen = i;
  for (let q = 0; q < 5; q++) {
    const j = next[i];
    if (j < 0 || j === i) break;
    i = j;
    if (open(track, k.x, k.y, track.nodes[i].x, track.nodes[i].y)) seen = i;
  }
  return seen;
}

export function driveBattle(race, k, out) {
  const ai = k.ai, { track } = race;
  watch(race, k);
  if (--ai.plan <= 0) {
    ai.plan = PLAN;
    const before = ai.mood;
    plan(race, k);
    if (ai.mood === 'fuga' && (before !== 'fuga' || dist(track.nodes[ai.flee] ?? k, k) < 120)) { const q = fleeSpot(race, k); ai.flee = q ? track.nodes.indexOf(q) : -1; }
  }
  roam(race, k);
  const t = target(race, k);
  let x = t.x, y = t.y;
  const way = track.nodes[ai.way];
  // Il punto intermedio si tiene finché non è raggiunto: ricalcolato a ogni tick, vicino agli spigoli cambierebbe di continuo.
  if (way && --ai.wayT > 0 && dist(way, k) > 50) { x = way.x; y = way.y; }
  else if (open(track, k.x, k.y, x, y)) ai.way = -1;
  else {
    ai.way = waypoint(track, k, x, y); ai.wayT = ai.pivot ? 60 : WAY_TICKS;
    x = track.nodes[ai.way].x; y = track.nodes[ai.way].y;
  }
  const v = Math.max(0, k.speed), d = Math.hypot(x - k.x, y - k.y), to = Math.atan2(y - k.y, x - k.x), turn = dodge(race, k, k.ang);
  if (turn) { const L = Math.max(90, Math.min(d, 160)); x = k.x + Math.cos(to + turn) * L; y = k.y + Math.sin(to + turn) * L; }
  aimAt(race, k, x, y, aim);
  out.accel = true; out.steer = aim.steer;
  // Quasi fermi, contro qualcosa e col muso dalla parte sbagliata lo sterzo non basta: giravolta sul posto, poi si riparte.
  if ((ai.pivot ? Math.abs(aim.err) > 0.4 : Math.abs(aim.err) > 0.8 && blocked(race, k)) && Math.abs(k.speed) < 60 && k.onGround && !k.spinT && ai.back <= 0 && ++ai.pivot < 90) {
    if (ai.pivot === 1 || Math.abs(aim.err) < 2.75) ai.backDir = Math.sign(aim.err);
    out.accel = true; out.brake = true; out.steer = ai.backDir;
    return;
  }
  ai.pivot = 0;
  if (unstick(k, out, aim.err)) return;

  const off = Math.abs(aim.err), cruise = cruiseSpeed(race, k);
  // Derapata per girare stretti: ha senso solo con spazio davanti e un angolo grande.
  if (!ai.dir && ai.noDrift <= 0 && k.onGround && off > 0.75 && off < 2 && d > 150 && v > cruise * 0.6 && !k.prevDrift) { ai.dir = Math.sign(aim.err); ai.dirT = 0; }
  if (ai.noDrift > 0) ai.noDrift--;
  if (ai.dir) {
    ai.dirT++;
    out.drift = true;
    if (!k.drift) out.steer = ai.dir * Math.max(0.5, out.steer * ai.dir);
    if ((!k.drift && ai.dirT > 30) || (k.drift && (aim.err * ai.dir < 0.18 || k.drift !== ai.dir))) { ai.dir = 0; ai.noDrift = 20; out.drift = false; }
  }
  // Bersaglio stretto e vicino: si rallenta invece di girarci attorno all'infinito.
  const tight = off > 0.5 ? Math.max(60, (TURN * d) / (2 * Math.sin(Math.min(off, Math.PI / 2)))) : Infinity;
  if (v > tight) { out.accel = false; out.brake = v > tight + 50; }
  else if (off > 1.3 && v > 170 && !ai.dir) { out.accel = false; out.brake = true; }
  if (k.trickOk > 0 && !k.tricked && !k.onGround) { ai.dir = 0; out.drift = !k.prevDrift && k.trickOk < 28; }
}
