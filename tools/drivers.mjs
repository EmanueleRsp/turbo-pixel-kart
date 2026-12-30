// Persone simulate di quattro livelli, per misurare quanto è dura una prova. Mandano comandi come farebbe una tastiera: per la gara
// restano persone, quindi niente andatura da bot né elastico su di loro. Se la prova lo chiede cercano anche lettere, casse o cristalli.
//  principiante: tools/novice.mjs, guida coi soli tasti e in ritardo, non derapa.
//  medio: conosce la pista, derapa e usa gli oggetti, ma sbaglia e molla spesso il gas. Era tarato sulle gare: contro undici avversari
//         Normali ne vinceva circa quattro su dieci. Ora è lui il metro: si ritoccano le tabelle del Giro, non la sua guida.
//  bravo: pochi errori, quasi sempre a fondo; non si scansa apposta dalle mosse di un rivale.
//  esperto: guida il meglio che si può, a tavoletta, e risponde a ogni mossa annunciata di un rivale. Dice se una prova è possibile, non se è facile.
// `dodge`: si scansa dalle mosse di un rivale in duello, o le salta.
// `pace`: quanta della velocità massima tiene in pista. `arena`: lo stesso nella prova dei cristalli, dove non ci sono curve da far bene.
// `late`: dopo quanti tick, in arena, lo sterzo risponde a ciò che vede. `quick`: quanto è svelto a scrollarsi una cassa e a usare gli oggetti.
// Nei cristalli c'è anche chi conosce il posto (`knows`): guida come gli altri del suo livello, ma segue il giro che gli riesce meglio (`route`, se è già noto) invece di andare a vista.
import { CHARACTERS, FREE_KARTS, MODE, PHASE, TICK } from '../shared/constants.js';
import { hazardState } from '../shared/track/index.js';
import { Rng } from '../shared/math.js';
import { createRace } from '../shared/sim/race.js';
import { thinkBot } from '../shared/sim/ai.js';
import { along, courseOf, lateral } from '../shared/sim/ai/course.js';
import { createBrain } from '../shared/sim/ai/persona.js';
import { aimAt } from '../shared/sim/ai/wheel.js';
import { slid } from '../shared/sim/duel/entities.js';
import { kartMaxSpeed, stepKart } from '../shared/sim/kart.js';
import { createNovice } from './novice.mjs';
import { bestRoute, createGatherer } from './crystal-driver.mjs';
import { createSeeker } from './trial-driver.mjs';

export const LEVELS = Object.freeze({
  principiante: Object.freeze({ arena: 0.72, late: 14, quick: 0.3 }),
  medio: Object.freeze({ skill: 0.4, pace: 0.7, arena: 0.86, late: 5, quick: 0.6 }),
  bravo: Object.freeze({ skill: 0.92, pace: 0.95, arena: 0.98, late: 0, quick: 0.9 }),
  esperto: Object.freeze({ skill: 1, pace: 1, arena: 1, late: 0, quick: 1, dodge: true }),
});

/** Ciò che resta da raccogliere, e un guidatore che lo cerca; null nelle gare normali. */
const seeks = ({ config: { rules } }) => !!(rules?.letters || rules?.crates);
const wanted = ({ config: { rules }, track, rule }) => () => (rules.letters ? track.letters.filter((_, i) => !rule.got[i]) : track.crates.filter((_, i) => !rule.broken[i]));

const SLIDING = new Set(['bolla', 'cuscino']);
const HOP = 9;                     // tick prima dell'onda a cui si preme il salto
const LANES = [0, 20, -20, 40, -40, 60, -60, 78, -78];
const SIGHT = 54;                  // quanti tick avanti prova le strade possibili
const SOWN = 12;                   // ogni quanti tick si immagina che cada qualcosa
const HURT = 420;                  // unità di strada che costa un colpo
const HOLD = 24;                   // tick per cui tiene la corsia presa
const PAD = 5, BLOAT = 52;         // margine attorno a ciò che si evita, e quanto prende un rivale che colpisce attorno a sé

/**
 * Risponde alle mosse di un rivale in duello. Quando ciò che il cervello prestato sta per fare finisce su un pericolo, prova in anticipo le
 * altre corsie con la fisica vera e prende quella in cui fa più strada, colpi compresi; salta le onde.
 */
function createDodger(race, k, brain) {
  const foe = race.karts.find((o) => o.duel?.solo), aim = {};
  // Copia della gara in cui provare: legge tutto dalla vera e non racconta niente.
  const trial = Object.create(race, { emit: { value: () => {} } });
  let way = null, held = 0;
  const spotOn = (road, i, lat) => { const j = ((i % road.n) + road.n) % road.n, l = Math.max(road.lo[j], Math.min(road.hi[j], lat)); return [road.x[j] + road.nx[j] * l, road.y[j] + road.ny[j] * l]; };

  /** I pericoli: ciascuno dice se al tick `t` tocca chi sta in (x, y). */
  function threats(road) {
    const out = [], d = foe.duel, gap = foe.prog - k.prog, lat = lateral(road, foe.seg, foe.x, foe.y), foeAt = (t) => spotOn(road, foe.seg + Math.round((foe.speed * t) / TICK / road.step), lat);
    for (const e of race.entities) {
      if (e.owner !== foe.idx || e.dead || e.type === 'onda' || Math.hypot(e.x - k.x, e.y - k.y) > 900) continue;
      const go = SLIDING.has(e.type) ? slid : (t) => t / TICK;
      out.push((t, x, y) => Math.hypot(e.x + e.vx * go(t) - x, e.y + e.vy * go(t) - y) < e.r + 14 + PAD);
    }
    // Gli ostacoli della pista, dove saranno.
    for (const m of road.movers) {
      const ds = along(road, k.seg, m.i);
      if (ds + m.to < -30 || ds + m.from > 520) continue;
      out.push((t, x, y) => { const st = hazardState(m.h, race.hazardTick + t); return st.active && st.z < 60 && Math.hypot(st.x - x, st.y - y) < m.h.r + 14 + PAD; });
    }
    if (d.move && d.foe === k.idx && Math.abs(gap) < 420) {
      out.push((t, x, y) => { if (t < d.cueT) return false; const [fx, fy] = foeAt(t); return Math.hypot(fx - x, fy - y) < BLOAT; });
      // Ciò che lascia cadere cade dove passa lui, da quando la mossa parte: dietro di lui non si sta.
      if (gap > 0) for (let at = d.cueT + 4; at < SIGHT; at += SOWN) { const [fx, fy] = foeAt(at); out.push((t, x, y) => t >= at && Math.hypot(fx - x, fy - y) < 12 + 14 + PAD); }
    }
    return out;
  }
  /** Prova una corsia: quanta strada fa in SIGHT tick, contando ciò che costa essere presi. `safe`: non tocca niente. */
  function attempt(road, input, list, lane) {
    const o = { ...k, items: [...k.items], ai: {} };
    let hit = 0;
    for (let t = 1; t <= SIGHT && !hit; t++) {
      const i = o.seg + Math.round((46 + Math.max(0, o.speed) * 0.3) / road.step), [x, y] = spotOn(road, i, lane ?? road.dl[((i % road.n) + road.n) % road.n] + brain.off);
      aimAt(trial, o, x, y, aim);
      stepKart(trial, o, { ...input, steer: aim.steer, item: false });
      if (o.respawnT > 0 || list.some((hits) => hits(t, o.x, o.y))) hit = t;
    }
    const { length } = race.track, done = (((o.s - k.s) % length) + length * 1.5) % length - length / 2;
    return { safe: !hit, worth: done + (hit ? ((SIGHT - hit) * k.speed) / TICK - HURT + hit : o.speed * 0.4) };
  }
  function follow(road, input, [lane, drift]) {
    const [x, y] = spotOn(road, k.seg + Math.round((46 + Math.max(0, k.speed) * 0.3) / road.step), lane);
    input.steer = aimAt(race, k, x, y, aim).steer; input.drift = drift;
  }
  function steer(input) {
    if (brain.rail || !k.onGround || k.spinT > 0 || k.invT > 30) { held = 0; return; }
    const road = courseOf(race.track).rails[0], list = threats(road);
    // In aria non si sterza: niente salto di derapata con una mossa in arrivo o qualcosa per terra poco più avanti.
    const near = (e) => e.owner === foe.idx && !e.dead && Math.hypot(e.x - k.x, e.y - k.y) < 380 && (e.x - k.x) * Math.cos(k.ang) + (e.y - k.y) * Math.sin(k.ang) > 0;
    if (!k.prevDrift && ((foe.duel.move && foe.duel.foe === k.idx && foe.duel.cueT < 20) || race.entities.some(near))) input.drift = false;
    // Presa una corsia la si tiene un po': tornare subito su quella di prima riporterebbe addosso allo stesso pericolo.
    if (held > 0 && attempt(road, { ...input, drift: way[1] }, list, way[0]).safe) { held--; follow(road, input, way); return; }
    held = 0;
    if (!list.length || attempt(road, input, list, null).safe) return;
    let top = -Infinity;
    for (const lane of LANES) for (const drift of input.drift ? [true, false] : [false]) {
      const { worth } = attempt(road, { ...input, drift }, list, lane);
      if (worth > top) { top = worth; way = [lane, drift]; }
    }
    held = HOLD; follow(road, input, way);
  }
  function hop(input) {
    const w = k.onGround && race.entities.find((e) => e.type === 'onda' && !e.dead);
    if (!w) return;
    const dx = w.x - k.x, dy = w.y - k.y, d = Math.hypot(dx, dy) || 1, t = ((d - w.r) / ((k.vx * dx + k.vy * dy) / d + w.vx)) * TICK;
    if (t > 0 && t < HOP + 2) input.drift = t < HOP && !k.prevDrift;      // chi sta derapando molla un attimo prima
  }
  return (input) => { steer(input); hop(input); };
}

/** Guida il bot, ma dentro un kart da persona: si presta il cervello solo mentre decide. */
function createSteady(race, idx, { skill, pace, dodge }, seed) {
  const k = race.karts[idx], own = k.skill, ai = k.ai;
  k.skill = skill;
  const seeker = seeks(race) ? createSeeker(race, k) : null, brain = seeker ? k.ai : createBrain(race, k), form = new Rng(seed * 7919 + idx).range(-0.035, 0.035);
  const dodger = dodge && race.config.rules?.duel ? createDodger(race, k, brain) : null;
  k.skill = own; k.ai = ai;
  let state = race.trackState;
  return function drive() {
    if (k.finished || k.bot) return;
    // La pista è cambiata: le scorciatoie di prima non ci sono più. Ai bot lo dice la gara, al cervello prestato no.
    if (race.trackState !== state) { state = race.trackState; Object.assign(brain, { rail: 0, cut: -1, cutAsk: -1, i: k.seg, dir: 0, think: 0 }); }
    const mine = k.ai;
    k.ai = brain; k.skill = skill;
    seeker?.heed();
    const input = seeker ? seeker.think() : thinkBot(race, k);
    dodger?.(input);
    k.ai = mine; k.skill = own;
    if (race.phase !== PHASE.COUNTDOWN && k.boostT <= 0 && k.speed > kartMaxSpeed(race, k) * pace * (1 + form)) input.accel = false;
    race.setInput(idx, input);
  };
}

/** Chi raccoglie i cristalli: la gara è sempre identica, il caso è solo suo. */
function createCollector(race, idx, { skill = 0.12, arena, late, quick }, seed, route) {
  const k = race.karts[idx], rng = new Rng(seed * 7919 + idx), form = rng.range(-0.035, 0.035), own = k.skill, seen = new Array(late + 1).fill(0);
  k.skill = skill;
  const pilot = createGatherer(race, k, rng, { quick, late, route });
  k.skill = own;
  let t = 0;
  return function drive() {
    if (k.finished || k.bot) return;
    const input = pilot.think();
    seen[t % seen.length] = input.steer; t++;
    if (!input.brake) input.steer = seen[t % seen.length];
    if (k.boostT <= 0 && k.speed > kartMaxSpeed(race, k) * arena * (1 + form)) input.accel = false;
    race.setInput(idx, input);
  };
}

/** Il giro che riesce meglio a quel livello, provato con piloti e kart diversi. */
export const learn = (level, trackId, cc) => bestRoute(trackId, cc, { who: level, run(route, i) {
  const race = createRace({ trackId, mode: MODE.CRYSTALS, cc, seed: 1, items: false, rules: { crystals: { seconds: 200 } }, players: [{ id: 'g1', name: 'Persona', char: CHARACTERS[(i * 2) % CHARACTERS.length].id, body: FREE_KARTS[i % FREE_KARTS.length].id }] }), drive = createCollector(race, 0, LEVELS[level], i + 1, route);
  while (!race.isOver()) { drive(); race.step(); }
  return race.tick - race.goTick + race.rule.left * 1e4;
} });

/** → funzione da chiamare prima di ogni race.step(): mette i comandi di quel giocatore. */
export function createDriver(level, race, idx, seed = 1, { knows = false, route = knows && race.config.mode === MODE.CRYSTALS ? learn(level, race.track.id, race.config.cc) : null } = {}) {
  const how = LEVELS[level];
  if (race.config.mode === MODE.CRYSTALS) return createCollector(race, idx, how, seed, route);
  return how.pace ? createSteady(race, idx, how, seed) : createNovice(race, idx, seed, seeks(race) ? wanted(race) : null);
}
