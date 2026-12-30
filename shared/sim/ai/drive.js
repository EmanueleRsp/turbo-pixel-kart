// Guida in gara: segue il binario scelto, derapa, frena, salta, plana, prende le scorciatoie e si sblocca.
import { DRIFT_LEVELS, MODE, PHASE, isFast } from '../../constants.js';
import { approach, clamp } from '../../math.js';
import { cruiseSpeed } from '../kart.js';
import { TAIL, along, courseOf, deadly, lateral, projectOn, surfAtXY } from './course.js';
import { brakingLimit, cutFits, roomToRun } from './fast.js';
import { chooseLane, laneAt } from './lanes.js';
import { pilotOf } from './persona.js';
import { aimAt, cornerSpeed } from './wheel.js';

const THINK = 8;                       // tick tra due scelte di corsia
const LANE_SPEED = 2.6;                // unità al tick con cui si cambia corsia
const DRIFT_ARC = 0.62;                // curva minima (radianti) per cui vale la pena derapare
const STUCK_TICKS = 55, BACK_TICKS = 46;

const aim = { steer: 0, turn: 0, err: 0, need: 0 };
const spot = { x: 0, y: 0, i: 0 };

/** Punto a `d` unità davanti sulla corsia corrente; oltre la fine di una scorciatoia prosegue sulla strada. */
function ahead(course, ai, k, d) {
  let r = course.rails[ai.rail], i = ai.i + Math.round(d / r.step);
  if (!r.closed) {
    if (i >= r.n) { i = r.outI + TAIL + (i - r.n); r = course.rails[0]; }
    else if (ai.i === 0) { // non ancora entrati: la distanza dall'imbocco conta come strada da fare
      i = Math.max(0, i - Math.round(Math.hypot(r.x[0] - k.x, r.y[0] - k.y) / r.step));
    }
  }
  if (r.closed) i = ((i % r.n) + r.n) % r.n;
  const lat = laneAt(r, i, ai.off);
  spot.x = r.x[i] + r.nx[i] * lat; spot.y = r.y[i] + r.ny[i] * lat; spot.i = i;
  return spot;
}

// --- Binari ---------------------------------------------------------------------------------------------------------
function follow(race, k, course) {
  const ai = k.ai, main = course.rails[0];
  if (k.respawnT > 0 || k.bulletT > 0) { ai.rail = 0; ai.cut = -1; ai.i = k.seg; ai.dir = 0; return; }
  if (ai.rail > 0) {
    const r = course.rails[ai.rail];
    ai.i = projectOn(r, k.x, k.y, ai.i, 3, 8);
    const far = Math.hypot(k.x - r.x[ai.i], k.y - r.y[ai.i]);
    if (ai.i >= r.n - 3 || (ai.i > 2 && far > r.hw + 90) || far > 420) { ai.rail = 0; ai.cut = -1; ai.i = k.seg; }
    return;
  }
  ai.i = k.seg;
  if ((race.tick + k.idx) % 16 === 0 && k.onGround && rejoin(race.track, k, course)) return;
  if (ai.cut > 0) {
    const r = course.rails[ai.cut], ds = along(main, ai.i, r.inI);
    if (ds < -60) ai.cut = -1;
    else if (ds < (r.lead - 2) * main.step) { if (commit(race, k, r)) { ai.rail = ai.cut; ai.i = 0; } else ai.cut = -1; }
    return;
  }
  for (let c = 1; c < course.rails.length; c++) {
    const r = course.rails[c], ds = along(main, ai.i, r.inI);
    if (ds > 640 || ds < 420 || ai.cutAsk === c) continue;
    ai.cutAsk = c;
    if (wantsCut(race, k, r)) ai.cut = c;
  }
  if (ai.cutAsk > 0 && Math.abs(along(main, ai.i, course.rails[ai.cutAsk].inI)) > 900) ai.cutAsk = -1;
}

/** Chi si ritrova dentro una scorciatoia senza seguirla (colpito, fine del razzo, subentrato a un giocatore) la riprende da lì. */
function rejoin(track, k, course) {
  const main = course.rails[0], i = k.ai.i, off = Math.hypot(k.x - main.x[i], k.y - main.y[i]);
  if (off < track.path[i].hw + 30) return false;
  for (let c = 1; c < course.rails.length; c++) {
    const r = course.rails[c];
    let best = -1, bd = r.hw + 24;
    for (let j = 0; j < r.n - 4; j++) { const d = Math.hypot(k.x - r.x[j], k.y - r.y[j]); if (d < bd) { bd = d; best = j; } }
    if (best < 0) continue;
    k.ai.rail = c; k.ai.cut = c; k.ai.i = best; k.ai.dir = 0;
    return true;
  }
  return false;
}

const PEPPERS = new Set(['peperone', 'peperone3', 'peperoneoro', 'stella']);
/** Turbo che si può accendere sull'erba: in mano e pronto. */
const hasRush = (k) => k.starT > 100 || k.pepperT > 60 || (!!k.items[0] && !(k.roulette[0] > 0) && !k.held && !k.orbit && PEPPERS.has(k.items[0].id));

function wantsCut(race, k, r) {
  const skill = k.skill ?? 0.6;
  if (k.finished || k.shrinkT > 60 || k.spinT > 0 || !cutFits(race, k, r)) return false;
  if (r.needsBoost) return hasRush(k) && race.rng.next() < 0.45 + 0.6 * skill;
  return race.rng.next() < 0.15 + 0.35 * skill + 0.35 * pilotOf(k).cuts;
}
/** Ultimo controllo all'imbocco: il turbo c'è ancora? E a 200cc, planando col turbo non si frena: si tirerebbe dritto. */
const commit = (race, k, r) => k.spinT === 0 && k.speed > 120 && (!r.needsBoost || hasRush(k)) && !(isFast(race.config.cc) && k.gliding && k.speed > cruiseSpeed(race, k) * 1.2);

// --- Derapata -------------------------------------------------------------------------------------------------------
function wantsDrift(race, k, r, v) {
  const ai = k.ai;
  if (ai.noDrift > 0 || !k.onGround || k.gliding || ai.slipKind === 'dritto' || v < cruiseSpeed(race, k) * 0.6 || k.inkT > 0 && (k.idx + race.tick >> 6) % 3 === 0) return 0;
  // Fuori traiettoria e con lo sterzo già al limite: derapare è l'unico modo di stringere.
  if (Math.abs(aim.need) > 1.3 && Math.abs(aim.err) > 0.36 && Math.abs(aim.err) < 1.4 && (k.skill ?? 0.6) > 0.3) return Math.sign(aim.err);
  // Il saltello dura circa un quarto di secondo: si imposta la derapata guardando dove si atterrerà.
  const j = ai.i + Math.round((v * 0.24) / r.step);
  if (!r.closed && j >= r.n - 4) return 0;
  const i = r.closed ? j % r.n : j, arc = r.arc[i], skill = k.skill ?? 0.6;
  const least = DRIFT_ARC + 0.5 * (1 - skill) + 0.25 * (1 - pilotOf(k).drift);
  const d = Math.sign(arc);
  // Chi sta ancora puntando dall'altra parte (uscita da un taglio, rientro in corsia) prima si raddrizza.
  return Math.abs(arc) < least || Math.abs(r.curv[i]) < 1 / 560 || aim.err * d < -0.06 ? 0 : d;
}

function handleDrift(race, k, r, v, out) {
  const ai = k.ai, skill = k.skill ?? 0.6;
  if (ai.noDrift > 0) ai.noDrift--;
  if (!ai.dir) {
    const d = wantsDrift(race, k, r, v);
    if (!d || k.prevDrift) return;
    ai.dir = d; ai.dirT = 0; ai.over = 0;
  }
  ai.dirT++;
  out.drift = true;
  if (!k.drift) {
    // In aria dopo il saltello, o appena a terra: basta tenere lo sterzo dal lato giusto.
    out.steer = ai.dir * Math.max(0.42, out.steer * ai.dir);
    if (ai.dirT > 34 || (k.trickOk > 0 && !k.tricked)) endDrift(k);
    return;
  }
  if (k.drift !== ai.dir) { endDrift(k); return; }
  // Lo sterzo che servirebbe è oltre il massimo controsterzo: la curva è finita, si sta entrando troppo.
  ai.over = aim.need * k.drift < -1.25 ? ai.over + 1 : Math.max(0, ai.over - 1);
  const next = clamp(ai.i + Math.round((v * 0.16) / r.step), 0, r.closed ? Infinity : r.n - 1) % r.n, left = r.arc[next] * k.drift;
  const nearly = k.driftLv < 3 && DRIFT_LEVELS[k.driftLv].charge - k.charge < 14 && skill > 0.35;
  if (ai.over > (nearly ? 12 : 5) || (left < 0.1 && aim.err * k.drift < 0.16 && !nearly) || k.spinT > 0) endDrift(k, 14);
}
function endDrift(k, wait = 8) { k.ai.dir = 0; k.ai.dirT = 0; k.ai.noDrift = wait; }

// --- Velocità -------------------------------------------------------------------------------------------------------
function handleSpeed(race, k, r, v, out) {
  const ai = k.ai, skill = k.skill ?? 0.6, reach = 40 + v * 0.42, drifting = k.drift !== 0 || ai.dir !== 0, fast = isFast(race.config.cc);
  let limit = Infinity;
  if (fast) limit = brakingLimit(race, k, r, v, drifting);
  else for (let d = 16; d < reach; d += 32) {
    const j = ai.i + Math.round(d / r.step);
    if (!r.closed && j >= r.n) break;
    const i = r.closed ? j % r.n : j;
    // Chi non è bravo frena un po' prima del necessario.
    limit = Math.min(limit, cornerSpeed(race, k, r.curv[i], drifting || Math.abs(r.arc[i]) > 0.9) * (0.94 + 0.12 * skill) + Math.max(0, d - 40) * 0.7);
  }
  // Verso un salto si alza il gas quando si è ancora dritti: chi stacca più forte della crociera atterra lungo, sul muro esterno.
  const leap = k.onGround && r.leap?.[ai.i] > 0;
  if (leap) limit = Math.min(limit, cruiseSpeed(race, k) * 0.95);
  const off = Math.abs(aim.err);
  if (off > 1.1 && v > 120) limit = Math.min(limit, 130);
  // Tutto sterzo e ancora non basta: si sta andando larghi.
  if (fast && k.onGround && Math.abs(aim.need) > 1.8 && v > cruiseSpeed(race, k) * 0.6) limit = Math.min(limit, v * 0.9);
  // Col turbo acceso alzare il gas non basta: il kart spinge da solo.
  const slack = leap ? 1.02 : fast ? (k.boostT > 0 ? 1 : 1.05) : 1.12;
  if (v > limit * slack) { out.accel = false; out.brake = true; } else if (v > limit) out.accel = false;
}

/** Sull'orlo: se tra poco si cade, si molla la derapata, si torna verso il centro e semmai si frena. */
function avoidEdge(race, k, r, v, out) {
  const ai = k.ai;
  if (!k.onGround || !r.drop[ai.i] || v < 60) return;
  const t = race.track, look = (s) => deadly(surfAtXY(t, k.x + k.vx * s, k.y + k.vy * s)), d = lateral(r, ai.i, k.x, k.y);
  const outside = d < r.lo[ai.i] - 12 ? -1 : d > r.hi[ai.i] + 12 ? 1 : 0;
  if (!outside && Math.abs(d) < 34) return; // il vuoto è davanti, non di fianco: è un salto
  const soon = look(0.2) || look(0.34);
  if (!soon && !(outside && (look(0.48) || look(0.62)))) return;
  if (ai.dir) endDrift(k, 20);
  out.drift = false;
  out.steer = clamp(out.steer - Math.sign(outside || d) * 0.8, -1, 1);
  if ((outside || look(0.2)) && !r.leap?.[ai.i]) { out.accel = false; out.brake = true; } // verso una rampa non si frena: si staccherebbe di traverso
}

// --- Aria -----------------------------------------------------------------------------------------------------------
function handleAir(race, k, r, out) {
  const ai = k.ai, skill = k.skill ?? 0.6;
  if (k.trickOk > 0 && !k.tricked) {
    if (!ai.trick && isFast(race.config.cc) && !roomToRun(race, k, r)) ai.trick = -1;
    if (!ai.trick) ai.trick = race.rng.next() < 0.25 + 0.75 * skill ? Math.round(race.rng.range(3, 24 - 14 * skill)) + 1 : -1;
    ai.dir = 0;
    out.drift = ai.trick > 0 && --ai.trick === 0 && !k.prevDrift;
    if (ai.trick === 0 && !out.drift) ai.trick = 1; // il tasto era ancora giù: si riprova al prossimo tick
    if (out.drift) ai.trick = -1;
  } else if (k.onGround) ai.trick = 0;
  if (!k.gliding) {
    // Dopo un salto si atterra già in derapata se la strada piega subito: il tasto va tenuto giù prima di toccare terra.
    const j = ai.i + Math.round((k.speed * 0.25) / r.step), i = r.closed ? j % r.n : Math.min(j, r.n - 1), arc = r.arc[i];
    if ((ai.trick === -1 || k.tricked || !k.trickOk) && k.vz < 0 && !k.hopT && ((Math.abs(arc) > 0.8 && aim.err * arc > 0) || Math.abs(aim.err) > 0.4)) {
      ai.dir = Math.sign(aim.err); ai.dirT = 0;
      out.drift = true; out.steer = ai.dir * Math.max(0.5, out.steer * ai.dir);
    }
    return;
  }
  // Si picchia solo quando sotto e davanti c'è di nuovo strada; altrimenti ci si lascia sostenere.
  const t = race.track, fall = Math.max(0.25, Math.min(1, k.z / 130));
  let hole = false;
  for (let s = 0; s <= fall + 0.15 && !hole; s += 0.12) hole = deadly(surfAtXY(t, k.x + k.vx * s, k.y + k.vy * s));
  out.brake = false; out.accel = true;
  out.aim = hole ? (k.z < 40 ? -1 : 0) : skill > 0.3 ? 1 : 0;
}

// --- Incastri -------------------------------------------------------------------------------------------------------
/** true se sta facendo manovra e i comandi sono già decisi. `err`: angolo tra il muso e la meta. */
export function unstick(k, out, err) {
  const ai = k.ai;
  if (k.spinT > 0 || k.respawnT > 0 || k.bulletT > 0 || k.stallT > 0 || k.squashT > 100) { ai.stuck = 0; return false; }
  if (ai.back > 0) {
    ai.back--;
    out.accel = false; out.brake = true; out.drift = false; out.steer = ai.backDir;
    return true;
  }
  if (Math.abs(err) > 1.9 && k.speed < 70 && k.onGround) { // girato dalla parte sbagliata: ci si ferma e si fa la giravolta sul posto
    out.accel = k.speed < 42; out.brake = k.speed > -42; out.drift = false; out.steer = Math.sign(err);
    if (++ai.stuck < STUCK_TICKS * 2) return true;
  }
  ai.stuck = Math.abs(k.speed) < 42 ? ai.stuck + 1 : Math.max(0, ai.stuck - 3);
  if (ai.stuck === 0) ai.jams = Math.max(0, ai.jams - 0.01);
  if (ai.stuck < STUCK_TICKS) return false;
  ai.stuck = 0; ai.jams += 1;
  // In retromarcia lo sterzo è invertito: si gira dal lato opposto per finire col muso verso la meta. Se non basta, si prova l'altro.
  ai.backDir = (err >= 0 ? -1 : 1) * (ai.jams > 2.5 ? -1 : 1);
  ai.back = Math.round(BACK_TICKS * Math.min(2, 0.6 + ai.jams * 0.4));
  return false;
}

// --- Insieme --------------------------------------------------------------------------------------------------------
export function driveRace(race, k, out) {
  const ai = k.ai, course = courseOf(race.track, race.config.cc);
  follow(race, k, course);
  const r = course.rails[ai.rail], v = Math.max(0, k.speed);
  if (--ai.think <= 0) { ai.think = THINK; ai.want = chooseLane(race, k, course); }
  ai.off = approach(ai.off, ai.want + (ai.slipKind === 'largo' ? ai.side * 46 : 0), LANE_SPEED * (0.6 + v / 600));

  let look = 46 + v * (k.gliding ? 0.5 : 0.3) + (ai.slipKind === 'distratto' ? 60 : 0);
  if (r.leap?.[ai.i]) { // verso un salto si mira lontano, ma solo da dentro la fascia sicura
    const d = lateral(r, ai.i, k.x, k.y);
    if (!k.onGround || (d > r.lo[ai.i] - 8 && d < r.hi[ai.i] + 8)) look = Math.max(look, r.leap[ai.i]);
  }
  const p = ahead(course, ai, k, look);
  aimAt(race, k, p.x, p.y, aim);
  out.accel = true; out.steer = aim.steer;
  if (race.phase !== PHASE.COUNTDOWN && unstick(k, out, aim.err)) return;
  handleDrift(race, k, r, v, out);
  handleSpeed(race, k, r, v, out);
  avoidEdge(race, k, r, v, out);
  if (!k.onGround) handleAir(race, k, r, out); else ai.trick = 0;
}

/** Tratto dritto davanti per `d` unità: lì un turbo rende davvero. */
export function straightAhead(race, k, d) {
  if (race.config.mode === MODE.BATTLE) return true;
  const r = courseOf(race.track, race.config.cc).rails[k.ai.rail];
  if (isFast(race.config.cc)) return roomToRun(race, k, r);
  const m = Math.round(d / r.step);
  let bend = 0;
  for (let q = 1; q <= m; q += 2) {
    const j = k.ai.i + q;
    if (!r.closed && j >= r.n) break;
    bend += Math.abs(r.curv[r.closed ? j % r.n : j]) * 2 * r.step;
  }
  return bend < 0.55;
}
