// Chi può entrare in una lobby, richieste, espulsioni, host e chiusura.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { CLOSE, STAGE } from '../../shared/net/protocol.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
async function start(t, times = {}, more = {}) {
  const app = createGameServer({ root: null, sim: { createRace }, times, ...more, root }), port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  const code = (n) => `${n.toLowerCase()}${'x'.repeat(16)}`.slice(0, 16);
  const person = (name, over = {}) => createTestClient(port, { name, code: code(name), ...over });
  return { app, port, room: app.room, person };
}
/** La richiesta di `name` è davanti a chi ospita. → il suo numero */
const asking = (host, name) => until(() => host.desk?.asks.find((x) => x.name === name)?.id, 3000, `richiesta di ${name}`);
const closed = (c, code) => until(() => c.codes?.includes(code) || (c.conn.status === 'chiuso' && c.conn.code === code), 4000, `chiusura ${code}`);

test('su richiesta: chi ospita accetta o rifiuta; dopo due rifiuti non lo si sente più', async (t) => {
  const { room, person } = await start(t, { ask: 300 });
  const a = await person('Anna').join(); a.send({ t: 'access', v: 'richiesta' }); await until(() => room.access === 'richiesta');
  const b = person('Bruno'); b.conn.open(); await asking(a, 'Bruno');
  assert.equal(a.desk.asks[0].name, 'Bruno'); await until(() => b.waiting, 2000); assert.equal(b.waiting.host, 'Anna'); assert.equal(room.members.size, 1);
  a.send({ t: 'answer', id: a.desk.asks[0].id, yes: true }); await until(() => b.room && b.conn.status === 'dentro', 2000, 'accettato');
  // La lista delle richieste la riceve solo chi ospita.
  assert.equal(b.desk, null);
  const c = person('Carla'); c.conn.open(); a.send({ t: 'answer', id: await asking(a, 'Carla'), yes: false }); await closed(c, CLOSE.DENIED);
  await until(() => a.desk.asks.length === 0); c.conn.open(); await closed(c, CLOSE.DENIED); assert.equal(a.desk.asks.length, 0, 'subito dopo un no non si insiste');
  await sleep(320); c.conn.open(); a.send({ t: 'answer', id: await asking(a, 'Carla'), yes: false }); await until(() => c.conn.code === CLOSE.DENIED && c.conn.status === 'chiuso');
  await sleep(320); c.conn.open(); await closed(c, CLOSE.NO_ANSWER); assert.equal(a.desk.asks.length, 0, 'la terza non arriva a chi ospita');
});

test('richiesta: scade, si ritira, passa al nuovo host, e aspetta la fine della gara', async (t) => {
  const { room, person } = await start(t, { ask: 500, after: 100 });
  const a = await person('Anna').join(), b = await person('Bruno').join(); a.send({ t: 'access', v: 'richiesta' }); await until(() => room.access === 'richiesta');
  const c = person('Carla'); c.conn.open(); await until(() => a.desk?.asks.length === 1); await closed(c, CLOSE.NO_ANSWER); await until(() => !a.desk.asks.length);
  c.conn.open(); await until(() => a.desk.asks.length === 1); c.conn.close(); await until(() => !a.desk.asks.length, 2000, 'ritirata');
  a.send({ t: 'start', force: true }); await until(() => room.stage !== STAGE.LOBBY);
  const d = person('Dario'); d.conn.open(); await until(() => d.waiting?.busy === true, 2000, 'si sta correndo'); await sleep(700); assert.equal(room.asks.size, 1, 'in gara non scade');
  a.stop(); await until(() => room.hostId === b.conn.me && b.desk?.asks.length === 1, 3000, 'la vede chi prende il posto'); room.toLobby(); await until(() => d.waiting.busy === false, 2000);
  b.send({ t: 'answer', id: b.desk.asks[0].id, yes: true }); await until(() => d.conn.status === 'dentro', 2000);
});

test('cambiando accesso le richieste in attesa entrano o si chiudono; il link d\'invito apre a tutti tranne agli espulsi', async (t) => {
  const { room, person } = await start(t);
  const a = await person('Anna').join(); a.send({ t: 'access', v: 'richiesta' }); await until(() => room.access === 'richiesta');
  const b = person('Bruno'); b.conn.open(); await until(() => a.desk?.asks.length === 1); a.send({ t: 'access', v: 'aperta' }); await until(() => b.conn.status === 'dentro', 2000, 'aperta: entra');
  a.send({ t: 'access', v: 'richiesta' }); await until(() => room.access === 'richiesta'); const c = person('Carla'); c.conn.open(); await until(() => a.desk.asks.length === 1); a.send({ t: 'access', v: 'invito' }); await closed(c, CLOSE.INVITE_ONLY);
  assert.equal(room.card(), null, 'solo su invito: non si vede in rete'); assert.equal(room.card(true).name, 'Anna');
  const d = await person('Dario', { pass: a.desk.link }).join(); assert.ok(d.me);
  b.send({ t: 'access', v: 'aperta' }); await sleep(80); assert.equal(room.access, 'invito', 'decide solo chi ospita');
  a.send({ t: 'kick', id: d.conn.me }); await closed(d, CLOSE.KICKED); d.conn.open(); await closed(d, CLOSE.INVITE_ONLY);
});

test('chi è espulso resta fuori anche da una lobby aperta: rientra solo se chi ospita dice sì', async (t) => {
  const { room, person } = await start(t);
  const a = await person('Anna', { owner: true }).join(), b = await person('Bruno').join();
  a.send({ t: 'kick', id: b.conn.me }); await closed(b, CLOSE.KICKED); assert.match(b.conn.error, /Anna ti ha espulso/);
  b.conn.open(); await until(() => a.desk?.asks.length === 1, 2000, 'deve chiedere'); assert.equal(room.members.size, 1);
  a.send({ t: 'answer', id: a.desk.asks[0].id, yes: true }); await until(() => b.conn.status === 'dentro'); b.stop(); await until(() => room.members.size === 1);
  const again = await person('Bruno').join(); assert.ok(again.me, 'perdonato: ora entra come tutti');
  // Chi siede al computer che ospita non si può espellere, e si riprende il ruolo di host quando vuole.
  a.send({ t: 'host', id: again.conn.me }); await until(() => room.hostId === again.conn.me, 2000, 'nominato'); await until(() => again.notices.some((n) => /ti ha nominato host/.test(n.text)));
  again.send({ t: 'kick', id: a.conn.me }); await sleep(100); assert.equal(a.conn.status, 'dentro');
  again.send({ t: 'claim' }); await sleep(60); assert.equal(room.hostId, again.conn.me); a.send({ t: 'claim' }); await until(() => room.hostId === a.conn.me, 2000, 'ripreso');
});

test('chiudere la lobby, spegnere e ripartire: ognuno legge il motivo; svuotata, torna aperta', async (t) => {
  const { app, room, person } = await start(t);
  const a = await person('Anna').join(), b = await person('Bruno').join(); a.send({ t: 'access', v: 'invito' }); await until(() => room.access === 'invito');
  b.send({ t: 'close' }); await sleep(60); assert.equal(room.members.size, 2);
  a.send({ t: 'close' }); await closed(b, CLOSE.CLOSED); assert.match(b.conn.error, /Anna ha chiuso la lobby/); await until(() => !room.members.size); assert.equal(room.access, 'aperta');
  const c = await person('Carla').join(), end = app.close(); await closed(c, CLOSE.SHUTDOWN); assert.match(c.conn.error, /Carla ha chiuso il gioco/); await end;
});

test('una lobby sempre aperta si vede anche vuota, col suo nome', async (t) => {
  const { room, person } = await start(t, {}, { lobby: 'Sala Ufficio' });
  assert.deepEqual([room.card().label, room.card().players, room.card().access], ['Sala Ufficio', 0, 'aperta']);
  const a = await person('Anna').join(); a.send({ t: 'access', v: 'invito' }); await until(() => room.card() === null); a.stop(); await until(() => room.card()?.access === 'aperta', 2000);
});

test('chiusa a gara in corso: chi aspettava trova una lobby nuova, non la gara di prima', async (t) => {
  const { room, person } = await start(t);
  const a = await person('Anna').join(), b = await person('Bruno').join(); a.send({ t: 'access', v: 'richiesta' }); a.send({ t: 'settings', s: { mode: 'coppa' } }); await until(() => room.access === 'richiesta');
  a.send({ t: 'start', force: true }); await until(() => room.match, 4000, 'gara'); const c = person('Carla'); c.conn.open(); await until(() => c.waiting, 2000);
  a.send({ t: 'close' }); await closed(b, CLOSE.CLOSED); await until(() => c.conn.status === 'dentro', 2000, 'entra');
  assert.deepEqual([room.stage, room.match, room.cup, room.results, room.access], [STAGE.LOBBY, null, null, null, 'aperta']); assert.equal(room.hostId, c.conn.me);
});

test('chi rientra con un invito, dopo due rifiuti può di nuovo chiedere', async (t) => {
  const { room, person } = await start(t, { ask: 300 });
  const a = await person('Anna').join(); a.send({ t: 'access', v: 'richiesta' }); await until(() => room.access === 'richiesta');
  const b = person('Bruno'); for (let i = 0; i < 2; i++) { b.conn.open(); a.send({ t: 'answer', id: await asking(a, 'Bruno'), yes: false }); await until(() => b.conn.status === 'chiuso' && b.conn.code === CLOSE.DENIED); await sleep(320); }
  a.send({ t: 'access', v: 'aperta' }); await until(() => room.access === 'aperta'); b.conn.open(); await until(() => b.conn.status === 'dentro'); b.stop(); await until(() => room.members.size === 1);
  a.send({ t: 'access', v: 'richiesta' }); await until(() => room.access === 'richiesta'); const again = person('Bruno'); again.conn.open(); assert.ok(await asking(a, 'Bruno'), 'chi ospita la vede');
});

test('chi c\'era può cambiare pagina e rientrare, anche se la lobby non è aperta e il posto è scaduto; chi esce no', async (t) => {
  const { room, person } = await start(t); const a = person('Anna'); a.conn.open(); await until(() => a.conn.status === 'dentro');
  const b = person('Bruno'); b.conn.open(); await until(() => b.conn.status === 'dentro'); const { back } = b.conn; assert.match(back, /^[0-9a-f]{16}$/); a.send({ t: 'access', v: 'invito' }); await until(() => room.access === 'invito');
  const m = [...room.members.values()].find((x) => x.name === 'Bruno'); room.leave(m, CLOSE.CLOSED); await until(() => b.conn.status === 'chiuso'); assert.equal(room.members.size, 1); b.conn.pass = back; b.conn.open(); await until(() => b.conn.status === 'dentro', 4000, 'rientro col permesso');
  assert.equal(b.conn.back, back, 'lo stesso permesso, non uno in più'); assert.equal(room.backs.size, 2); const next = back; b.conn.close(); await until(() => room.members.size === 1); b.conn.pass = next; b.conn.open(); await closed(b, CLOSE.INVITE_ONLY);
});

test('l\'host che cambia pagina ritrova il ruolo, anche col posto scaduto; chi esce, chi torna tardi o chi trova un altro nominato no', async (t) => {
  const { room, person } = await start(t, { lent: 700 }), a = person('Anna'), b = person('Bruno'), c = person('Carla'), inside = (p) => until(() => p.conn.status === 'dentro', 4000, 'dentro'), host = (p) => until(() => room.hostId === p.conn.me, 1500, `host ${p.name ?? ''}`);
  for (const p of [a, b, c]) { p.conn.open(); await inside(p); } await host(a); const seat = () => [...room.members.values()].find((m) => m.name === 'Anna');
  const away = async () => { const m = seat(), k = m.conn; room.drop(m, k); k.close(CLOSE.CLOSED); await until(() => a.conn.status === 'chiuso'); await host(b); }, home = async () => { a.conn.pass = a.conn.back; a.conn.open(); await inside(a); };
  await away(); await home(); await host(a); assert.equal(room.lent, null);
  await away(); room.forget(seat()); await home(); await host(a);                                     // il suo posto era scaduto
  await away(); room.stage = STAGE.RACE; await home(); await sleep(60); assert.equal(room.hostId, b.conn.me, 'non a metà di una gara'); room.setStage(STAGE.RESULTS, 60000); await host(a); room.setStage(STAGE.LOBBY);
  await away(); b.send({ t: 'host', id: c.conn.me }); await host(c); await home(); await sleep(60); assert.equal(room.hostId, c.conn.me, 'ne era stato nominato un altro');
  c.send({ t: 'host', id: a.conn.me }); await host(a); await away(); await sleep(750); await home(); await sleep(60); assert.equal(room.hostId, b.conn.me, 'troppo tardi');
  const m = seat(), k = m.conn; room.drop(m, k); k.close(CLOSE.CLOSED); await until(() => a.conn.status === 'chiuso'); await home(); await sleep(60); assert.equal(room.hostId, b.conn.me, 'e ricaricando la pagina non lo riapre');
  b.send({ t: 'host', id: a.conn.me }); await host(a); a.send({ t: 'leave' }); await host(b); await until(() => a.conn.status !== 'dentro'); await home(); await sleep(60); assert.equal(room.hostId, b.conn.me, 'era uscito');
});
