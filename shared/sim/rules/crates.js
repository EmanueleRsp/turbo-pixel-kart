// Prova della reliquia: casse che fermano il cronometro. I secondi di due casse vicine si sommano; romperle tutte toglie altro tempo.
import { RELIC, TICK } from '../../constants.js';
import { collect, leftIn } from './pickup.js';

export const init = (race) => ({ broken: race.track.crates.map(() => false), stop: 0, frozen: 0, bonus: 0 });

export function step(race) {
  if (race.phase !== 'racing') return;
  const { rule } = race, { crates } = race.track;
  if (rule.stop > 0) { rule.stop--; rule.frozen++; }
  collect(race, crates, rule.broken, (k, i) => {
    const left = leftIn(rule.broken);
    rule.stop += crates[i].s * TICK;
    if (left === 0) rule.bonus = RELIC.allBonus;
    race.emit('crate', { k: k.idx, s: crates[i].s, left, crate: i, x: crates[i].x, y: crates[i].y });
  });
}

/** Il cronometro della prova per il kart `k`, in tick: tempo corso meno quello fermo e il premio per averle rotte tutte. */
export const relicClock = (race, k) => Math.max(0, (k.finished ? k.finishTick : race.tick) - race.goTick - race.rule.frozen - race.rule.bonus);
