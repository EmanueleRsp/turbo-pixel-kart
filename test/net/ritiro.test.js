// Chi si scollega o smette di giocare: il kart resta fermo in pista per un po', poi è fuori, ultimo e senza punti.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { NO_INPUT, POINTS, TICK } from '../../shared/constants.js';
import { STAGE } from '../../shared/net/protocol.js';
import { drove } from '../../shared/progress/tally.js';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
async function start(t, times = {}) {
  const app = createGameServer({ root, sim: { createRace }, times: { after: 60, results: 60000, ...times } }), port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  return { port, room: app.room };
}
const member = (room, name) => [...room.members.values()].find((m) => m.name === name);
const racing = async (room) => { await until(() => room.stage === STAGE.RACE, 9000, 'partenza'); const { race } = room.match; race.phase = 'racing'; race.goTick = race.tick; return race; };
const kart = (race, name) => race.karts.find((k) => k.name === name);
const vanish = async (room, c, name) => { member(room, name).conn.ws.terminate(); await until(() => c.conn.status !== 'dentro', 2000, 'caduta'); c.conn.close(); };
/** Taglia il traguardo adesso. */
const finish = (race, k) => { k.finished = true; k.finishTick = race.tick; k.lapTimes = [600]; race.finishOrder.push(k.idx); };
async function enter(port, ...names) {
  const list = [];
  for (const n of names) list.push(await createTestClient(port, typeof n === 'string' ? { name: n } : n).join());
  return list;
}

test('scollegato: il kart resta fermo e si può superare; scaduto il tempo è ultimo, senza punti, e la gara va avanti', async (t) => {
  const { port, room } = await start(t, { match: { gone: 3 * TICK }, arrivals: 300 }), [a, b] = await enter(port, 'Anna', 'Bruno');
  a.send({ t: 'settings', s: { mode: 'coppa', fill: 4 } }); await until(() => room.settings.mode === 'coppa'); a.send({ t: 'start', force: true });
  const race = await racing(room), bruno = kart(race, 'Bruno'), { token } = b;
  await until(() => bruno.speed > 150, 6000, 'Bruno corre'); await vanish(room, b, 'Bruno');
  await until(() => bruno.speed < 20, 4000, 'si ferma'); assert.deepEqual([bruno.bot, bruno.out, bruno.gone], [false, false, true]);
  await until(() => a.session.race.karts[bruno.idx].awayT > 0, 1000, 'gli altri lo sanno');
  await until(() => bruno.out, 6000, 'ritirato'); assert.equal(bruno.quit, true); assert.equal(race.standings().at(-1), bruno.idx, 'ultimo');
  await until(() => a.events.some((e) => e.type === 'eliminated' && e.k === bruno.idx && e.quit), 2000, `lo si legge: ${JSON.stringify(a.events.filter((e) => e.type === 'eliminated'))}`);
  // Rientra tardi: guarda, e alla fine sa di essere fuori.
  const [back] = await enter(port, { name: 'Bruno', token }); await until(() => back.session?.race.karts[bruno.idx].out, 3000, 'guarda');
  assert.equal(back.session.driving, false); assert.equal(back.me.out, true);
  assert.equal(race.phase, 'racing', 'gli altri corrono ancora'); finish(race, kart(race, 'Anna'));
  await until(() => room.stage === STAGE.RESULTS, 5000, 'finita: non si aspetta chi è fuori');
  const row = room.results.rows.at(-1); assert.deepEqual([row.name, row.quit], ['Bruno', true]);
  const points = (n) => room.cup.table.find((r) => r.name === n).points; assert.deepEqual([points('Bruno'), points('Anna')], [0, POINTS[0]]);
  await until(() => back.outcomes.length, 2000, 'esito'); assert.equal(drove(back.outcomes[0].o.rows.find((r) => r.name === 'Bruno')), false, 'niente premi');
});

test('chi rientra in tempo riparte da dov\'era e tiene posto e punti', async (t) => {
  const { port, room } = await start(t, { match: { gone: 6 * TICK } }), [a, b] = await enter(port, 'Anna', 'Bruno');
  a.send({ t: 'settings', s: { mode: 'coppa', fill: 2 } }); await until(() => room.settings.mode === 'coppa'); a.send({ t: 'start', force: true });
  const race = await racing(room), bruno = kart(race, 'Bruno'); await until(() => bruno.speed > 100, 6000);
  member(room, 'Bruno').conn.ws.terminate(); await until(() => bruno.gone, 2000, 'scollegato');
  await until(() => !bruno.gone && b.session.driving && bruno.speed > 100, 7000, 'di nuovo in corsa'); assert.equal(bruno.awayT, 0);
  for (const n of ['Bruno', 'Anna']) finish(race, kart(race, n));
  await until(() => room.stage === STAGE.RESULTS, 4000); assert.equal(room.cup.table[0].name, 'Bruno'); assert.equal(room.cup.table[0].points, POINTS[0]);
});

test('collegato ma fermo: prima l\'avviso, poi è fuori; se nessuno gioca più la gara si chiude', async (t) => {
  const { port, room } = await start(t, { match: { idle: 4 * TICK }, arrivals: 300 }), [a, b] = await enter(port, 'Anna', { name: 'Bruno', controls: () => ({ ...NO_INPUT }) });
  a.send({ t: 'settings', s: { fill: 4 } }); await until(() => room.settings.fill === 4); a.send({ t: 'start', force: true });
  const race = await racing(room), bruno = kart(race, 'Bruno');
  await until(() => b.session.race.karts[bruno.idx].awayT > 0, 5000, 'avviso'); assert.equal(bruno.gone, false); assert.equal(bruno.out, false);
  await until(() => bruno.quit, 5000, 'fuori'); assert.equal(kart(race, 'Anna').out, false, 'chi guida no'); assert.equal(race.phase, 'racing');
  // Anna esce dalla stanza: è fuori subito, e non c'è più nessuno per cui correre.
  a.send({ t: 'leave' }); await until(() => race.phase === 'finished', 2000, 'chiusa'); assert.equal(kart(race, 'Anna').quit, true);
  await until(() => room.stage === STAGE.LOBBY && room.results, 4000, 'risultati'); assert.deepEqual(room.results.rows.slice(2).map((r) => r.quit), [true, true]);
});

test('chi lascia la gara dal menu può ripensarci entro lo stesso tempo', async (t) => {
  const { port, room } = await start(t, { match: { gone: 6 * TICK } }), [a, b] = await enter(port, 'Anna', 'Bruno');
  a.send({ t: 'start', force: true }); const race = await racing(room), bruno = kart(race, 'Bruno'); await until(() => bruno.speed > 100, 6000);
  b.session.destroy(); b.session = null; await until(() => bruno.gone, 2000, 'uscito'); assert.equal(bruno.out, false);
  b.send({ t: 'watch' }); await until(() => b.session?.driving && !bruno.gone, 5000, 'rientrato'); assert.equal(bruno.out, false);
});

test('chiusa la gara, dietro alla tabella i kart continuano a girare', async (t) => {
  const { port, room } = await start(t), [a] = await enter(port, 'Anna');
  a.send({ t: 'settings', s: { fill: 4 } }); await until(() => room.settings.fill === 4); a.send({ t: 'start', force: true });
  const race = await racing(room); await until(() => a.session.driving && kart(race, 'Anna').speed > 150, 6000);
  for (const k of [...race.karts].sort((x, y) => y.prog - x.prog)) finish(race, k);
  await until(() => a.session.over, 4000, 'chiusa'); const s = a.session, me = s.localIdxs[0], table = JSON.stringify(s.race.karts.map((k) => [k.rank, k.finishTick]));
  const at = () => { const k = s.frame().karts[me]; return { x: k.x, y: k.y }; }, from = at();
  for (let i = 0; i < 90; i++) { s.update(); await sleep(12); }
  const to = at(); assert.ok(Math.hypot(to.x - from.x, to.y - from.y) > 150, 'si muove ancora'); assert.ok(Math.hypot(to.x - from.x, to.y - from.y) < 900, 'senza salti');
  assert.equal(JSON.stringify(s.race.karts.map((k) => [k.rank, k.finishTick])), table, 'i risultati non cambiano');
});
