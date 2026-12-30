// Movimento delle entità, tipo per tipo.
import { DT, GRAVITY, SURF } from '../../constants.js';
import { angleDiff, approach, clamp, wrapAngle } from '../../math.js';
import { BLAST, CORONA, DISC_BOUNCES, FIRE_BOUNCES, LIFE, POWER, SPEED, bombBlast, cruise } from './tuning.js';
import { advance, clearLine, hasPath, isHole, nearestSeg, pathAt, pathGap, signedGap, solids, surfOf, wallNormal } from './world.js';
import { ENTITIES } from '../duel/entities.js';
import { isActive, isJuggernaut, isSolid, leaderOf } from './state.js';
import { mates } from '../teams.js';
import { hitKart, isUntouchable } from '../kart.js';
import { detonate, kill } from './spawn.js';
import { canSee } from './veil.js';

const STEP = 5;               // passo massimo contro i muri, spessi 12 unità
const WALL_TOP = 34;          // sopra questa quota si passa oltre i muri
const HUNT_NEAR = 240;        // distanza di mira diretta del cercatore
const TURN_PATH = 0.17, TURN_AIM = 0.22;

/** Sposta sul piano fermandosi sugli ostacoli. `onWall(normale)` decide: vero = continua. */
function slide(race, e, onWall) {
  const { track } = race, dist = Math.hypot(e.vx, e.vy) * DT, n = Math.max(1, Math.ceil(dist / STEP));
  for (let i = 0; i < n && !e.dead; i++) {
    const nx = e.x + (e.vx * DT) / n, ny = e.y + (e.vy * DT) / n;
    let nrm = null;
    if (e.z < WALL_TOP) {
      if (surfOf(track, nx, ny) === SURF.WALL) nrm = wallNormal(track, nx, ny, e.x, e.y);
      else for (const o of solids(track)) {
        const dx = nx - o.x, dy = ny - o.y, r = o.r + e.r * 0.5;
        if (dx * dx + dy * dy >= r * r) continue;
        const l = Math.hypot(dx, dy) || 1;
        if (e.vx * dx + e.vy * dy < 0) nrm = { x: dx / l, y: dy / l };
        break;
      }
    }
    if (nrm) { if (!onWall(nrm)) return; } else { e.x = nx; e.y = ny; }
  }
}

function reflect(e, nrm, keep = 1) {
  const d = e.vx * nrm.x + e.vy * nrm.y;
  if (d < 0) { e.vx -= 2 * d * nrm.x; e.vy -= 2 * d * nrm.y; } else { e.vx = -e.vx; e.vy = -e.vy; }
  e.vx *= keep; e.vy *= keep;
}
const stop = (e) => { e.vx = 0; e.vy = 0; return false; };

/** Gravità e contatto col suolo. Restituisce true nel tick in cui tocca terra; nel vuoto l'entità sparisce. */
function fall(race, e) {
  if (e.z > 0 || e.vz > 0) {
    e.vz -= GRAVITY * DT;
    e.z += e.vz * DT;
    if (e.z > 0) return false;
  }
  const landed = e.vz !== 0;
  e.z = 0;
  if (isHole(surfOf(race.track, e.x, e.y))) kill(race, e);
  return landed;
}

/** Le rampe lanciano anche ciò che ci corre sopra nel verso giusto. */
function ramp(race, e) {
  if (e.z > 0) return;
  const s = surfOf(race.track, e.x, e.y);
  if (s !== SURF.RAMP && s !== SURF.GLIDE) return;
  for (const r of race.track.ramps || []) {
    const dx = e.x - r.x, dy = e.y - r.y, c = Math.cos(r.ang), n = Math.sin(r.ang);
    if (Math.abs(dx * c + dy * n) > r.l / 2 + 4 || Math.abs(dy * c - dx * n) > r.w / 2 + 4) continue;
    if (e.vx * c + e.vy * n > 60) e.vz = Math.min(r.power, 240);
    return;
  }
}

function bounceOrDie(race, e, max) {
  return (nrm) => {
    if (++e.n > max) { kill(race, e); return false; }
    if (e.skip >= 0) e.skip = -1; // da un muro torna anche contro chi l'ha lanciato, come sempre
    reflect(e, nrm);
    e.ang = Math.atan2(e.vy, e.vx);
    race.emit('shellBounce', { k: -1, eid: e.eid, etype: e.type, x: e.x, y: e.y });
    return true;
  };
}

function stepLitter(race, e) { // ciò che resta a terra ad aspettare: buccia, moneta, cassa, ampolla
  if (e.state === 'terra' && !e.vx && !e.vy && !(e.z > 0)) return;
  slide(race, e, () => stop(e));
  if (!fall(race, e) || e.dead) return;
  if (e.type === 'moneta' && e.vz < -70) { e.vz *= -0.45; e.vx *= 0.5; e.vy *= 0.5; return; }
  e.vz = 0; e.state = 'terra'; stop(e);
}

function stepBomb(race, e) {
  slide(race, e, (nrm) => { reflect(e, nrm, 0.4); return false; });
  if (fall(race, e) && !e.dead) {
    if (e.vz < -90) { e.vz *= -0.35; e.vx *= 0.45; e.vy *= 0.45; } else { e.vz = 0; e.state = 'terra'; }
  }
  if (e.state === 'terra') { e.vx = approach(e.vx, 0, Math.abs(e.vx) * 0.12 + 0.5); e.vy = approach(e.vy, 0, Math.abs(e.vy) * 0.12 + 0.5); }
  if (e.ttl <= 1 && !e.dead) detonate(race, e, bombBlast(e.pow));
}

function stepDisc(race, e) {
  ramp(race, e);
  slide(race, e, bounceOrDie(race, e, DISC_BOUNCES));
  if (e.dead) return;
  if (fall(race, e)) e.vz = 0;
}

/**
 * Il dischetto potente ha colpito `hit`: perde il potere e cerca il più vicino davanti alla sua corsa, puntando dove sarà; senza nessuno
 * prosegue dritto. `mask`: chi ha già colpito; `skip`: chi l'ha lanciato, fino al prossimo muro.
 */
export function ricochet(race, e, hit) {
  const own = race.karts[e.owner], speed = Math.hypot(e.vx, e.vy), course = Math.atan2(e.vy, e.vx);
  e.pow = false; e.mask = 1 << hit.idx; e.skip = e.owner;
  let best = POWER.leap, to = course;
  for (const o of race.karts) {
    if (o === hit || o === own || mates(own, o) || !isSolid(o) || isUntouchable(o) || !canSee(own, o) || Math.abs(o.z - e.z) > 20) continue;
    const d = Math.hypot(o.x - e.x, o.y - e.y);
    if (d >= best || Math.abs(angleDiff(Math.atan2(o.y - e.y, o.x - e.x), course)) > POWER.cone) continue;
    let x = o.x, y = o.y;
    for (let i = 0; i < 4; i++) { const eta = Math.hypot(x - e.x, y - e.y) / (speed || 1); x = o.x + o.vx * eta; y = o.y + o.vy * eta; }
    if (clearLine(race.track, e.x, e.y, x, y)) { best = d; to = Math.atan2(y - e.y, x - e.x); }
  }
  e.ang = to; e.vx = Math.cos(to) * speed; e.vy = Math.sin(to) * speed;
  race.emit('shellBounce', { k: -1, eid: e.eid, etype: e.type, x: e.x, y: e.y });
}

function stepFire(race, e) {
  slide(race, e, bounceOrDie(race, e, FIRE_BOUNCES));
  if (!e.dead && fall(race, e)) e.vz = 95;
}

function steer(e, want, turn, speed) {
  e.ang = wrapAngle(e.ang + clamp(angleDiff(want, e.ang), -turn, turn));
  e.vx = Math.cos(e.ang) * speed; e.vy = Math.sin(e.ang) * speed;
}

function stepHunter(race, e) {
  const { track } = race, t = race.karts[e.target], speed = Math.hypot(e.vx, e.vy), path = hasPath(track);
  let hover = false; // sostenuto dalla pista mentre la segue
  if (e.state !== 'dritto' && (!t || !isActive(t))) e.state = 'dritto';
  // Il bersaglio è diventato invisibile: lo perde e tira dritto dove stava andando.
  if (e.state !== 'dritto' && !canSee(race.karts[e.owner], t)) { e.state = 'dritto'; e.target = -1; e.ttl = Math.min(e.ttl, LIFE.cacciatoreDritto); }
  if (e.state !== 'dritto') {
    const d = Math.hypot(t.x - e.x, t.y - e.y);
    if (path) e.seg = nearestSeg(track, e.x, e.y, e.seg);
    const gap = path ? signedGap(track, e.seg, t.seg) : 0;
    // Superato il bersaglio (un salto, un taglio), non torna indietro.
    if (path && gap < -48 && gap > -500 && d > 60) e.state = 'dritto';
    else if (e.t % 3 === 0 || e.state === 'mira') {
      const near = d < (path ? HUNT_NEAR : 1100) && Math.abs(gap) < 420;
      e.state = near && clearLine(track, e.x, e.y, t.x, t.y) ? 'mira' : 'via';
    }
  }
  if (e.state === 'mira') {
    // Anticipa appena il movimento, altrimenti in curva gli resterebbe in coda.
    const eta = Math.min(0.35, Math.hypot(t.x - e.x, t.y - e.y) / (speed || 1));
    steer(e, Math.atan2(t.y + t.vy * eta * 0.5 - e.y, t.x + t.vx * eta * 0.5 - e.x), TURN_AIM, speed);
  } else if (e.state === 'via' && path) {
    const c = pathAt(track, e.seg + 4);
    steer(e, Math.atan2(c.y - e.y, c.x - e.x), TURN_PATH, speed);
    hover = true;
  } else ramp(race, e);
  slide(race, e, () => { kill(race, e); return false; });
  if (e.dead) return;
  // Seguendo la pista attraversa anche i vuoti che il bersaglio supera in planata.
  if (hover && isHole(surfOf(track, e.x, e.y))) { e.z = approach(e.z, 16, 2.5); e.vz = 0; } else if (fall(race, e)) e.vz = 0;
}

/** La corona potente vola bassa: chi incontra sulla strada del primo va in testacoda. */
function sweep(race, e, lead) {
  const own = race.karts[e.owner];
  for (const o of race.karts) {
    if (o === lead || o === own || mates(own, o) || !isSolid(o) || isJuggernaut(o) || Math.abs(o.z - e.z) > 40) continue;
    if ((o.x - e.x) ** 2 + (o.y - e.y) ** 2 < POWER.sweep ** 2) hitKart(race, o, 'spin', { by: e.owner, item: 'corona' });
  }
}

function stepCorona(race, e) {
  const { track } = race, base = cruise(race);
  if (e.state === 'volo') {
    const lead = leaderOf(race);
    if (!lead) { kill(race, e); return; }
    e.target = lead.idx;
    const gap = pathGap(track, e.p, lead.seg);
    e.p = advance(track, e.p, Math.min(base * SPEED.corona * DT, gap + 8));
    const c = pathAt(track, e.p);
    e.ox *= 0.94; e.oy *= 0.94;
    const px = e.x, py = e.y;
    e.x = c.x + e.ox; e.y = c.y + e.oy; e.z = approach(e.z, e.pow ? POWER.coronaZ : CORONA.z, 1.5);
    e.vx = (e.x - px) / DT; e.vy = (e.y - py) / DT; e.ang = c.ang;
    if (e.pow) sweep(race, e, lead);
    // In planata o su una scorciatoia il primo è lontano dal centro: vale anche l'ascissa raggiunta.
    if (Math.hypot(lead.x - e.x, lead.y - e.y) < CORONA.reach || gap < 24) { e.state = 'gira'; e.n = 0; e.vx = e.vy = 0; }
    return;
  }
  const t = race.karts[e.target];
  if (!t || !isActive(t)) { detonate(race, e, BLAST.corona); return; }
  e.n++;
  if (e.state === 'gira') {
    const a = e.n * 0.24, ease = Math.min(1, e.n / 12);
    e.x += (t.x + Math.cos(a) * CORONA.ring - e.x) * (0.35 + 0.65 * ease);
    e.y += (t.y + Math.sin(a) * CORONA.ring - e.y) * (0.35 + 0.65 * ease);
    e.z = CORONA.z + Math.max(0, t.z); e.ang = wrapAngle(a);
    if (e.n >= CORONA.spin && !(t.respawnT > 0)) { e.state = 'tuffo'; e.n = 0; e.ox = t.x; e.oy = t.y; }
    return;
  }
  // Il punto d'impatto rincorre il bersaglio alla sua andatura normale: solo uno scatto ben tempestivo lo lascia indietro.
  const dx = t.x - e.ox, dy = t.y - e.oy, d = Math.hypot(dx, dy), step = Math.min(d, base * 1.12 * DT);
  if (d > 0) { e.ox += (dx / d) * step; e.oy += (dy / d) * step; }
  const u = 1 / Math.max(1, CORONA.dive - e.n);
  e.x += (e.ox - e.x) * u; e.y += (e.oy - e.y) * u; e.z += (Math.max(0, t.z) - e.z) * u;
  if (e.n >= CORONA.dive) detonate(race, e, BLAST.corona);
}

const OUT_TICKS = 40;
function stepBoomerang(race, e) {
  const home = race.karts[e.owner], base = cruise(race);
  if (e.state === 'va') {
    if (e.t > OUT_TICKS - 14) { e.vx *= 0.93; e.vy *= 0.93; }
    slide(race, e, () => { turnBack(e); return false; });
    if (e.t >= OUT_TICKS) turnBack(e);
  } else {
    if (!home || home.out) { kill(race, e); return; }
    const dx = home.x - e.x, dy = home.y - e.y, d = Math.hypot(dx, dy) || 1;
    const v = Math.max(base * SPEED.boomerang, home.speed + 200) * Math.min(1, 0.3 + e.n * 0.05);
    e.n++;
    // Al ritorno passa sopra a muri e vuoti: deve poter tornare da chiunque lo aspetti.
    e.vx = (dx / d) * v; e.vy = (dy / d) * v;
    if (d < 26 + v * DT) { kill(race, e, true); return; }
    e.x += e.vx * DT; e.y += e.vy * DT;
  }
  e.z = approach(e.z, Math.max(6, home ? home.z * (e.state === 'va' ? 0 : 1) : 0), 3);
  e.ang = wrapAngle(e.ang + 0.5);
}
function turnBack(e) {
  if (e.state === 'torna') return;
  e.state = 'torna'; e.n = 0; e.mask = 0; // azzerata: può colpire di nuovo gli stessi al ritorno
}

const STEPPERS = {
  buccia: stepLitter, moneta: stepLitter, bomba: stepBomb, disco: stepDisc, fuoco: stepFire,
  cacciatore: stepHunter, corona: stepCorona, boomerang: stepBoomerang, esplosione() {},
  cassa: stepLitter, ampolla: stepLitter,
};

export function stepEntities(race) {
  for (const e of race.entities) {
    if (e.dead) continue;
    e.t++;
    const own = ENTITIES[e.type];
    (own ? own.step : STEPPERS[e.type])?.(race, e);
    if (!e.dead && --e.ttl <= 0) kill(race, e, e.type === 'esplosione' || !!own?.quiet);
  }
}
