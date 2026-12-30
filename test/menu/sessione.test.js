import './loader.mjs';
import { TERZO, VESTITO, IO, PILOTI } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createLocalSession } = await import('../../client/game/local-session.js');
const { createRecorder, createGhost } = await import('../../client/game/ghost.js');
const { buildDrivers, raceConfig, humanIdxs } = await import('../../client/game/setup.js');
const { MODE, PHASE, NO_INPUT, COUNTDOWN_TICKS } = await import('../../shared/constants.js');

const picks = [{ char: IO, body: 'classico' }, { char: TERZO, body: 'bolla' }, { char: PILOTI[2], body: 'freccia' }];
const make = (o = {}, opts) => {
  const drivers = buildDrivers({ picks, players: o.players || 1, bots: o.bots ?? 3, seed: 4 });
  const config = raceConfig({ trackId: 'prato', cls: '100', drivers, seed: 4, ...o });
  return createLocalSession(config, humanIdxs(config), opts);
};
const run = (s, ms, from = 0, step = 16) => { for (let t = from; t <= from + ms; t += step) s.update(t); return from + ms; };
/** Guida dritta verso la linea centrale: basta per chiudere i giri. */
const drive = (s) => {
  const k = s.race.karts[s.localIdxs[0]], p = s.track.path, q = p[(k.seg + 8) % p.length];
  const d = Math.atan2(q.y - k.y, q.x - k.x) - k.ang;
  s.setInput(0, { ...NO_INPUT, accel: s.race.phase === PHASE.RACING, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(d), Math.cos(d)) * 2.5)) });
};

test('passo fisso: i tick seguono il tempo a qualunque frequenza', () => {
  for (const step of [4, 7, 16, 33, 50]) {
    const s = make(); run(s, 2000, 0, step);
    assert.ok(Math.abs(s.race.tick - 120) <= 4, `${step} ms: ${s.race.tick} tick`);
  }
});

test('dopo un blocco lungo non recupera di corsa', () => {
  const s = make(); s.update(0); s.update(16); const t = s.race.tick; s.update(9000);
  assert.ok(s.race.tick - t <= 8);
});

test('in pausa il tempo non passa e alla ripresa non salta', () => {
  const s = make(); let t = run(s, 500); const n = s.race.tick;
  s.setPaused(true); t = run(s, 3000, t); assert.equal(s.race.tick, n);
  s.setPaused(false); s.update(t); s.update(t + 17); assert.ok(s.race.tick - n <= 2);
});

test('un tocco più breve di un tick arriva comunque alla simulazione', () => {
  const s = make(), seen = [], idx = s.localIdxs[0], orig = s.race.setInput.bind(s.race);
  s.race.setInput = (i, v) => { if (i === idx) seen.push(v.item); orig(i, v); };
  s.update(0); s.update(1);
  s.setInput(0, { ...NO_INPUT, item: true }); s.setInput(0, { ...NO_INPUT });
  s.update(20); s.update(40);
  assert.deepEqual(seen.slice(0, 2), [true, false]);
});

test('i fotogrammi interpolano tra due tick senza toccare la gara', () => {
  const s = make(); let t = run(s, 4000 + 1500);
  s.race.karts[0].bot = true; t = run(s, 1500, t);
  const k = s.race.karts[0], f = s.frame().karts[0];
  assert.notEqual(f, k); assert.ok(Math.hypot(f.x - k.x, f.y - k.y) < 12); assert.equal(s.frame().karts.length, 4);
});

test('gli eventi si consegnano una volta sola', () => {
  const s = make(); run(s, 4300);
  const e = s.drainEvents(); assert.ok(e.some((x) => x.type === 'go')); assert.equal(e.filter((x) => x.type === 'countdown').length, 3); assert.equal(s.drainEvents().length, 0);
});

test('due giocatori: ogni comando va al suo kart', () => {
  const s = make({ players: 2, bots: 0 }); assert.equal(s.localIdxs.length, 2);
  let t = run(s, 4200); const x0 = s.localIdxs.map((i) => ({ x: s.race.karts[i].x, y: s.race.karts[i].y }));
  s.setInput(1, { ...NO_INPUT, accel: true }); t = run(s, 1500, t);
  const d = s.localIdxs.map((i, n) => Math.hypot(s.race.karts[i].x - x0[n].x, s.race.karts[i].y - x0[n].y));
  assert.ok(d[1] > 60 && d[0] < 30, String(d));
});

test('in più giocatori la gara aspetta tutti, anche oltre i 30 secondi dal primo arrivo', () => {
  const s = make({ players: 3, bots: 2, laps: 1 }), [a, b, c] = s.localIdxs, { race } = s;
  let t = run(s, 4200);
  const arrive = (i) => { const k = race.karts[i]; k.finished = true; k.finishTick = race.tick; k.lapTimes = [race.tick]; race.finishOrder.push(i); };
  arrive(a); t = run(s, 60000, t); assert.equal(race.phase, PHASE.RACING, 'un minuto dopo si corre ancora');
  assert.equal(s.frame().karts[a].bot, false, 'nel disegno resta un giocatore'); assert.equal(race.karts[a].finished, true);
  arrive(b); t = run(s, 1000, t); assert.equal(race.phase, PHASE.RACING);
  arrive(c); run(s, 100, t); assert.equal(race.phase, PHASE.FINISHED);
});

test('prova a tempo: si registra il fantasma, lo si salva e lo si ripropone fedele', () => {
  const rec = make({ mode: MODE.TRIAL, bots: 0, laps: 1, items: false }), path = [];
  let t = 0;
  while (rec.race.phase !== PHASE.FINISHED && t < 120000) {
    drive(rec); t += 1000 / 60; rec.update(t);
    if (rec.goTick !== null && !rec.race.karts[0].finished) path[rec.race.tick - rec.goTick] = { x: rec.race.karts[0].x, y: rec.race.karts[0].y };
  }
  assert.equal(rec.race.phase, PHASE.FINISHED, 'la gara di prova deve chiudersi');
  assert.equal(rec.goTick, COUNTDOWN_TICKS);
  const total = rec.race.karts[0].lapTimes[0], packed = JSON.parse(JSON.stringify(rec.recorder.pack({ char: IO, body: 'classico', ...VESTITO, total })));
  assert.ok(packed.data.length < 40000);
  const g = createGhost(packed);
  for (let i = 0; i < path.length; i += 7) if (path[i]) { const p = g.at(i); assert.ok(Math.hypot(p.x - path[i].x, p.y - path[i].y) < 6, `tick ${i}`); }

  // Stessa gara partendo un secondo dopo: il fantasma è davanti e il distacco è positivo.
  const s = make({ mode: MODE.TRIAL, bots: 0, laps: 1, items: false }, { ghost: packed });
  for (t = 0; t < 14000; t += 1000 / 60) { if (t > 5200) drive(s); s.update(t); }
  assert.ok(s.ghostDelta > 0.5 && s.ghostDelta < 3, String(s.ghostDelta));
  const f = s.frame(); assert.equal(f.karts.length, 2); assert.equal(f.karts[1].isGhost, true); assert.ok(f.karts[1].ghostT > 0);
  for (const key in VESTITO) assert.equal(f.karts[1][key], VESTITO[key], 'il fantasma conserva l\'aspetto');
  assert.equal(s.race.karts.length, 1); assert.deepEqual(s.race.standings(), [0]);
});

test('fantasmi rovinati: si ignorano', () => {
  for (const bad of [null, {}, { v: 1, step: 4, data: '***' }, { v: 1, step: 4, data: '' }, { v: 9, step: 4, data: 'AAAA' }]) assert.equal(createGhost(bad), null);
  assert.equal(createRecorder().pack({}).data, '');
});

test('risultati: vale la classifica della simulazione, congelata alla bandiera', async () => {
  const { collectResults } = await import('../../client/ui/results.js');
  const kart = (id, lapTimes) => ({ id, name: id, char: IO, body: 'classico', bot: id !== 'g1', finished: lapTimes.length > 0, lapTimes });
  const session = {
    localIdxs: [0], track: { id: 'prato' },
    race: { config: { mode: MODE.RACE }, karts: [kart('g1', [100]), kart('fermo', []), kart('b', [120]), kart('a', [110])], standings: () => [0, 3, 2, 1] },
  };
  const { rows, me } = collectResults(session, {});
  assert.deepEqual(rows.map((r) => r.id), ['g1', 'a', 'b', 'fermo']);
  assert.deepEqual(rows.map((r) => r.pos), [1, 2, 3, 4]);
  assert.ok(me.id === 'g1' && rows[1].points > rows[3].points && rows[3].ticks === 0);
});
