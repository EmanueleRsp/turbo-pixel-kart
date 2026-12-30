// Bot: ingresso unico per la gara. Contratto in docs/CONTRATTI.md, parti in ./ai/.
// Lo stato sta tutto in kart.ai (valori semplici, per le istantanee); ciò che riguarda la pista è in cache a parte.
import { MODE, PHASE } from '../constants.js';
import { driveBattle } from './ai/battle.js';
import { driveRace } from './ai/drive.js';
import { shakeOff, useItems } from './ai/gadgets.js';
import { createBrain, updatePace, updateSlip } from './ai/persona.js';

const PACE_EVERY = 15;

/** Prepara il bot di un kart; vale anche per gli umani arrivati al traguardo o scollegati. */
export function initBot(race, k) { k.ai = createBrain(race, k); }

export function thinkBot(race, k) {
  const out = { steer: 0, accel: false, brake: false, drift: false, item: false, look: false, aim: 0 };
  if (!k.ai || k.ai.pace === undefined) initBot(race, k);
  if (race.phase === PHASE.COUNTDOWN) {
    out.accel = race.countdown <= k.ai.go;
    return out;
  }
  if ((race.tick + k.idx) % PACE_EVERY === 0) updatePace(race, k);
  updateSlip(race, k);
  if (race.config.mode === MODE.BATTLE) driveBattle(race, k, out); else driveRace(race, k, out);
  useItems(race, k, out);
  shakeOff(race, k, out);
  return out;
}
