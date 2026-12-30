// «Impara a guidare»: una lezione alla volta, senza gara. Ogni lezione comincia ferma col riquadro (`hold`), riparte quando si preme proprio quel comando,
// poi si prova: se riesce si passa alla prossima, se no si torna all'inizio di quel tratto, quante volte si vuole. Contratto: docs/CONTRATTI.md, sezione 22.
// race.rule = { n: lezione, rep: volte già riuscite, phase: 'card'|'release'|'try'|'done'|'again'|'end', t: tick in questa fase, hold: il tempo è fermo,
//   armed: il comando è stato lasciato da quando c'è il riquadro, shown: il riquadro di questo tentativo si è visto, why: che cosa è andato storto, tries, begun: quanti tentativi sono cominciati in tutto, passed: lezioni riuscite, d }
import { NO_INPUT, PHASE, TICK } from '../../constants.js';
import { createKart, cruiseSpeed } from '../kart.js';
import { initItems } from '../items.js';
import { kartState } from '../items/state.js';
import { nearestSeg, progOn, relocate, sDelta } from '../progress.js';
import { LESSONS, handOut } from '../school/lessons.js';

export const DONE_TICKS = 80, AGAIN_TICKS = 105, GO_TICKS = 58;
const LIMIT = 15 * TICK;              // chi si ferma e non prova più rivede il riquadro
const AWAY = -1;                      // scatola che in questa lezione non c'è
const NEVER = 1e9;                    // moneta che non torna
const REST = [1400, 560];             // dove aspettano i kart che non servono: dall'altra parte della pista

export const init = () => ({ n: 0, rep: 0, phase: 'card', t: 0, hold: true, armed: false, shown: false, begun: 0, why: '', tries: 0, passed: LESSONS.map(() => false), d: {} });
export const place = (race) => begin(race);
/** Non finisce mai da sola: si esce dalla pausa o dalla schermata finale. */
export const over = () => false;

export const lessonOf = (race) => LESSONS[race.rule.n];
/** Quante volte va fatta la lezione. */
export const repsOf = (lesson) => lesson.reps ?? 1;
/** Quanto resta «Fatto!» prima di andare avanti: alla partenza aspetta che sia finito il «VIA!». */
export const doneFor = (lesson) => (lesson.start === undefined ? DONE_TICKS : DONE_TICKS + GO_TICKS);

/** Un kart come nuovo in (x,y): niente addosso, niente in corso. */
function put(race, idx, x, y, ang, v) {
  const k = race.karts[idx], { track } = race;
  Object.assign(k, createKart(race.config.players[idx], idx, race), { x, y, ang, bot: false });
  const speed = cruiseSpeed(race, k) * v;
  Object.assign(k, { vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, speed });
  relocate(track, k);
  Object.assign(k, { cp: k.sec, lap: 1, safeS: k.s });
  k.prog = progOn(track, k);
  race.inputs[idx] = { ...NO_INPUT };
}
const putAt = (race, idx, [x, y], v, ang = race.track.path[nearestSeg(race.track, x, y)].ang) => put(race, idx, x, y, ang, v);

/** Comincia, o ricomincia, il tentativo di adesso. */
function begin(race) {
  const { rule, track } = race, lesson = lessonOf(race);
  Object.assign(rule, { t: 0, armed: false, shown: false, begun: rule.begun + 1, d: {} });
  race.phase = PHASE.RACING; race.countdown = 0;
  race.karts.forEach((_, i) => {
    const slot = i ? lesson.others?.[i - 1]?.start : lesson.start;
    if (slot !== undefined) { const p = track.starts[slot]; put(race, i, p.x, p.y, p.ang, 0); } else if (!i) putAt(race, 0, lesson.at, lesson.v, lesson.ang);
  });
  const me = race.karts[0];
  race.karts.slice(1).forEach((_, i) => {
    const o = lesson.others?.[i];
    if (o?.gap) put(race, i + 1, me.x + Math.cos(me.ang) * o.gap, me.y + Math.sin(me.ang) * o.gap, me.ang, o.v);
    else if (!o) putAt(race, i + 1, [REST[0] + i * 60, REST[1]], 0);
  });
  race.boxes.fill(lesson.boxes ? 0 : AWAY);
  race.coinsT = race.coinsT.map((_, i) => (lesson.coins && i >= lesson.coins[0] && i < lesson.coins[1] ? 0 : NEVER));
  initItems(race);
  handOut(me, lesson.items);
  lesson.setup?.(race, rule);
  rule.d.s0 = me.s;
  // Alla seconda volta si fa da soli. In partenza però il gas va lasciato prima che il conto cominci, o il motore si ingolfa per colpa del tentativo di prima.
  if (rule.rep) wait(rule, lesson.start === undefined ? 'try' : 'release', lesson.start !== undefined);
  else if (lesson.freeze) wait(rule, 'try', false);
  else wait(rule, 'card', true);
}
function wait(rule, phase, hold) { rule.phase = phase; rule.hold = hold; rule.t = 0; if (phase === 'card') { rule.armed = false; rule.shown = true; } }

function next(race) {
  const { rule } = race;
  Object.assign(rule, { rep: 0, why: '', tries: 0 });
  if (rule.n + 1 < LESSONS.length) { rule.n++; begin(race); } else wait(rule, 'end', true);
}

/** Un passo del conto alla rovescia. */
export const count = (race) => { lessonOf(race).count?.(race, race.karts[0], race.rule.d); };

export function step(race) {
  const { rule } = race, lesson = lessonOf(race), k = race.karts[0];
  if (rule.phase === 'end') return;
  rule.t++;
  lesson.cast?.(race, rule);
  if (rule.phase === 'done') {
    if (rule.t < doneFor(lesson)) return;
    if (rule.rep < repsOf(lesson)) { begin(race); return; }
    rule.passed[rule.n] = true; next(race);
    return;
  }
  if (rule.phase === 'again') { if (rule.t >= AGAIN_TICKS) begin(race); return; }
  const far = sDelta(race.track, k.s, rule.d.s0) > lesson.reach, stuck = !lesson.patient && rule.t > LIMIT;
  const out = lesson.check(race, k, rule.d, race.events, rule) ?? (far || stuck ? lesson.late?.(rule.d) ?? 'fine' : null);
  if (out === 'ok') { rule.rep++; rule.why = ''; rule.tries = 0; wait(rule, 'done', false); } else if (out) { rule.why = out; rule.tries++; wait(rule, 'again', false); } else if (!rule.rep && !rule.shown && lesson.freeze?.(race, k, rule.d)) wait(rule, 'card', true);
}

// --- Per chi mostra le lezioni -------------------------------------------------------------------------------------

/** I comandi che fanno ripartire dal riquadro di adesso. `auto`: il kart accelera da solo (tocco). */
export const wantOf = (race, auto = false) => (auto && lessonOf(race).auto) || lessonOf(race).want;
/** Quel comando è premuto? */
export const pressing = (input, key) => (key === 'steer' ? Math.abs(input.steer) > 0.3 : !!input[key]);

/**
 * Da chiamare a ogni fotogramma col tempo fermo, coi comandi di chi impara: → true se si riparte. Vale solo un comando premuto da quando c'è il riquadro:
 * chi arriva col tasto già giù lo lascia e lo ripreme, così il gesto è quello della lezione.
 */
export function answer(race, input, { auto = false } = {}) {
  const { rule } = race;
  if (!rule.hold || rule.phase === 'end') return false;
  if (rule.phase === 'release') { if (input.accel) return false; } else {
    const want = wantOf(race, auto), down = pressing(input, want.key);
    if (!rule.armed) { rule.armed = !down; return false; }
    if (!down || (want.steer && input.steer * want.steer < 0.3) || (want.gas && !auto && !input.accel)) return false;
  }
  const k = race.karts[0];
  k.prevDrift = false; kartState(race, k).btn = false;     // il tasto premuto adesso è una pressione nuova anche per la fisica e per gli oggetti
  if (race.phase === PHASE.COUNTDOWN) k.startCharge = 0;
  wait(rule, 'try', false);
  return true;
}

/** Si riprende dalla pausa: il tasto che l'ha chiusa può essere ancora giù, e non è il gesto della lezione. Vale solo una pressione nuova. */
export function resume(race) {
  const k = race.karts[0];
  race.rule.armed = false; k.prevDrift = true; kartState(race, k).btn = true;
}

/** I comandi da dare alla gara. Dove si guarda indietro il kart va dritto da sé e a chi impara resta solo l'oggetto; con le scatole il tasto ferma il sorteggio e basta: chi lo batte più volte non lancia ciò che ha appena preso. */
export function helm(race, input) {
  const lesson = lessonOf(race);
  if (lesson.look) return { ...NO_INPUT, accel: true, item: input.item, aim: input.aim };
  return lesson.boxes ? { ...input, item: input.item && race.karts[0].roulette[0] > 1 } : input;
}

/** In questa lezione si usano gli oggetti: le caselle si mostrano solo allora. */
export const withItems = (race) => !!(lessonOf(race).items || lessonOf(race).boxes);

/** Salta alla lezione dopo. */
export const skip = (race) => { if (race.rule.phase !== 'end') next(race); };
