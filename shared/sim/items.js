// Oggetti: ingresso unico per la gara. Contratto in docs/CONTRATTI.md, parti in ./items/.
// Tutto lo stato sta in race.entities, nei kart e in race.itemState (dati semplici, per gli snapshot).
import { MODE, PHASE } from '../constants.js';
import { expireBursts, handleButton } from './items/use.js';
import { stepEffects } from './items/effects.js';
import { stepEntities } from './items/motion.js';
import { collide } from './items/collide.js';
import { scatterCoins } from './items/launch.js';
import { itemOdds, pickItem, recoveryFrac } from './items/odds.js';
import { giveRolling, putItem, reconcile, tickRoulette } from './items/slots.js';
import { inputOf, isActive, itemState, kartState, rememberTimers, resetState, tickTimers } from './items/state.js';
import { hasPath, signedGap } from './items/world.js';
import { stepPower } from './items/power.js';
import { POWER } from './items/tuning.js';
import { isVeiled } from './items/veil.js';

export { itemOdds };

const WARN_EVERY = 15;
const WARN_RED = 480, WARN_BLUE = 1100;
const MAX_SCATTER = POWER.spill;

/** Da chiamare con race.karts già creati. */
export function initItems(race) {
  race.entities = [];
  if (!(race.nextEid > 0)) race.nextEid = 1;
  resetState(race);
  if (race.config.mode === MODE.TRIAL) for (const k of race.karts) putItem(k, 'peperone3', 0);
}

export function giveRandomItem(race, kart) {
  if (race.config.items === false || race.config.mode === MODE.TRIAL || !isActive(kart)) return false;
  if (kart.items[0] && kart.items[1]) return false;
  return giveRolling(kart, pickItem(race, recoveryFrac(race, kart)));
}

/** Avviso di disco in arrivo: uno per kart e per colore, con la distanza del più vicino. */
function warn(race) {
  if (race.tick % WARN_EVERY) return;
  const near = {};
  for (const e of race.entities) {
    const red = e.type === 'cacciatore' && e.state !== 'dritto';
    if ((!red && e.type !== 'corona') || !race.karts[e.target]) continue;
    const t = race.karts[e.target], air = Math.hypot(t.x - e.x, t.y - e.y);
    const along = hasPath(race.track) ? signedGap(race.track, red ? e.seg : e.p, t.seg) : air;
    const dist = Math.round(Math.max(air, along));
    if (dist > (red ? WARN_RED : WARN_BLUE)) continue;
    const key = `${red ? 'redWarning' : 'blueWarning'}:${t.idx}`;
    near[key] = Math.min(near[key] ?? Infinity, dist);
  }
  for (const key in near) {
    const [type, idx] = key.split(':');
    race.emit(type, { k: Number(idx), dist: near[key] });
  }
}

/** Le monete perse finiscono in pista. */
function dropCoins(race) {
  for (const ev of [...race.events]) {
    if (ev.type === 'coinsLost' && ev.k >= 0 && ev.n > 0 && !(race.karts[ev.k].respawnT > 0)) {
      scatterCoins(race, race.karts[ev.k], Math.min(MAX_SCATTER, ev.n));
    }
  }
}

export function stepItems(race) {
  const st = itemState(race);
  if (st.goTick < 0 && race.phase !== PHASE.COUNTDOWN) st.goTick = race.tick;
  for (const k of race.karts) {
    const ks = kartState(race, k), pepperWas = ks.last.pepperT || 0;
    tickTimers(race, k, ks);
    expireBursts(race, k, pepperWas);
    reconcile(race, k);
    tickRoulette(race, k);
  }
  for (const k of race.karts) handleButton(race, k, inputOf(race, k));
  for (const k of race.karts) stepEffects(race, k);
  stepEntities(race);
  collide(race);
  warn(race);
  dropCoins(race);
  if (race.entities.some((e) => e.dead)) race.entities = race.entities.filter((e) => !e.dead);
  for (const k of race.karts) {
    const ks = kartState(race, k);
    if (ks.last.veilT > 0 && !isVeiled(k) && isActive(k)) race.emit('veilOff', { k: k.idx }); // finita, colpito o ha attaccato
    rememberTimers(k, ks); stepPower(race, k, ks);
  }
}
