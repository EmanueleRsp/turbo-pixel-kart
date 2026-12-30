// Una terra da guidare: niente conto alla rovescia, giri, oggetti o arrivo. Qui si sa vicino a quale varco (portale o porta) è ciascuno,
// si carica l'anello di chi rallenta lì davanti o ci guida dentro, e volano i birilli che qualcuno travolge.
// Il varco si apre quando l'anello è pieno, oppure subito col pulsante degli oggetti.
// config.rules.roam = { land, at?: {x, y, ang}, shut?: [indici] }: `at` è il punto da cui si riparte, `shut` i varchi chiusi, che non tirano.
import { CELL, GRID, KART_R, PHASE, SURF, TICK } from '../../constants.js';
import { sunkAt, surfOf } from '../kart.js';

const TOP = 34;                          // più in alto di così si passa sopra a varchi e birilli
const DOWN = 7 * TICK, CLEAR = 110;      // un birillo torna in piedi dopo un po', se nessuno è lì
const HIT_SPEED = 50;

/**
 * L'anello. `slow`: fino a questa velocità si carica pieno, oltre `fast` per niente. `mouth`, `aim`: chi è a meno di `mouth` dal centro e ci punta
 * il muso (la sua traiettoria passa a meno di `aim`, o di `face` se arriva di fronte) ci sta entrando: carica a qualunque velocità e viene trattenuto (`hold`: velocità per ogni
 * unità che manca al centro), o a tutto gas uscirebbe dall'altra parte prima che l'anello sia pieno. `wide`: chi ha il gas premuto carica solo se
 * la sua traiettoria passa così vicino al centro; `out`: chi si allontana più svelto di così se ne sta andando. `away`: a che distanza dal centro
 * un varco spento si riaccende.
 */
export const RING = { full: 1.1 * TICK, drop: 0.35 * TICK, slow: 85, fast: 135, mouth: 66, aim: 36, face: 54, wide: 60, out: 25, hold: 1.2, away: 164, beats: 5 };

export function init(race) {
  const { track, karts } = race, at = race.config.rules.roam.at ?? track.spawn;
  race.phase = PHASE.RACING; race.countdown = 0; race.goTick = 0;
  for (const k of karts) {
    let { x, y } = at;
    // Un punto salvato che non va più bene (mappa cambiata, file ritoccato) porta all'ingresso della terra.
    if (!clearAt(track, x, y)) ({ x, y } = track.spawn);
    Object.assign(k, { x, y, ang: at.ang });
    k.surf = surfOf(track, x, y);
  }
  // Chi riparte davanti a un varco (di ritorno da una prova) lo trova spento finché non se ne allontana: mai risucchiati due volte di fila.
  const shut = race.config.rules.roam.shut ?? [], spent = karts.map((k) => track.gates.map((g) => Math.hypot(g.x - k.x, g.y - k.y) < g.r * 1.15));
  return { near: karts.map(() => -1), was: karts.map(() => true), ring: karts.map(() => 0), brake: karts.map(() => false), spent, shut: track.gates.map((_, i) => shut.includes(i)), toys: track.toys.map(() => null) };
}

const SOLID = new Set([SURF.VOID, SURF.WATER, SURF.WALL]);
const clearAt = (track, x, y) => !SOLID.has(surfOf(track, x, y)) && track.inside[Math.floor(y / CELL) * GRID + Math.floor(x / CELL)] === 1 && sunkAt(track, x, y) === 0;

/**
 * Quanto si carica l'anello di `k` in questo istante, da 0 a 1, qualunque sia la parte da cui arriva: un varco si vede uguale da ogni lato.
 * Fermarsi o rallentare carica; cercare di andarsene no, nemmeno da fermi contro un muro: sterzo dall'altra parte, gas col muso altrove, retromarcia,
 * distanza che cresce.
 */
function pull(race, k, g) {
  const { rule } = race, input = race.inputs[k.idx], dx = g.x - k.x, dy = g.y - k.y, d = Math.hypot(dx, dy), v = Math.hypot(k.vx, k.vy);
  const c = Math.cos(k.ang), s = Math.sin(k.ang), ahead = dx * c + dy * s, left = dy * c - dx * s, miss = Math.abs(left), inward = d > 1 ? (k.vx * dx + k.vy * dy) / d : 0;
  // Il freno con cui ci si è fermati: finché lo si tiene il kart resta lì, invece di partire in retromarcia. Per quella lo si ripreme, o si sterza.
  if (!input.brake) rule.brake[k.idx] = false; else if (k.speed > 20) rule.brake[k.idx] = true;
  if (d >= g.r || (v > RING.out && input.steer * left < -0.5 * miss && miss > d * 0.2)) return 0;
  if (d < RING.mouth && miss < (Math.cos(k.ang - g.ang) < -0.8 ? RING.face : RING.aim) && ahead > 0 && !input.brake && inward > -RING.out) {
    const most = Math.max(6, ahead * RING.hold), on = k.vx * c + k.vy * s;
    if (on > most) { const slow = Math.max(most / on, 0.8); k.vx *= slow; k.vy *= slow; }
    return 1;
  }
  if (input.brake && k.speed < 20) {
    if (input.accel || !rule.brake[k.idx] || Math.abs(input.steer) > 0.5) { rule.brake[k.idx] = false; return 0; }
    k.vx = k.vy = 0;
  } else if (inward < -RING.out || (input.accel && !input.brake && (ahead < 0 || miss > RING.wide))) return 0;
  return Math.max(0, Math.min(1, (RING.fast - v) / (RING.fast - RING.slow)));
}

/** L'anello di `k` davanti al varco `near`: cresce, cala o si riempie (→ true). */
function charge(race, k, near) {
  const { rule, track } = race, was = rule.ring[k.idx];
  const gain = near >= 0 && !rule.shut[near] && !rule.spent[k.idx][near] && k.respawnT === 0 && k.z <= TOP ? pull(race, k, track.gates[near]) : 0;
  const now = Math.max(0, Math.min(1, was + (gain > 0 ? gain / RING.full : -1 / RING.drop)));
  rule.ring[k.idx] = now;
  const beat = Math.floor(now * RING.beats);
  if (gain > 0 && now < 1 && (was === 0 || beat > Math.floor(was * RING.beats))) race.emit('ring', { k: k.idx, n: near, s: beat });
  return now >= 1;
}

/** Spegne i varchi lì davanti: dopo una pausa, o chiusa la scelta, il kart non viene preso finché non si allontana. */
export function hush(race) {
  const { rule, track } = race;
  for (const k of race.karts) {
    rule.ring[k.idx] = 0;
    track.gates.forEach((g, i) => { if (Math.hypot(g.x - k.x, g.y - k.y) <= g.r * 1.15) rule.spent[k.idx][i] = true; });
  }
}

export function step(race) {
  const { rule, track, tick } = race, { gates } = track;   // prima i portali, poi le porte
  for (const k of race.karts) {
    // Tra due varchi vicini vince quello di prima finché ci si è dentro: la scheda non deve saltare dall'uno all'altro.
    const held = rule.near[k.idx], d = (g) => Math.hypot(g.x - k.x, g.y - k.y);
    let near = held >= 0 && d(gates[held]) < gates[held].r * 1.15 ? held : -1;
    if (near < 0) gates.forEach((g, i) => { if (d(g) < g.r && (near < 0 || d(g) < d(gates[near]))) near = i; });
    if (near !== held) rule.ring[k.idx] = 0;
    rule.near[k.idx] = near;
    gates.forEach((g, i) => { if (rule.spent[k.idx][i] && d(g) > RING.away) rule.spent[k.idx][i] = false; });
    const full = charge(race, k, near);
    const down = !!race.inputs[k.idx].item, press = down && !rule.was[k.idx];
    rule.was[k.idx] = down;
    if (full || (press && near >= 0 && k.respawnT === 0)) {
      const door = near >= track.portals.length;
      // Spento: se la scelta si chiude o si torna qui, il varco non riprende il kart da solo.
      rule.ring[k.idx] = 0; rule.spent[k.idx][near] = true;
      race.emit(door ? 'door' : 'portal', { k: k.idx, n: door ? near - track.portals.length : near });
    }
    if (k.respawnT > 0 || k.z > TOP) continue;
    track.toys.forEach((o, i) => {
      if (rule.toys[i] || Math.hypot(o.x - k.x, o.y - k.y) > KART_R + o.r) return;
      const v = Math.hypot(k.vx, k.vy);
      if (v < HIT_SPEED) return;
      // Vola nel verso del kart, un po' di lato: la parte da cui è stato preso decide quale.
      const side = Math.sign((o.x - k.x) * -k.vy + (o.y - k.y) * k.vx) || 1, spread = side * (0.15 + ((i * 7) % 5) * 0.08);
      const c = Math.cos(spread), s = Math.sin(spread);
      rule.toys[i] = { t: tick, vx: (k.vx * c - k.vy * s) * 1.15, vy: (k.vx * s + k.vy * c) * 1.15 };
      race.emit('toy', { k: k.idx, toy: i, x: o.x, y: o.y, pow: Math.min(1, v / 400) });
    });
  }
  track.toys.forEach((o, i) => {
    const f = rule.toys[i];
    if (f && tick - f.t > DOWN && race.karts.every((k) => Math.hypot(k.x - o.x, k.y - o.y) > CLEAR)) rule.toys[i] = null;
  });
}

/** Non finisce mai: si esce da un portale o dalla pausa. */
export const over = () => false;

const G = 520, HOP = 170;
/** Dov'è un birillo colpito dopo `t` secondi: {x, y, z, rot, scale}; null quando è sparito. Funzione pura, per il disegno. */
export function toyFlight(o, f, t) {
  if (t > 1.5) return null;
  let z = HOP * t - (G * t * t) / 2, go = t;
  const land = (2 * HOP) / G;
  if (t > land) { const u = t - land, v = HOP * 0.42; z = Math.max(0, v * u - (G * u * u) / 2); go = land + u * 0.55; }
  return { x: o.x + f.vx * go, y: o.y + f.vy * go, z, rot: t * 9 * (f.vx > 0 ? 1 : -1), scale: t > 1.1 ? Math.max(0.05, 1 - (t - 1.1) / 0.4) : 1 };
}
