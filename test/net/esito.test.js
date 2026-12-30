// L'esito di una gara in LAN: a ciascuno il suo, senza far girare il codice degli account.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { STAGE, CLOSE, PROTOCOL, cleanCode } from '../../shared/net/protocol.js';
import { hashCode } from '../../shared/hash.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const A = 'annaannaannaanna', B = 'brunobrunobruno1';
async function start(t, times) {
  const app = createGameServer({ root, sim: { createRace }, times }), port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  return { port, room: app.room };
}
/** Fa finire la gara in corso adesso, con chi si chiama così nell'ordine dato e gli altri dietro. */
function flag(room, ...names) {
  const { race } = room.match, order = names.map((n) => race.karts.findIndex((k) => k.name === n));
  race.karts.forEach((k) => { if (!order.includes(k.idx)) order.push(k.idx); });
  order.forEach((i, n) => { const k = race.karts[i]; k.finished = true; k.finishTick = race.tick + n; }); race.finishOrder = order;
}
/** Aspetta che si parta, saltando il conto alla rovescia. */
async function racing(room) { await until(() => room.stage === STAGE.RACE, 9000, 'partenza'); const { race } = room.match; race.phase = 'racing'; race.goTick = race.tick; }

test('ognuno riceve l\'esito col proprio account, degli altri solo l\'impronta', async (t) => {
  const { port, room } = await start(t, { after: 300, results: 60000 });
  const a = await createTestClient(port, { name: 'Anna', code: A }).join(), b = await createTestClient(port, { name: 'Bruno', code: B }).join(), c = await createTestClient(port, { name: 'Carlo', code: 'non valido' }).join();
  a.send({ t: 'settings', s: { fill: 6, skill: 'difficile', cc: 150 } }); await sleep(150); a.send({ t: 'start', force: true });
  await racing(room); await sleep(900);
  // Carlo se ne va alla stanza prima dell'arrivo: non ha finito la gara, quindi non la registra.
  c.session.destroy(); c.session = null;
  await sleep(100); flag(room, 'Bruno', 'Anna'); await until(() => a.outcomes.length && b.outcomes.length, 4000, 'esito');
  const [{ o, race }] = a.outcomes, other = b.outcomes[0].o, row = (x, n) => x.rows.find((r) => r.name === n);
  assert.equal(race, a.session.raceId); assert.equal(o.id, other.id); assert.match(o.id, /^[0-9a-f]{10}-\d+$/);
  assert.deepEqual([o.kind, o.complete, o.skill, o.cc, o.context, o.rows.length], ['lan', true, 'difficile', 150, null, 6]);
  assert.deepEqual([row(o, 'Anna').account, row(o, 'Bruno').account, row(other, 'Bruno').account, row(other, 'Anna').account], [A, null, B, null]);
  assert.deepEqual([row(o, 'Bruno').tag, row(other, 'Anna').tag, row(o, 'Carlo').tag], [hashCode(B), hashCode(A), null]);
  assert.deepEqual([row(o, 'Bruno').rank, row(o, 'Anna').rank, row(o, 'Anna').drove], [1, 2, 1]); assert.equal(row(o, 'Anna').seat, -1);
  assert.ok(!a.raw.join().includes(B) && !b.raw.join().includes(A) && !c.raw.join().includes(A) && !c.raw.join().includes(B), 'il codice degli altri non arriva mai');
  await until(() => room.stage === STAGE.LOBBY); assert.equal(c.outcomes.length, 0); assert.equal(a.outcomes.length, 1, 'una volta sola');
});

test('chi cade proprio all\'arrivo trova l\'esito quando rientra; in coppa l\'ultima gara porta la classifica finale', async (t) => {
  const { port, room } = await start(t, { after: 200, results: 60000 });
  const a = await createTestClient(port, { name: 'Anna', code: A }).join(), b = await createTestClient(port, { name: 'Bruno', code: B }).join();
  a.send({ t: 'settings', s: { mode: 'coppa', cup: 'saetta', fill: 4 } }); await sleep(150); a.send({ t: 'start', force: true });
  for (let r = 0; r < 4; r++) {
    await racing(room); await sleep(300);
    const drop = r === 3, m = [...room.members.values()].find((x) => x.name === 'Bruno');
    if (drop) { m.conn.ws.terminate(); await until(() => !m.conn, 2000); }
    flag(room, 'Anna', 'Bruno'); await until(() => a.outcomes.length === r + 1, 4000, `esito ${r + 1}`);
    if (!drop) { await until(() => room.stage === STAGE.RESULTS); a.send({ t: 'next' }); }
  }
  assert.deepEqual(a.outcomes.map((m) => m.o.context.cup), [1, 2, 3, 4].map((race) => ({ id: 'saetta', cls: '100', race, last: race === 4 })));
  const last = a.outcomes[3].o; assert.deepEqual(last.rows.slice(0, 2).map((r) => [r.name, r.cup]), [['Anna', { place: 1, points: 60 }], ['Bruno', { place: 2, points: 48 }]]); assert.equal(a.outcomes[2].o.rows[0].cup, null);
  await until(() => b.outcomes.length === 4, 8000, 'esito a chi rientra'); assert.equal(b.outcomes[3].o.rows[1].account, B);
});

test('un altro gioco o un\'altra versione ricevono un codice che lo dice', async (t) => {
  const { port } = await start(t), knock = (msg) => new Promise((ok) => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`); ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', ...msg }))); ws.on('close', ok); });
  assert.equal(await knock({ v: PROTOCOL, game: 'scacchi' }), CLOSE.GAME); assert.equal(await knock({ v: PROTOCOL - 1, game: 'scacchi' }), CLOSE.GAME); assert.equal(await knock({ v: PROTOCOL - 1 }), CLOSE.VERSION);
  assert.deepEqual([cleanCode(A), cleanCode('corto'), cleanCode(`${A}x`), cleanCode({}), cleanCode(null)], [A, null, null, null, null]);
});
