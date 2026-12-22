// Uso degli oggetti: chi ho davanti e dietro, che cosa mi minaccia, quando premere e quando tenere lo scudo.
import { MAX_COINS, MODE } from '../../constants.js';
import { angleDiff, clamp, lerp } from '../../math.js';
import { cruiseSpeed, isUntouchable } from '../kart.js';
import { SPEED, cruise, ROULETTE, ROULETTE_MIN } from '../items/tuning.js';
import { orbId } from '../items/guards.js';
import { clearLine } from '../items/world.js';
import { along, courseOf } from './course.js';
import { straightAhead } from './drive.js';
import { pilotOf } from './persona.js';

const NONE = 0, FRONT = 1, BACK = -1, PLAIN = 2;
const HOLDABLE = new Set(['buccia', 'disco', 'cacciatore', 'bomba']);
const EVERY = 4;                         // tick tra due valutazioni
const LONG = 18 * 60;                    // oltre questo tempo un oggetto da lancio si usa comunque, se serve il posto

const S = { front: null, frontD: 0, miss: 0, rear: null, rearD: 0, rearMiss: 0, near: 0, red: Infinity, blue: null, orb: Infinity };

/** Fotografia di avversari e pericoli attorno al kart. */
function scan(race, k) {
  S.front = S.rear = S.blue = null; S.frontD = S.rearD = S.red = S.orb = Infinity; S.miss = S.rearMiss = Infinity; S.near = 0;
  const c = Math.cos(k.ang), s = Math.sin(k.ang), disc = Math.max(cruise(race) * SPEED.disco, k.speed + 140), back = cruise(race) * SPEED.disco * 0.9;
  for (const o of race.karts) {
    if (o === k || o.out || o.finished || o.respawnT > 0) continue;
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
    if (e.owner === k.idx) continue;
    const d = Math.hypot(e.x - k.x, e.y - k.y);
    if (e.type === 'cacciatore' && e.target === k.idx && e.state !== 'dritto') S.red = Math.min(S.red, d);
    else if ((e.type === 'disco' || e.type === 'fuoco' || e.type === 'boomerang') && d < 220) {
      const v = Math.hypot(e.vx - k.vx, e.vy - k.vy) || 1, to = ((k.x - e.x) * (e.vx - k.vx) + (k.y - e.y) * (e.vy - k.vy)) / v;
      if (to > 0 && Math.sqrt(Math.max(0, d * d - to * to)) < 26) S.orb = Math.min(S.orb, d);
    }
  }
}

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
  const course = courseOf(race.track);
  for (let c = 1; c < course.rails.length; c++) {
    const r = course.rails[c];
    if (!r.needsBoost) continue;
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
  const r = courseOf(race.track).rails[ai.rail];
  if (ai.rail > 0 && r.needsBoost) return k.starT === 0 && k.boostT < 12 && ai.i >= r.soft - 3 && ai.i < r.n - 12 ? PLAIN : NONE;
  if (ai.cut > 0) return NONE;
  if (k.boostT > 12 || k.starT > 0 || !k.onGround || k.drift) return NONE;
  if (last && ai.ready < 900 && (pilotOf(k).cuts > 0.55 || skillOf(k) > 0.65) && cutAhead(race, k, 2600)) return NONE;
  if (k.speed < cruiseSpeed(race, k) * 0.6 && ai.ready > 12) return PLAIN;
  return straightAhead(race, k, 420) ? PLAIN : NONE;
}

const RULES = {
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
    if (S.front && S.frontD > 150 && S.frontD < 330 && S.miss < 60) return FRONT;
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
      const r = courseOf(race.track).rails[k.ai.rail];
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
    if (S.red < 115 || S.orb < 105) return PLAIN;
    // È l'unica vera difesa dalla corona: chi è davanti lo conserva.
    const patience = k.rank <= 2 && race.config.mode !== MODE.BATTLE ? 1800 : 300;
    return S.near > 1 && k.ai.ready > patience * pilotOf(k).calm || (S.near && k.ai.ready > patience * 1.5) ? PLAIN : NONE;
  },
  fuoco(race, k) {
    const s = shot(race, k, 330);
    return s || (k.items[0].charges < 10 && S.front && S.frontD < 400 && S.miss < 60 ? FRONT : NONE);
  },
  boomerang: (race, k) => (S.front && S.frontD < 270 && S.miss < 34 ? FRONT : S.rear && S.rearD < 190 && S.rearMiss < 24 ? BACK : NONE),
  pianta: (race, k) => (S.frontD < 190 || S.near || k.ai.ready > 420 ? PLAIN : NONE),
  moneta: (race, k) => (k.coins < MAX_COINS || k.items[1] ? PLAIN : NONE),
  molla(race, k) {
    if (S.red < 70 || S.orb < 70 || S.blue?.state === 'tuffo') return PLAIN;
    if (race.config.mode === MODE.BATTLE) return S.front && S.frontD < 120 && S.miss < 30 ? PLAIN : NONE;
    return k.ai.ready > 200 && k.ai.rail === 0 && k.onGround && !k.drift && straightAhead(race, k, 330) ? PLAIN : NONE;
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
  const what = RULES[slot.id](race, k);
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
