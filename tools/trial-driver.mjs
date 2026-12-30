// Una persona simulata che fa le prove del Giro: guida come un bot, ma senza il freno dell'andatura e deviando per lettere e casse;
// i cristalli sono in crystal-driver.mjs. La usano le prove in test/track/prove.test.js e gli attrezzi che tarano i tempi.
import { MODE, PHASE, TICK, PLAIN_CHAR } from '../shared/constants.js';
import { createRace } from '../shared/sim/race.js';
import { initBot, thinkBot } from '../shared/sim/ai.js';
import { courseOf, lateral, projectOn } from '../shared/sim/ai/course.js';
import { relicClock } from '../shared/sim/rules/crates.js';

const PULL = 24, KEEN = 7;  // quanto è larga la fascia che attira il pilota attorno a ciò che vuole, e quante frecce turbo vale
const TEMPT = 700;          // da questa distanza dall'imbocco si decide per la scorciatoia

/** Ciò che attira chi cerca, aggiunto ai binari di ogni stato. Quei binari li usano anche i bot in gara: le aggiunte si mettono solo
 *  mentre decide lui (`with`) e poi si tolgono. */
function lure(race, spots) {
  const worn = [], where = new Map();
  for (const track of new Set(race.states)) {
    const { rails } = courseOf(track, race.config.cc), on = spots.map(() => 0), road = spots.map(() => false);
    rails.forEach((r, n) => {
      const pickups = [...r.pickups];
      worn.push({ r, mine: { pickups, needsBoost: n ? false : r.needsBoost } });
      spots.forEach((p, id) => {
        const i = projectOn(r, p.x, p.y), d = lateral(r, i, p.x, p.y);
        if (Math.hypot(p.x - r.x[i], p.y - r.y[i]) > (n ? r.hw + 10 : track.path[i].hw + 4)) return;
        for (let q = 0; q < KEEN; q++) pickups.push({ kind: 'pad', id: `prova${id}`, i, d, half: PULL, glide: false });
        if (!n) road[id] = true; else if (!road[id] && !on[id]) on[id] = n; // ciò che sta anche sulla strada si prende da lì
      });
    });
    where.set(track, { rails, on });
  }
  return {
    where,
    drop(id) { for (const { mine } of worn) mine.pickups = mine.pickups.filter((o) => o.id !== `prova${id}`); },
    with(decide) {
      const plain = worn.map(({ r }) => ({ pickups: r.pickups, needsBoost: r.needsBoost }));
      for (const { r, mine } of worn) Object.assign(r, mine);
      try { return decide(); } finally { worn.forEach(({ r }, i) => Object.assign(r, plain[i])); }
    },
  };
}

/** Lascia la strada per la scorciatoia solo se là c'è ancora qualcosa da prendere. */
function chooseCut(race, k, { where }, done) {
  const { rails, on } = where.get(race.track), { ai } = k;
  if (ai.rail > 0) return;
  let want = 0;
  for (let c = 1; c < rails.length; c++) {
    const ds = (((rails[c].inI - ai.i) % rails[0].n) + rails[0].n) % rails[0].n * rails[0].step;
    if (ds < TEMPT && on.some((n, id) => n === c && !done[id])) want = c;
  }
  ai.cut = want || -1; ai.cutAsk = want || ai.cutAsk;
}

const person = (o) => ({ id: 'g1', name: 'Prova', char: PLAIN_CHAR, body: 'classico', bot: false, ...o });

/** Chi cerca lettere o casse guidando → {think(): comandi, heed(): dopo ogni passo della gara}. */
export function createSeeker(race, k) {
  const { rule, track } = race, letters = !!race.config.rules.letters, spots = letters ? track.letters : track.crates, done = letters ? rule.got : rule.broken, bait = lure(race, spots);
  initBot(race, k);
  return {
    done,
    think: () => bait.with(() => { if (race.phase === PHASE.RACING) chooseCut(race, k, bait, done); return thinkBot(race, k); }),
    heed() {
      for (const e of race.events) {
        if (e.k !== k.idx) continue;
        if (e.type === 'crate') bait.drop(e.crate);
        if (e.type === 'letter') bait.drop(spots.findIndex((p) => p.ch === e.ch));
      }
    },
  };
}

/** Gara o reliquia con una persona simulata (più i `bots`) → {race, k, falls, done}. `each(race)` a ogni tick; true ferma tutto. */
export function runTrial({ track, cc = 150, skill = 0.8, seed = 1, rules = { crates: true }, bots = [], items = false, laps, who = {}, states, mirror = false, each, limit = 400 }) {
  const race = createRace({ trackId: track, mode: MODE.RACE, cc, laps, mirror, seed, items, rules, players: [...bots, person({ skill, ...who })] }, states ? { states } : {});
  const k = race.karts[bots.length], pilot = createSeeker(race, k);
  let falls = 0;
  for (let i = 0; i < limit * TICK && !k.finished && !race.isOver(); i++) {
    race.setInput(k.idx, pilot.think());
    race.step();
    pilot.heed();
    falls += race.events.filter((e) => e.k === k.idx && e.type === 'fall').length;
    if (each?.(race, k)) break;
  }
  return { race, k, falls, done: pilot.done, clock: rules.crates ? relicClock(race, k) : null };
}
