// Dopo la chiusura il server non manda più niente: dietro alla tabella d'arrivo i kart continuano a girare per conto di questo computer.
// È solo scena, su una gara a parte: tempi, posti e premi restano quelli del server.
import { PHASE, TICK } from '/shared/constants.js';
import { dist2, lerp, lerpAngle } from '/shared/math.js';
import { createRace } from '/shared/sim/race.js';

const STEP_MS = 1000 / TICK, MAX_CATCHUP_MS = 100;
/** Ciò che serve per ripartire da dov'erano; il resto (oggetti addosso, effetti) in un giro d'onore non conta. */
const KEEP = ['x', 'y', 'z', 'ang', 'vx', 'vy', 'vz', 's', 'prog', 'seg', 'speed', 'lap', 'cp', 'coins', 'onGround', 'gliding', 'surf', 'antigrav', 'finished', 'finishTick', 'out', 'quit', 'rank'];
const POSE = ['x', 'y', 'z', 'ang'], SHOW = [...POSE, 'speed', 'steer', 'drift', 'driftLv', 'onGround', 'gliding', 'pitch', 'surf', 'boostT', 'spinT', 'respawnT'];

export function createEncore(race) {
  const show = createRace(race.config), prev = race.karts.map(() => ({}));
  show.trackState = race.trackState; show.tick = race.tick; show.hazardTick = race.hazardTick; show.finishOrder = [...race.standings()];
  race.karts.forEach((k, i) => {
    const s = show.karts[i];
    for (const key of KEEP) if (k[key] !== undefined) s[key] = k[key];
    s.safeS = k.s; s.items = [null, null]; s.bot = false;
  });
  show.phase = PHASE.FINISHED;
  for (const k of show.karts) show.setBot(k.idx, true);
  let last = null, acc = 0;
  const remember = () => show.karts.forEach((k, i) => { for (const key of POSE) prev[i][key] = k[key]; });
  remember();
  return {
    race: show,
    /** Fa passare il tempo e scrive in `views` dove sono i kart adesso. */
    update(now, views) {
      acc += last === null ? 0 : Math.min(MAX_CATCHUP_MS, Math.max(0, now - last)); last = now;
      while (acc >= STEP_MS) { acc -= STEP_MS; remember(); show.step(); }
      const a = acc / STEP_MS;
      show.karts.forEach((k, i) => {
        const v = views[i], p = prev[i];
        for (const key of SHOW) v[key] = k[key];
        if (dist2(p.x, p.y, k.x, k.y) < 120 ** 2) { v.x = lerp(p.x, k.x, a); v.y = lerp(p.y, k.y, a); v.z = lerp(p.z, k.z, a); v.ang = lerpAngle(p.ang, k.ang, a); }
      });
    },
  };
}
