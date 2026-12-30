// Uso degli oggetti: chi ho davanti e dietro, che cosa mi minaccia, quando premere e quando tenere lo scudo.
import { CELL, GRID, ITEMS, MAX_COINS, MODE } from '../../constants.js';
import { angleDiff, clamp, lerp } from '../../math.js';
import { cruiseSpeed, isUntouchable } from '../kart.js';
import { MOLLA, SPEED, T, cruise, ROULETTE, ROULETTE_MIN } from '../items/tuning.js';
import { leapSpeed } from '../items/effects.js';
import { orbId } from '../items/guards.js';
import { mates } from '../teams.js';
import { POWERED, powerOn, powersUp } from '../items/power.js';
import { clearLine } from '../items/world.js';
import { along, courseOf } from './course.js';
import { straightAhead } from './drive.js';
import { cutFits } from './fast.js';
import { crowded } from '../truce.js';
import { pilotOf } from './persona.js';
import { sees, stalked } from './sight.js';

const NONE = 0, FRONT = 1, BACK = -1, PLAIN = 2;
const HOLDABLE = new Set(['buccia', 'disco', 'cacciatore', 'bomba', 'cassa', 'ampolla']);
const EVERY = 4;                         // tick tra due valutazioni
const LONG = 18 * 60;                    // oltre questo tempo un oggetto da lancio si usa comunque, se serve il posto

// Nel gruppo un'arma si tiene qualche secondo come scudo prima di cercare il tiro: un po' di più per chi comincia.
const WEAPONS = new Set(['disco', 'cacciatore', 'bomba', 'fuoco', 'boomerang', 'pianta', 'ampolla', 'disco3', 'cacciatore3']);
const HOLD = 300;                        // tick, per un bot perfetto e di carattere medio

const S = { front: null, frontD: 0, miss: 0, rear: null, rearD: 0, rearMiss: 0, near: 0, red: Infinity, blue: null, orb: Infinity };

/** Fotografia di avversari e pericoli attorno al kart. */
function scan(race, k) {
  S.front = S.rear = S.blue = null; S.frontD = S.rearD = S.red = S.orb = Infinity; S.miss = S.rearMiss = Infinity; S.near = 0;
  const c = Math.cos(k.ang), s = Math.sin(k.ang), disc = Math.max(cruise(race) * SPEED.disco, k.speed + 140), back = cruise(race) * SPEED.disco * 0.9;
  for (const o of race.karts) {
    if (o === k || mates(o, k) || o.out || o.finished || o.respawnT > 0 || !sees(k, o)) continue;
    const dx = o.x - k.x, dy = o.y - k.y, d = Math.hypot(dx, dy);
    if (d < 110) S.near++;
    if (d > 640 || isUntouchable(o)) continue;
    // Posizione al momento dell'impatto, vista dal muso: quanto passerebbe lontano un disco tirato adesso.
    const f = dx * c + dy * s, dir = f >= 0 ? 1 : -1, vf = (o.vx * c + o.vy * s) * dir;
    const t = Math.min(1.6, Math.abs(f) / Math.max(60, (dir > 0 ? disc : back) - vf)), miss = Math.abs((dy + o.vy * t) * c - (dx + o.vx * t) * s);
    if (dir > 0) { if (d < S.frontD && miss < 40 + d * 0.3) { S.front = o; S.frontD = d; S.miss = miss; } }
    else if (d < S.rearD && miss < 40 + d * 0.3) { S.rear = o; S.rearD = d; S.rearMiss = miss; }
  }
  for (const e of race.entities) {
    if (e.dead) continue;
    if (e.type === 'corona' && e.target === k.idx && e.state !== 'volo') S.blue = e;
    if (e.owner === k.idx || mates(race.karts[e.owner], k)) continue;
    const d = Math.hypot(e.x - k.x, e.y - k.y);
    if (e.type === 'cacciatore' && e.target === k.idx && e.state !== 'dritto') S.red = Math.min(S.red, d);
    else if ((e.type === 'disco' || e.type === 'fuoco' || e.type === 'boomerang') && d < 220) {
      const v = Math.hypot(e.vx - k.vx, e.vy - k.vy) || 1, to = ((k.x - e.x) * (e.vx - k.vx) + (k.y - e.y) * (e.vy - k.vy)) / v;
      if (to > 0 && Math.sqrt(Math.max(0, d * d - to * to)) < 26) S.orb = Math.min(S.orb, d);
    }
  }
}

/** Un'orbita si apre subito, perché è già uno scudo: si aspetta a lanciarne i pezzi. */
const holding = (race, k, id) => WEAPONS.has(id) && (k.orbit || !ITEMS[id].orbit) && crowded(race)
  && k.ai.ready < HOLD * (1.3 - 0.3 * skillOf(k)) * (0.8 + 0.4 * pilotOf(k).calm);

/** Invisibile e con un'arma: si avvicina prima di scoprirsi, finché il tempo basta. */
const lurking = (k, id) => k.veilT > 70 && WEAPONS.has(id) && S.red > 200 && S.orb > 150 && S.frontD > 170;

const clear = (race, k, o) => clearLine(race.track, k.x, k.y, o.x, o.y);
const skillOf = (k) => clamp(k.skill ?? 0.6, 0, 1);

/** Un lancio che ha buone probabilità: avanti, indietro o niente. */
function shot(race, k, reach, back = true) {
  const slack = lerp(34, 14, skillOf(k));
  if (S.front && S.frontD > 45 && S.frontD < reach && S.miss < slack && clear(race, k, S.front)) return FRONT;
  if (back && S.rear && S.rearD > 45 && S.rearD < reach * 0.75 && S.rearMiss < slack * 0.8 && clear(race, k, S.rear)) return BACK;
  return NONE;
}

/** Una scorciatoia da turbo più avanti per cui conviene conservare lo scatto. */
function cutAhead(race, k, reach) {
  const course = courseOf(race.track, race.config.cc);
  for (let c = 1; c < course.rails.length; c++) {
    const r = course.rails[c];
    if (!r.needsBoost || !cutFits(race, k, r)) continue;
    const ds = along(course.rails[0], k.seg, r.inI);
    if (ds > 0 && ds < reach) return true;
  }
  return false;
}

/** Scatti: nelle scorciatoie sull'erba, sul dritto, per ripartire, o per sfuggire alla corona. */
function rush(race, k, last) {
  const ai = k.ai, battle = race.config.mode === MODE.BATTLE;
  if (S.blue) return S.blue.state === 'tuffo' && S.blue.n > lerp(4, 17, skillOf(k)) ? PLAIN : NONE;
  if (battle) return (S.front && S.frontD < 230 && S.miss < 40 && clear(race, k, S.front)) || ai.ready > 900 ? PLAIN : NONE;
  const r = courseOf(race.track, race.config.cc).rails[ai.rail];
  if (ai.rail > 0 && r.needsBoost) return k.starT === 0 && k.boostT < 12 && ai.i >= r.soft - 3 && ai.i < r.n - 12 ? PLAIN : NONE;
  if (ai.cut > 0) return NONE;
  if (k.boostT > 12 || k.starT > 0 || !k.onGround || k.drift) return NONE;
  if (last && ai.ready < 900 && (pilotOf(k).cuts > 0.55 || skillOf(k) > 0.65) && cutAhead(race, k, 2600)) return NONE;
  if (k.speed < cruiseSpeed(race, k) * 0.6 && ai.ready > 12) return PLAIN;
  return straightAhead(race, k, 420) ? PLAIN : NONE;
}

/** Una trappola da lasciare a chi segue, dopo averla tenuta almeno `wait` tick come scudo. */
function trap(race, k, wait) {
  if (S.rear && S.rearD < 200 && S.rearMiss < 30 && k.ai.ready > wait) return BACK;
  return k.ai.ready > LONG && k.items[1] ? BACK : NONE;
}

/** Balzo della molla, lungo `far`: attorno a dove atterra c'è strada, e non è sul ciglio. */
function landsWell(race, k, far) {
  const c = Math.cos(k.ang), s = Math.sin(k.ang);
  return [0.85, 1, 1.15, 1.35].every((q) => race.track.edge[Math.floor((k.y + s * far * q) / CELL) * GRID + Math.floor((k.x + c * far * q) / CELL)] > 24);
}
/** Atterrerebbe addosso a `o`, se tira dritto. */
function fallsOn(k, o, far) {
  if (!o) return false;
  const c = Math.cos(k.ang), s = Math.sin(k.ang), dx = o.x + o.vx * MOLLA.air - k.x, dy = o.y + o.vy * MOLLA.air - k.y;
  return Math.abs(dx * c + dy * s - far) < 45 && Math.abs(dy * c - dx * s) < 26;
}

const RULES = {
  cassa: (race, k) => trap(race, k, 60),
  ampolla(race, k) {
    if (S.front && S.frontD > 140 && S.frontD < 330 && S.miss < 34 && S.front.cloudT <= 0) return FRONT;
    return trap(race, k, 240);
  },
  scudo(race, k) {
    if (powersUp(race, k, 'scudo')) return PLAIN; // aspetta il colpo da sola: tenerla in mano non serve a nulla
    if (S.blue) return S.blue.state === 'tuffo' ? PLAIN : NONE; // dura poco: si apre quando la corona sta già scendendo
    if (S.red < 190 || S.orb < 150 || (k.crateN > 0 && k.crateT < 40)) return PLAIN;
    // Addosso a qualcuno diventa un'arma.
    const ram = S.front && S.frontD < 75 && k.speed > S.front.speed + 8;
    if (ram && (pilotOf(k).aggr > 0.45 || race.config.mode === MODE.BATTLE)) return PLAIN;
    return S.near > 2 && k.ai.ready > 240 || k.ai.ready > (k.rank === 1 ? LONG * 1.5 : LONG) ? PLAIN : NONE;
  },
  buccia(race, k) {
    if (S.rear && S.rearD < 170 && S.rearMiss < 26 && k.ai.ready > 90) return BACK;
    if (S.front && S.frontD > 150 && S.frontD < 260 && S.miss < 22 && pilotOf(k).aggr > 0.6) return FRONT;
    return k.ai.ready > LONG && k.items[1] ? BACK : NONE;
  },
  disco(race, k) {
    const s = shot(race, k, lerp(300, 460, skillOf(k)));
    return s || (k.ai.ready > LONG && k.items[1] ? FRONT : NONE);
  },
  cacciatore(race, k) {
    if (race.config.mode === MODE.BATTLE) return S.front && S.frontD < 420 && clear(race, k, S.front) ? FRONT : NONE;
    if (k.rank === 1) return S.rear && S.rearD < 260 && S.rearMiss < 20 && k.ai.ready > 240 ? BACK : NONE;
    const t = race.karts.find((o) => o.rank === k.rank - 1);
    const gap = t ? t.prog - k.prog : Infinity;
    // Con un cercatore già alle costole conviene tenersi lo scudo.
    if (S.red < 500 && k.held) return NONE;
    return t && !isUntouchable(t) && gap > 60 && gap < lerp(700, 1100, skillOf(k)) ? FRONT : NONE;
  },
  bomba(race, k) {
    const wide = powersUp(race, k, 'bomba') ? 40 : 0;   // scoppio più largo: si mira meno, ma da più lontano per non finirci dentro
    if (S.front && S.frontD > 150 + wide && S.frontD < 330 + wide && S.miss < 60 + wide) return FRONT;
    if (S.rear && S.rearD > 90 && S.rearD < 330 && S.rearMiss < 40) return BACK;
    return k.ai.ready > LONG && k.items[1] ? BACK : NONE;
  },
  corona(race, k) {
    if (k.rank === 1) return NONE;
    const lead = race.karts.find((o) => o.rank === 1);
    return k.rank > 2 || lead.prog - k.prog > 500 || k.ai.ready > 600 ? PLAIN : NONE;
  },
  peperone: (race, k) => rush(race, k, true),
  peperone3: (race, k) => rush(race, k, k.items[0].charges === 1),
  peperoneoro(race, k) {
    if (k.pepperT > 0) { // acceso: si martella, ma non quando la velocità porterebbe fuori strada
      const r = courseOf(race.track, race.config.cc).rails[k.ai.rail];
      return race.config.mode === MODE.BATTLE || (k.ai.rail > 0 ? k.ai.i < r.n - 24 : straightAhead(race, k, 280)) ? PLAIN : NONE;
    }
    return rush(race, k, false);
  },
  stella(race, k) {
    if (race.config.mode === MODE.BATTLE) return S.near || S.frontD < 350 || k.ai.ready > 600 ? PLAIN : NONE;
    if (S.red < 130 || S.orb < 120 || S.blue) return PLAIN;
    if (k.ai.rail > 0) return PLAIN;
    if (k.ai.cut > 0 || (k.ai.ready < 500 && cutAhead(race, k, 1500))) return NONE;
    return k.boostT < 20 ? PLAIN : NONE;
  },
  razzo: (race, k) => (k.ai.rail === 0 || race.track.arena ? PLAIN : NONE),
  fulmine: (race, k) => (k.rank > 1 ? PLAIN : NONE),
  inchiostro: (race, k) => (k.rank > 1 || race.config.mode === MODE.BATTLE ? PLAIN : NONE),
  fantasma: (race, k) => (S.red < 200 || S.orb < 150 || S.blue?.state === 'tuffo' || k.ai.ready > 240 ? PLAIN : NONE),
  megafono(race, k) {
    if (S.blue) return S.blue.n > 10 ? PLAIN : NONE;
    const wide = powersUp(race, k, 'megafono') ? 35 : 0;
    if (S.red < 115 + wide || S.orb < 105 + wide) return PLAIN;
    // È la difesa più sicura dalla corona: chi è davanti lo conserva.
    const patience = k.rank <= 2 && race.config.mode !== MODE.BATTLE ? 1800 : 300;
    return S.near > 1 && k.ai.ready > patience * pilotOf(k).calm || (S.near && k.ai.ready > patience * 1.5) ? PLAIN : NONE;
  },
  fuoco(race, k) {
    const s = shot(race, k, 330);
    return s || (k.items[0].charges < 10 && S.front && S.frontD < 400 && S.miss < 60 ? FRONT : NONE);
  },
  boomerang: (race, k) => (S.front && S.frontD < 270 && S.miss < 34 ? FRONT : S.rear && S.rearD < 190 && S.rearMiss < 24 ? BACK : NONE),
  pianta: (race, k) => (S.frontD < 190 || S.near || k.ai.ready > 420 ? PLAIN : NONE),
  velo(race, k) {
    if (k.veilT > 0) return NONE;
    if (S.red < 320 || S.orb < 130 || stalked(race, k, 320)) return PLAIN;                       // preso di mira: sparisce
    const next = k.items[1], ready = next && !(k.roulette[1] > 0) && WEAPONS.has(next.id);
    if (ready && S.front && S.frontD > 120 && S.frontD < 420) return PLAIN;                      // agguato: ci arriva addosso con l'arma pronta
    return k.ai.ready > (next ? 480 : 900) && (S.front || S.rear) ? PLAIN : NONE;
  },
  moneta: (race, k) => (k.coins < MAX_COINS || k.items[1] ? PLAIN : NONE),
  molla(race, k) {
    const danger = S.red < 70 || S.orb < 70 || S.blue?.state === 'tuffo';
    if (race.config.mode === MODE.BATTLE) return danger || (S.front && S.frontD < 120 && S.miss < 30) ? PLAIN : NONE;
    const far = leapSpeed(race, k) * MOLLA.air;
    if (!landsWell(race, k, far)) return NONE; // meglio un colpo che finire di sotto
    if (danger) return PLAIN;
    if (k.ai.rail > 0 || k.ai.cut > 0 || !k.onGround || k.drift || k.boostT > 12 || k.starT > 0) return NONE;
    if (!straightAhead(race, k, far + 60)) return NONE;
    return k.ai.ready > 200 || fallsOn(k, S.front, far) ? PLAIN : NONE;
  },
  buccia3: orbitRule, disco3: orbitRule, cacciatore3: orbitRule,
  otto: orbitRule,
};

function orbitRule(race, k) {
  if (!k.orbit) return PLAIN;
  const o = k.orbit, id = o.list ? null : orbId(o, 0);
  if (!id) return k.ai.ready % 40 < EVERY ? PLAIN : NONE; // jolly: si svuota senza pensarci troppo
  // L'ultimo pezzo resta come scudo più a lungo.
  if (o.n === 1 && k.ai.ready < 700 && S.red < 700) return NONE;
  return RULES[id](race, k);
}

/** Cassa in testa: ci si mette a saltellare. Chi è bravo reagisce subito e tiene il ritmo, chi comincia spesso non fa in tempo. */
export function shakeOff(race, k, out) {
  if (!(k.crateN > 0) || k.spinT > 0 || k.respawnT > 0 || k.bulletT > 0) return;
  const skill = skillOf(k);
  if (T.cassa - k.crateT < lerp(62, 12, skill)) return;
  k.ai.dir = 0; // niente derapate: servirebbe tenere giù lo stesso tasto
  out.drift = k.onGround && !k.prevDrift && (race.tick + k.idx) % 6 === 0 && race.rng.next() < lerp(0.25, 1, skill);
}

/** Manca poco alle dieci monete: se nessuno lo minaccia, un bot attento aspetta qualche secondo e lo usa potenziato. */
const almostRich = (race, k, id) => k.coins >= MAX_COINS - 2 && k.coins < MAX_COINS && POWERED.has(id) && powerOn(race.config) && skillOf(k) > 0.5
  && k.ai.ready < 270 && k.ai.rail === 0 && !k.orbit && !(k.pepperT > 0) && !S.blue && S.red > 400 && S.orb > 200;

/** Decide il pulsante per questo tick e lo scrive in `out`. */
export function useItems(race, k, out) {
  const ai = k.ai, slot = k.items[0];
  if (ai.rest > 0) ai.rest--;
  if (!slot || k.finished || k.out) { ai.hold = 0; ai.ready = 0; ai.had = ''; return; }
  const skill = skillOf(k), p = pilotOf(k);
  if (k.roulette[0] > 0) {
    ai.hold = 0; ai.ready = 0; ai.had = '';
    // Gli impazienti fermano la roulette appena si può.
    if (!ai.rest && ROULETTE - k.roulette[0] > ROULETTE_MIN + 70 * p.calm && k.roulette[0] > 12 && skill > 0.35) { out.item = true; ai.rest = 200; }
    return;
  }
  if (ai.had !== slot.id) {
    ai.had = slot.id; ai.ready = 0; ai.hold = 0; ai.rest = 4;
    ai.wait = Math.round(race.rng.range(16, 50) + (1 - skill) * race.rng.range(20, 110)); // tempo di accorgersi di che cos'è
  }
  ai.ready++;
  if (k.held) out.item = true; // finché il pulsante è giù l'oggetto fa da scudo
  if (k.spinT > 0 || k.respawnT > 0 || k.squashT > 0 || k.bulletT > 0) return;
  if ((race.tick + k.idx) % EVERY || ai.ready < ai.wait) return;
  if (!k.held && ai.rest > 0) return;
  scan(race, k);
  const what = holding(race, k, slot.id) || almostRich(race, k, slot.id) || lurking(k, slot.id) ? NONE : RULES[slot.id](race, k);
  if (k.held) {
    if (what === NONE) return;
    out.item = false; out.aim = what === PLAIN ? 0 : what; ai.rest = 6;
    return;
  }
  if (what !== NONE) {
    out.item = true; out.aim = what === PLAIN ? 0 : what;
    ai.rest = k.orbit ? 24 : slot.id === 'fuoco' ? 9 + Math.round(8 * (1 - skill)) : slot.id === 'peperoneoro' ? 14 + Math.round(12 * (1 - skill)) : 6;
    // Tenibile: questa pressione lo porta dietro, il rilascio al prossimo giro lo lancia.
    return;
  }
  if (HOLDABLE.has(slot.id) && (S.rearD < 520 || S.red < 700 || k.rank === 1 || ai.ready > 400) && ai.ready > ai.wait + (1 - skill) * 240) out.item = true;
}
