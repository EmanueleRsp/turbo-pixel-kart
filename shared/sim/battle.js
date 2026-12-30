// Regole della battaglia a palloncini.
import { BATTLE, MODE } from '../constants.js';

/** Oggetti che, colpendo, rubano il palloncino invece di farlo solo scoppiare. */
const STEALING = new Set(['stella', 'peperone', 'peperone3', 'peperoneoro']);

export function initBattle(race) {
  const on = race.config.mode === MODE.BATTLE;
  race.timeLeft = on ? BATTLE.seconds * 60 : 0;
  race.humansOutT = 0;
  for (const k of race.karts) { k.balloons = on ? BATTLE.balloons : 0; k.score = 0; k.out = false; k.outTick = 0; }
}

/** Un colpo andato a segno: punto a chi colpisce, palloncino perso (o rubato) da chi subisce. */
export function battleHit(race, k, by, item) {
  if (race.config.mode !== MODE.BATTLE || k.out || race.phase !== 'racing') return;
  const foe = by >= 0 && by !== k.idx ? race.karts[by] : null;
  if (foe && !foe.out) foe.score++;
  k.balloons = Math.max(0, k.balloons - 1);
  race.emit('balloonLost', { k: k.idx, by });
  if (foe && !foe.out && STEALING.has(item) && foe.balloons < BATTLE.balloons) {
    foe.balloons++;
    race.emit('balloonStolen', { k: foe.idx, from: k.idx });
  }
  if (k.balloons === 0) {
    k.out = true;
    k.outTick = race.tick;
    k.held = k.orbit = null;
    k.crateT = k.crateN = k.shieldT = k.cloudT = k.veilT = 0;
    k.items = [null, null];
    k.roulette = [0, 0];
    k.vx = k.vy = k.vz = k.speed = 0;
    race.emit('eliminated', { k: k.idx });
  }
}

/** Fa scorrere il tempo; true quando la battaglia è finita. */
export function stepBattle(race) {
  race.timeLeft = Math.max(0, race.timeLeft - 1);
  const alive = race.karts.filter((k) => !k.out), sides = new Set(alive.map((k) => k.team ?? `da solo ${k.idx}`));
  const humans = race.karts.some((k) => !k.bot);
  // Con tutti gli umani eliminati non si resta a guardare i bot fino allo scadere: otto secondi e si chiude.
  race.humansOutT = humans && !alive.some((k) => !k.bot) ? race.humansOutT + 1 : 0;
  return race.timeLeft === 0 || (race.karts.length > 1 && sides.size <= 1) || alive.length === 0 || race.humansOutT > 480;
}
