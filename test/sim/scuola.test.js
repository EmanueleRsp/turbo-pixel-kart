// «Impara a guidare»: le lezioni si finiscono, chi sbaglia rifà lo stesso tratto, ogni volta succede la stessa cosa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, CHARACTERS, CUPS, KARTS, LANDS, NO_INPUT, PLANNED, ROCKET, SURF, TICK, TRACKS } from '../../shared/constants.js';
import { getTrack, surfAt } from '../../shared/track/index.js';
import { LESSONS, START_CALL, TRACK_ID } from '../../shared/sim/school/lessons.js';
import { answer, doneFor, helm, lessonOf, repsOf, resume, skip, wantOf } from '../../shared/sim/rules/school.js';
import { runSchool } from '../../tools/school-driver.mjs';

const ids = LESSONS.map((l) => l.id), track = getTrack(TRACK_ID);
/** Le lezioni appena cominciate, portate alla `id`. */
function at(id) {
  const { race } = runSchool({ max: 0 });
  while (lessonOf(race).id !== id) skip(race);
  return race;
}
const ctl = (o = {}) => ({ ...NO_INPUT, ...o });
/** Lascia e ripreme il comando del riquadro. */
function go(race, o = {}) { const w = wantOf(race); answer(race, ctl()); assert.ok(answer(race, ctl({ steer: w.steer ?? 0, accel: !!w.gas, [w.key]: true, ...o })), 'col suo comando si riparte'); }
/** Avanti coi comandi `c(race)` finché la fase cambia; → la fase nuova. */
function until(race, c, max = 20 * TICK) {
  const { phase } = race.rule;
  for (let i = 0; i < max && race.rule.phase === phase && !race.rule.hold; i++) { race.setInput(0, helm(race, c(race))); race.step(); }
  return race.rule.phase;
}

test('la pista scuola non si sceglie da nessuna parte', () => {
  assert.equal(track.name, 'Pista scuola'); assert.equal(track.arena, false); assert.equal(track.starts.length, 12);
  for (const list of [TRACKS, ARENAS, LANDS, PLANNED.tracks, PLANNED.arenas]) assert.ok(!list.some((t) => t.id === TRACK_ID));
  assert.ok(!CUPS.some((c) => c.tracks.includes(TRACK_ID)));
  for (const { at: p } of LESSONS) if (p) assert.equal(surfAt(track, ...p), SURF.ROAD, 'ogni lezione comincia sulla strada');
});

test('chi fa i gesti giusti finisce tutte le lezioni al primo colpo, con ogni pilota e ogni kart', () => {
  for (const { id: char } of CHARACTERS) for (const { id: body } of KARTS) {
    const r = runSchool({ char, body });
    assert.ok(r.ended, `${char} ${body}: si ferma a ${lessonOf(r.race).id}`); assert.deepEqual(r.whys, [], `${char} ${body}`);
    assert.ok(r.race.rule.passed.every(Boolean)); assert.ok(r.ticks < 60 * TICK, 'di guida ce n\'è meno di un minuto');
  }
});

test('le finisce anche chi ha la tastiera e un quarto di secondo di riflessi', () => {
  for (const { id: body } of KARTS) for (const lag of [8, 14]) {
    const r = runSchool({ body, lag, keys: true });
    assert.ok(r.ended, `${body}, riflessi ${lag}: si ferma a ${lessonOf(r.race).id}`); assert.ok(r.whys.length <= 2, r.whys.join(' '));
  }
});

test('stessi comandi, stesso stato', () => {
  const run = () => runSchool({ wrong: (id, tries) => tries < 1 }).race.snapshot();
  assert.deepEqual(run(), run());
});

test('chi sbaglia ogni lezione una volta sente che cosa non va, rifà lo stesso tratto e arriva in fondo', () => {
  const r = runSchool({ wrong: (id, tries) => tries < 1 });
  assert.ok(r.ended);
  assert.deepEqual([...new Set(r.whys)], ['guida:fine', 'derapata:presto', 'viola:presto', 'lancio:mancato', 'banana:tieni', 'difesa:lasciato', 'taglio:strada', 'acrobazia:salto', 'partenza:presto']);
});

test('a tempo fermo si riparte solo con quel comando, premuto da quando c\'è il riquadro', () => {
  const race = at('derapata');
  assert.equal(race.rule.hold, true);
  assert.equal(answer(race, ctl({ drift: true, steer: -1 })), false, 'era già premuto');
  assert.equal(answer(race, ctl({ accel: true })), false);
  assert.equal(answer(race, ctl({ accel: true, drift: true })), false, 'senza sterzo non basta'); assert.equal(answer(race, ctl({ accel: true, drift: true, steer: 1 })), false, 'e nemmeno dall\'altra parte');
  assert.equal(answer(race, ctl({ drift: true, steer: -1 })), false, 'senza accelerare la derapata si spegne'); assert.equal(answer(at('derapata'), ctl({ accel: true })), false);
  assert.equal(answer(race, ctl({ accel: true, drift: true, steer: -1 })), true); assert.equal(race.rule.phase, 'try'); assert.equal(race.rule.hold, false);
});

test('chi non riesce torna all\'inizio di quel tratto, uguale a prima, quante volte vuole', () => {
  const race = at('viola'), pose = () => { const k = race.karts[0]; return [k.x, k.y, k.ang, k.speed, k.boostT, k.coins]; }, first = pose();
  for (let n = 1; n <= 4; n++) {
    go(race); assert.equal(until(race, () => ctl({ accel: true })), 'again'); assert.equal(race.rule.tries, n);
    until(race, () => ctl({ accel: true })); assert.equal(race.rule.phase, 'card'); assert.deepEqual(pose(), first); assert.equal(lessonOf(race).id, 'viola');
  }
});

test('chi si ferma e non fa nulla rivede il riquadro; nella prima lezione lo si aspetta', () => {
  const race = at('taglio'); go(race);
  assert.equal(until(race, () => ctl(), 16 * TICK), 'again');
  const calm = at('guida'); go(calm);
  assert.equal(until(calm, () => ctl(), 30 * TICK), 'try');
});

test('il disco della difesa arriva sempre nello stesso istante, e la Banana tenuta dietro lo ferma', () => {
  const when = [];
  for (let n = 0; n < 3; n++) { const race = at('difesa'); go(race); assert.equal(until(race, () => ctl({ item: true })), 'done'); when.push(race.tick); assert.equal(race.karts[0].spinT, 0); }
  assert.equal(new Set(when).size, 1);
  const race = at('difesa'); go(race);
  assert.equal(until(race, () => ctl()), 'again'); assert.equal(race.rule.why, 'lasciato');
});

test('le scatole danno sempre un Disco e una Banana, e le caselle restano due', () => {
  const race = at('scatole');
  assert.equal(race.rule.hold, false, 'qui il riquadro aspetta la prima scatola'); until(race, () => ctl({ accel: true })); assert.equal(race.rule.phase, 'card');
  go(race); assert.equal(until(race, () => ctl({ accel: true })), 'done');
  assert.deepEqual(race.karts[0].items.map((i) => i.id), ['disco', 'buccia']);
});

test('il semaforo: la cifra che dice il riquadro cade nella finestra buona, prima il motore si ingolfa', () => {
  assert.ok(START_CALL * TICK <= ROCKET.early && START_CALL * TICK > ROCKET.best, 'premendo appena compare si ha il turbo più lungo');
  const start = (when) => {
    const race = at('partenza'); go(race, { accel: true }); assert.equal(until(race, () => ctl({ accel: true })), 'done');
    until(race, () => ctl()); assert.equal(race.rule.phase, 'release'); assert.equal(answer(race, ctl({ accel: true })), false, 'prima si lascia'); answer(race, ctl());
    until(race, (r) => ctl({ accel: r.countdown <= when }));
    return [race.rule.phase, race.rule.why];
  };
  assert.deepEqual(start(START_CALL * TICK), ['done', '']); assert.deepEqual(start(START_CALL * TICK - 20), ['done', '']);
  assert.deepEqual(start(3 * TICK), ['again', 'presto']); assert.deepEqual(start(20), ['again', 'tardi']);
});

test('saltare porta alla lezione dopo senza darla per fatta', () => {
  const race = at('guida'); for (const id of ids) { assert.equal(lessonOf(race).id, id); skip(race); }
  assert.equal(race.rule.phase, 'end'); assert.ok(race.rule.passed.every((v) => !v)); skip(race); assert.equal(race.rule.phase, 'end');
  assert.ok(LESSONS.every((l) => repsOf(l) <= 2 && doneFor(l) < 4 * TICK));
});

test('chi accelera da solo parte dallo sterzo', () => {
  const race = at('guida'); answer(race, ctl(), { auto: true });
  assert.equal(answer(race, ctl({ accel: true }), { auto: true }), false); assert.equal(answer(race, ctl({ steer: 0.6 }), { auto: true }), true);
});

/** Una derapata con ogni pilota e kart: salto e sterzo tenuti finché non è vero `rel(da quanto ci sono le scintille giuste)`. → {esito: quante volte}. */
function drifts(id, goal, rel, { accel = true, side = () => -1 } = {}) {
  const tally = {};
  for (const { id: char } of CHARACTERS) for (const { id: body } of KARTS) {
    const { race } = runSchool({ char, body, max: 0 }); while (lessonOf(race).id !== id) skip(race);
    go(race); let since = 0, n = 0;
    until(race, ({ karts: [k] }) => { if (since || k.driftLv >= goal) since++; const off = rel(since); return ctl({ accel, drift: !off, steer: off ? 0 : side(n++) }); });
    const out = race.rule.why || race.rule.phase; tally[out] = (tally[out] || 0) + 1;
  }
  return tally;
}

test('chi tiene la derapata troppo a lungo si sente dire di lasciare, non che andava piano', () => {
  for (const [id, goal] of [['derapata', 1], ['viola', 3]]) {
    const n = CHARACTERS.length * KARTS.length;
    assert.deepEqual(drifts(id, goal, (since) => since > 6), { done: n }, `${id}: un decimo di secondo di riflessi`);
    assert.deepEqual(drifts(id, goal, () => false), { oltre: n }, `${id}: non lascia mai`);
    const late = drifts(id, goal, (since) => since > 30); assert.deepEqual(Object.keys(late).filter((k) => !['done', 'oltre'].includes(k)), [], `${id}: ${JSON.stringify(late)}`);
  }
});

test('chi smette di accelerare in derapata sente quello', () => {
  assert.deepEqual(Object.keys(drifts('viola', 3, () => false, { accel: false, side: (n) => (n < 30 ? -1 : 1) })), ['gas'], 'allarga e perde velocità prima delle viola');
});

test('chi saltella prima della rampa vede comunque la spiegazione dell\'acrobazia', () => {
  for (let d = 0; d < 24; d++) {
    const race = at('acrobazia'); let n = 0;
    until(race, () => ctl({ accel: true, drift: (n++ + d) % 12 < 6 }));
    assert.deepEqual([race.rule.phase, race.rule.shown, race.rule.rep], ['card', true, 0], `saltelli sfasati di ${d}`);
    go(race); n = 0; assert.equal(until(race, () => ctl({ accel: true, drift: n++ < 6 })), 'done');
  }
});

test('chi preme al momento giusto ma lascia prima del via sente di tenere premuto', () => {
  const why = (c) => { const race = at('partenza'); go(race, { accel: true }); let n = 0; until(race, () => ctl({ accel: c(n++, race) })); return race.rule.why; };
  assert.equal(why((n) => n < 36), 'lasciato'); assert.equal(why((n, r) => n < 20 || r.countdown < 20), 'tardi', 'ripremuto troppo tardi'); assert.equal(why(() => true), '');
});

test('nella lezione delle scatole battere il tasto non lancia ciò che si è appena preso', () => {
  for (let d = 0; d < 12; d++) {
    const race = at('scatole'), mash = () => ctl({ accel: true, item: (race.tick + d) % 12 < 4 });
    until(race, mash); assert.equal(race.rule.phase, 'card'); go(race); assert.equal(until(race, mash), 'done');
    assert.deepEqual(race.karts[0].items.map((i) => i?.id), ['disco', 'buccia'], `sfasato di ${d}`);
  }
});

test('il tasto che chiude la pausa non vale come gesto della lezione', () => {
  const race = at('lancio'), item = ctl({ accel: true, item: true });
  answer(race, ctl()); resume(race);
  assert.equal(answer(race, item), false, 'ancora giù dalla pausa'); assert.equal(answer(race, ctl()), false); assert.equal(answer(race, item), true, 'lasciato e ripremuto');
  // Anche in piena prova: il tasto ancora giù non usa l'oggetto, nemmeno lasciandolo.
  const fresh = at('taglio'); go(fresh); fresh.setInput(0, ctl({ accel: true })); fresh.step(); resume(fresh);
  for (const c of [item, item, ctl({ accel: true })]) { fresh.setInput(0, c); fresh.step(); }
  assert.equal(fresh.karts[0].items[0]?.id, 'peperone'); assert.equal(fresh.karts[0].boostT, 0);
});
