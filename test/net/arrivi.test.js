// La tabella d'arrivo in LAN: dopo la bandiera la gara resta viva finché arrivano gli altri, e l'ordine lo decide il server per tutti.
import './browser-paths.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { POINTS } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { stillOut } from '../../shared/sim/arrival.js';
import { createGameServer } from '../../server/app.js';
import { STAGE } from '../../shared/net/protocol.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';
const { collectResults, refreshResults } = await import('../../client/ui/results.js');

const root = fileURLToPath(new URL('../../', import.meta.url));
async function start(t, times, settings) {
  const app = createGameServer({ root, sim: { createRace }, times: { after: 400, results: 60000, ...times } }), port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  const { room } = app, a = await createTestClient(port, { name: 'Anna', code: 'annaannaannaanna' }).join(), b = await createTestClient(port, { name: 'Bruno', code: 'brunobrunobruno1' }).join();
  a.send({ t: 'settings', s: { fill: 6, cc: 150, ...settings } }); await sleep(150); a.send({ t: 'start', force: true });
  return { room, a, b };
}
/** Tutti all'ultimo rettilineo: `back`, {nome o 'bot': distanza dal traguardo}; i bot si mettono in fila dietro al loro valore. */
async function lastStretch(room, back) {
  await until(() => room.stage === STAGE.RACE, 9000, 'partenza');
  const { race } = room.match, f = race.track.finish; race.phase = 'racing'; race.goTick = race.tick; await sleep(300);
  race.karts.forEach((k) => {
    const d = back[k.name] ?? back.bot + k.idx * 130;
    Object.assign(k, { x: f.x - Math.cos(f.ang) * d, y: f.y - Math.sin(f.ang) * d, ang: f.ang, vx: Math.cos(f.ang) * 300, vy: Math.sin(f.ang) * 300, speed: 300, z: 0, vz: 0, lap: race.config.laps, invT: 900, lapTimes: [100, 100] });
    k.s = k.safeS = race.track.length - d; k.prog = race.config.laps * race.track.length - d;
  });
  return race;
}
const table = (c) => collectResults(c.session, {});
const names = (data) => data.rows.map((r) => r.name);
const kart = (race, name) => race.karts.find((k) => k.name === name);

test('i tempi arrivano a gara chiusa, uguali su ogni computer, e la gara si chiude quando non manca più nessuno', async (t) => {
  const { room, a, b } = await start(t), race = await lastStretch(room, { Anna: 200, Bruno: 260, bot: 700 });
  await until(() => a.session.race.isOver() && b.session.race.isOver(), 8000, 'bandiera'); const datas = [a, b].map(table), first = datas.map((d) => d.rows.filter((r) => r.racing).length);
  assert.ok(first.every((n) => n > 0), 'qualcuno è ancora in pista'); assert.equal(room.stage, STAGE.RACE);
  await until(() => { datas.forEach((d) => refreshResults(d)); return a.session.over && b.session.over; }, 20000, 'chiusura'); datas.forEach((d) => refreshResults(d));
  assert.equal(stillOut(race).length, 0); assert.deepEqual(names(datas[0]), names(datas[1]));
  for (const d of datas) { const times = d.rows.map((r) => r.ticks); assert.ok(times.every((v) => v > 0)); assert.deepEqual(times, [...times].sort((x, y) => x - y)); }
  assert.deepEqual(datas[0].rows.map((r) => r.ticks), datas[1].rows.map((r) => r.ticks)); assert.deepEqual(names(datas[0]).slice(0, 2).sort(), ['Anna', 'Bruno']);
  await until(() => a.room.results, 2000, 'risultati in stanza'); assert.deepEqual(a.room.results.rows.map((r) => r.name), names(datas[0])); assert.ok(a.room.results.rows.every((r) => r.gap !== null));
  assert.deepEqual([a.outcomes.length, b.outcomes.length], [1, 1], 'un esito a testa');
});

test('coppa: quando chi ospita va avanti la tabella si ferma per tutti, e i punti sono quelli', async (t) => {
  const { room, a, b } = await start(t, {}, { mode: 'coppa', cup: 'saetta' }), race = await lastStretch(room, { Anna: 200, Bruno: 260, bot: 2500 });
  await until(() => race.isOver() && a.session.race.isOver() && b.session.race.isOver(), 8000, 'bandiera'); const data = table(b);
  // Chi non ospita può andare avanti senza chiudere niente agli altri.
  await sleep(700); assert.equal(room.stage, STAGE.RACE, 'si aspettano gli arrivi'); assert.ok(stillOut(race).length > 0); await until(() => b.room.ending, 1000, 'in stanza si sa');
  a.session.destroy(); a.session = null; await until(() => room.stage === STAGE.RESULTS, 2000, 'classifica'); await until(() => b.session.over, 1000);
  refreshResults(data); assert.deepEqual(names(data), room.results.rows.map((r) => r.name)); assert.deepEqual(room.cup.table.map((r) => [r.name, r.points]), data.rows.map((r) => [r.name, r.points]));
  assert.ok(data.rows.some((r) => r.racing)); assert.deepEqual(data.rows.map((r) => r.points), POINTS.slice(0, 6));
});

test('chi ospita resta, un altro va avanti: la gara continua; dopo il tempo massimo si chiude lo stesso', async (t) => {
  const { room, a, b } = await start(t, { arrivals: 1500 }), race = await lastStretch(room, { Anna: 200, Bruno: 260, bot: 9000 });
  await until(() => race.isOver() && b.session.race.isOver(), 8000, 'bandiera'); const t0 = Date.now();
  b.session.destroy(); b.session = null; await sleep(700); assert.equal(room.stage, STAGE.RACE); assert.ok(!a.session.over);
  await until(() => room.stage === STAGE.LOBBY, 3000, 'tempo massimo'); assert.ok(Date.now() - t0 > 1000); assert.ok(stillOut(race).length > 0);
});

test('una persona fuori tempo finisce col tempo vero, e il suo esito resta quello della bandiera', async (t) => {
  const { room, a, b } = await start(t), race = await lastStretch(room, { Anna: 200, Bruno: 1500, bot: 1100 }), slow = kart(race, 'Bruno'), end = race.step;
  // Il limite di 30 secondi, senza aspettarlo: la gara si chiude appena Anna è arrivata.
  race.step = function step() { for (const k of race.karts) if (k.finished && !race.isOver()) k.finishTick = Math.min(k.finishTick, race.tick - 45 * 60); return end.call(race); };
  await until(() => race.isOver() && b.session.race.isOver(), 8000, 'bandiera'); race.step = end; assert.equal(slow.finished, false);
  const rank = race.standings().indexOf(slow.idx) + 1, data = table(b); assert.ok(data.me.racing); assert.equal(data.me.ticks, 0);
  await until(() => { refreshResults(data); return b.session.over; }, 20000, 'chiusura'); refreshResults(data);
  assert.ok(slow.lateTick > 0, 'è arrivato'); assert.ok(data.me.ticks > 0); const times = data.rows.map((r) => r.ticks); assert.deepEqual(times, [...times].sort((x, y) => x - y));
  assert.equal(b.outcomes.length, 1); const row = b.outcomes[0].o.rows.find((r) => r.name === 'Bruno'); assert.deepEqual([row.rank, row.finished, row.ticks], [rank, false, null]);
});

test('ultima gara di coppa: l\'esito aspetta che il posto sia deciso, e dice quello della classifica finale', async (t) => {
  const { room, a, b } = await start(t, {}, { mode: 'coppa', cup: 'saetta' });
  await until(() => room.stage === STAGE.RACE, 9000);
  // Si salta all'ultima gara con Anna davanti di poco a un bot.
  const bot = room.lineup.find((p) => p.bot); room.cup.round = 3;
  room.cup.table = room.lineup.map((p) => ({ ...p, points: p.name === 'Anna' ? 30 : p.id === bot.id ? 36 : 0, places: [3, 3, 3], gained: 0 }));
  const race = await lastStretch(room, { Anna: 200, Bruno: 260, bot: 1600 });
  await until(() => race.isOver(), 8000, 'bandiera'); assert.equal(room.undecided(), true); const over = race.tick;
  await until(() => a.outcomes.length && b.outcomes.length, 20000, 'esito'); assert.ok(race.tick - over > 120);
  await until(() => room.stage === STAGE.RESULTS, 20000, 'podio'); const place = room.cup.table.findIndex((r) => r.name === 'Anna') + 1, row = a.outcomes[0].o.rows.find((r) => r.name === 'Anna');
  assert.deepEqual([row.cup.place, row.cup.points], [place, room.cup.table[place - 1].points]); assert.equal(a.outcomes.length, 1);
});
