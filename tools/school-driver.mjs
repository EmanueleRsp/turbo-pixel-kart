// Una persona simulata che segue «Impara a guidare»: legge il riquadro, preme il comando giusto e prova. Da sola: node tools/school-driver.mjs [riflessi in tick], per ogni pilota e kart.
// La usano test/sim/scuola.test.js e la prova nel browser, che trasforma i suoi comandi in tasti veri.
import { CHARACTERS, KARTS, MODE, NO_INPUT, PHASE, TICK } from '../shared/constants.js';
import { angleDiff, clamp } from '../shared/math.js';
import { START_CALL, TRACK_ID } from '../shared/sim/school/lessons.js';
import { answer, helm, lessonOf } from '../shared/sim/rules/school.js';
import { createRace } from '../shared/sim/race.js';

const toward = (k, x, y) => clamp(angleDiff(Math.atan2(y - k.y, x - k.x), k.ang) * 3, -1, 1);

/** `wrong(id, tries)`: vero se questa volta deve sbagliare. Ritorna la funzione che dà i comandi a ogni passo. */
export function createPupil({ wrong = () => false } = {}) {
  let held = 0;
  return (race) => {
    const { rule, track } = race, k = race.karts[0], id = lessonOf(race).id, bad = wrong(id, rule.tries), { want } = lessonOf(race);
    const p = track.path[(k.seg + 9) % track.path.length], out = { ...NO_INPUT, accel: true, steer: toward(k, p.x, p.y) };
    if (rule.hold) {
      // Prima lascia tutto, poi preme: come chi legge e poi fa.
      if (rule.phase === 'release' || !rule.armed) { held = 0; return { ...NO_INPUT }; }
      return { ...NO_INPUT, accel: want.key === 'accel' || race.phase !== PHASE.COUNTDOWN, [want.key]: true, steer: want.steer ?? 0 };
    }
    held++;
    if (rule.phase !== 'try') return out;
    if (id === 'guida' && !bad) {
      const c = track.coins.find((q, i) => race.coinsT[i] === 0 && q.x > k.x + 30);
      if (c) out.steer = toward(k, c.x, c.y);
    } else if (id === 'derapata' || id === 'viola') {
      const goal = bad ? 0 : id === 'viola' ? 3 : 1;
      out.drift = !bad || rule.t < 26 ? k.driftLv < goal || !goal : false;
      if (rule.t < 26) out.drift = true;
      if (k.driftLv >= goal && goal) out.drift = false;
      if (k.drift || rule.t < 26) out.steer = clamp(out.steer * 1.2 - 0.25, -1, 0.4);
    } else if (['lancio', 'banana', 'difesa', 'taglio', 'scatole'].includes(id)) {
      out.item = id === 'difesa' ? !bad : held < 6;
      if (id === 'lancio') out.steer = bad ? 0.9 : toward(k, race.karts[1].x, race.karts[1].y);
      if (id === 'banana' && bad) out.item = true;
      if (id === 'taglio') out.steer = bad ? toward(k, p.x, p.y) : toward(k, 960, 3440);
      if (id === 'scatole') out.item = held < 6 && rule.shown;
    } else if (id === 'acrobazia') out.drift = !bad && k.trickOk > 0 && k.trickOk < 30;
    else if (id === 'partenza') out.accel = race.phase !== PHASE.COUNTDOWN || bad || race.countdown <= START_CALL * TICK - 6;
    return out;
  };
}

/**
 * Tutte le lezioni dall'inizio, senza schermo. `lag`: riflessi, in tick; `keys`: comandi tutto o niente, come la tastiera; `wrong`: come sopra.
 * Ritorna {race, ticks: tempo di guida, tries: {lezione: volte non riuscite}, whys: ['lezione:errore'], ended}.
 */
export function runSchool({ char = CHARACTERS[0].id, body = KARTS[0].id, lag = 0, keys = false, wrong, max = 400 * TICK } = {}) {
  const players = [0, 1, 2].map((i) => ({ id: `p${i}`, name: `P${i}`, char: i ? CHARACTERS[i].id : char, body: i ? KARTS[i].id : body, bot: i > 0 }));
  const race = createRace({ trackId: TRACK_ID, mode: MODE.RACE, cc: 50, seed: 1, players, items: true, power: false, rules: { school: true } });
  const think = createPupil({ wrong }), me = race.karts[0], tries = {}, whys = [];
  let ticks = 0, late = [], ang = me.ang, before = '';
  for (let i = 0; i < max && race.rule.phase !== 'end'; i++) {
    const c = think(race), { id } = lessonOf(race);
    if (race.rule.hold) { if (answer(race, c)) late = Array(lag).fill(c); continue; }
    // Chi ha i riflessi lenti conta su quanto il kart sta già girando; in derapata tiene e basta.
    if (keys) { const s = c.drift ? c.steer : c.steer - angleDiff(me.ang, ang) * 2.4 * lag; c.steer = s < -0.3 ? -1 : s > 0.3 ? 1 : 0; }
    ang = me.ang; late.push(c);
    if (late.length > lag + 1) late.shift();
    race.setInput(0, helm(race, late[0])); race.step(); ticks++;
    const now = race.rule.phase;
    if (now === 'again' && before !== now) { tries[id] = (tries[id] || 0) + 1; whys.push(`${id}:${race.rule.why}`); }
    before = now;
  }
  return { race, ticks, tries, whys, ended: race.rule.phase === 'end' };
}

// Senza moduli di Node: la prova nel browser importa anche questo file.
if (globalThis.process?.argv?.[1]?.endsWith('school-driver.mjs')) {
  const lag = +(process.argv[2] ?? 8);
  for (const { id: char } of CHARACTERS) for (const { id: body } of KARTS) {
    const r = runSchool({ char, body, lag, keys: true });
    console.log(`${char.padEnd(10)} ${body.padEnd(10)} ${r.ended ? `finite in ${Math.round(r.ticks / TICK)} s di guida` : 'NON finite'}  ${r.whys.slice(0, 6).join(' ') || 'nessun errore'}`);
  }
}
