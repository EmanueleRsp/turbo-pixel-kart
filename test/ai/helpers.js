import { CHARACTERS, FREE_KARTS, MODE, PHASE } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { initBot, thinkBot } from '../../shared/sim/ai.js';

export const gridOf = ({ n = 12, skill = 0.8, humans = 0 } = {}) => Array.from({ length: n }, (_, i) => ({
  id: `p${i}`, name: `P${i}`, char: CHARACTERS[i % CHARACTERS.length].id, body: FREE_KARTS[(i * 5 + (i >> 3)) % FREE_KARTS.length].id, bot: i >= humans, skill,
}));

export function makeRace({ track = 'prato', mode = MODE.RACE, cc = 150, seed = 1, n = 12, skill = 0.8, humans = 0, laps, ...rest } = {}) {
  return createRace({
    trackId: track, mode, cc, seed, laps, items: true, ...rest,
    players: gridOf({ n, skill, humans }),
  });
}

/** Un giocatore finto: guida come un bot, ma passa da setInput come farebbe una persona. */
export function playAs(race, idx, tweak = (i) => i) {
  const k = race.karts[idx];
  if (k.bot || k.finished) return;
  if (k.ai?.pace === undefined) initBot(race, k);
  race.setInput(idx, tweak(thinkBot(race, k)));
}

export function run(race, ticks, each = () => {}) {
  for (let i = 0; i < ticks && !race.isOver(); i++) { race.step(); each(race); }
  return race;
}
export const toGo = (race) => { while (race.phase === PHASE.COUNTDOWN) race.step(); return race; };
