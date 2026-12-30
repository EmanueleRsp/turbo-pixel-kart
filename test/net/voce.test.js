// Chat vocale: chi sente chi, inoltro rtc, quota, mic alla caduta. Contratto: sezione 30.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { STAGE, CLOSE, LIMITS, DEFAULT_SETTINGS, mergeSettings } from '../../shared/net/protocol.js';
import { drives, reach, VOICE_DIST } from '../../shared/net/voice.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
async function start(t, opts = {}) {
  const app = createGameServer({ root, sim: { createRace }, ...opts });
  const port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  return { app, port, room: app.room };
}

// --- voice.js: drives e reach ----------------------------------------------------------------------------------

test('drives: vero solo con stage RACE, seat >= 0, non out, non done', () => {
  const room = { stage: STAGE.RACE, settings: { voice: 'prossimita' } };
  assert.ok(drives(room, { seat: 0, out: false, done: false }));
  assert.ok(!drives(room, { seat: -1, out: false, done: false }), 'spettatore');
  assert.ok(!drives(room, { seat: 0, out: true, done: false }), 'eliminato');
  assert.ok(!drives(room, { seat: 0, out: false, done: true }), 'arrivato');
  assert.ok(!drives({ ...room, stage: STAGE.LOBBY }, { seat: 0, out: false, done: false }), 'in lobby');
});

test('reach: simmetria tra due kart vicini', () => {
  const room = { stage: STAGE.RACE, settings: { voice: 'prossimita' } };
  const a = { seat: 0, out: false, done: false }, b = { seat: 1, out: false, done: false };
  const posA = { x: 100, y: 100, ang: 0 }, posB = { x: 250, y: 100 };
  const ab = reach(room, a, b, { ears: [posA], mouth: posB });
  const ba = reach(room, b, a, { ears: [{ ...posB, ang: Math.PI }], mouth: { x: posA.x, y: posA.y } });
  assert.ok(ab.vol > 0.3, `vicini devono sentirsi bene: ${ab.vol}`);
  assert.ok(Math.abs(ab.vol - ba.vol) < 0.15, `simmetria nel volume: ${ab.vol} vs ${ba.vol}`);
});

test('reach: chi sta attaccato si capisce, a metà si sente piano, da lontano silenzio', () => {
  const room = { stage: STAGE.RACE, settings: { voice: 'prossimita' } };
  const me = { seat: 0, out: false, done: false }, other = { seat: 1, out: false, done: false };
  const ear = { x: 0, y: 0, ang: 0 };
  const close = reach(room, me, other, { ears: [ear], mouth: { x: 100, y: 0 } });
  const mid = reach(room, me, other, { ears: [ear], mouth: { x: VOICE_DIST / 2, y: 0 } });
  const far = reach(room, me, other, { ears: [ear], mouth: { x: VOICE_DIST - 100, y: 0 } });
  const gone = reach(room, me, other, { ears: [ear], mouth: { x: VOICE_DIST, y: 0 } });
  assert.ok(close.vol > 0.9, `vicini: volume pieno ${close.vol}`); assert.ok(mid.vol > 0.3, `a metà raggio si deve ancora capire sopra ai motori: ${mid.vol}`);
  assert.ok(mid.vol > 0.01 && mid.vol < close.vol, `meta: volume basso ${mid.vol}`);
  assert.ok(far.vol < mid.vol, `lontani: volume ancora piu basso ${far.vol}`);
  assert.equal(gone.vol, 0, 'oltre il raggio: silenzio');
});

test('reach: tutti, fuori dalla gara, voice=no', () => {
  const me = { seat: 0, out: false, done: false }, other = { seat: 1, out: false, done: false };
  // Regola 'tutti': volume pieno
  const all = reach({ stage: STAGE.RACE, settings: { voice: 'tutti' } }, me, other);
  assert.deepEqual(all, { vol: 1, pan: 0 });
  // Fuori dalla gara (lobby): volume pieno
  const lobby = reach({ stage: STAGE.LOBBY, settings: { voice: 'prossimita' } }, me, other);
  assert.deepEqual(lobby, { vol: 1, pan: 0 });
  // Risultati: volume pieno
  const results = reach({ stage: STAGE.RESULTS, settings: { voice: 'prossimita' } }, me, other);
  assert.deepEqual(results, { vol: 1, pan: 0 });
  // voice='no': silenzio
  const no = reach({ stage: STAGE.RACE, settings: { voice: 'no' } }, me, other);
  assert.deepEqual(no, { vol: 0, pan: 0 });
});

test('reach: chi non corre parla a volume pieno a chi non corre, silenzio a chi corre', () => {
  const room = { stage: STAGE.RACE, settings: { voice: 'prossimita' } };
  const racer = { seat: 0, out: false, done: false };
  const done = { seat: 1, out: false, done: true };
  const spect = { seat: -1, out: false, done: false };
  // Arrivato → chi corre: silenzio
  assert.equal(reach(room, racer, done).vol, 0);
  // Arrivato → spettatore: volume pieno
  assert.deepEqual(reach(room, spect, done), { vol: 1, pan: 0 });
  // Spettatore → spettatore: volume pieno
  assert.deepEqual(reach(room, spect, { seat: -1, out: false, done: false }), { vol: 1, pan: 0 });
  // Arrivato → arrivato: volume pieno
  assert.deepEqual(reach(room, done, { seat: 2, out: false, done: true }), { vol: 1, pan: 0 });
});

test('reach: la curva arriva a zero ed e continua', () => {
  const room = { stage: STAGE.RACE, settings: { voice: 'prossimita' } };
  const me = { seat: 0, out: false, done: false }, other = { seat: 1, out: false, done: false };
  const ear = { x: 0, y: 0, ang: 0 };
  let prev = 1;
  for (let d = 10; d <= VOICE_DIST + 100; d += 10) {
    const { vol } = reach(room, me, other, { ears: [ear], mouth: { x: d, y: 0 } });
    assert.ok(vol <= prev + 0.001, `la curva non deve salire: a d=${d} vol=${vol} > prev=${prev}`);
    prev = vol;
  }
  assert.equal(prev, 0, 'arriva a zero');
});

test('reach: un compagno di squadra si sente sempre, senza ritardo; un avversario no', () => {
  const run = (seat) => ({ seat, out: false, done: false }), at = (x, team, voice = 'prossimita') => reach({ stage: STAGE.RACE, settings: { voice } }, run(0), run(1), { ears: [{ x: 0, y: 0, ang: 0, team: 0 }], mouth: { x, y: 0, team } });
  assert.ok(at(VOICE_DIST * 3, 0).vol >= 0.5); assert.equal(at(VOICE_DIST * 3, 0).late, undefined); assert.equal(at(VOICE_DIST * 3, 1).vol, 0); assert.equal(at(100, 0).vol, at(100, 1).vol, 'da vicino è uguale'); assert.ok(at(100, 1).late > 0);
  assert.equal(at(VOICE_DIST * 3, 0, 'no').vol, 0); const none = reach({ stage: STAGE.RACE, settings: { voice: 'prossimita' } }, run(0), run(1), { ears: [{ x: 0, y: 0, ang: 0, team: null }], mouth: { x: VOICE_DIST * 3, y: 0, team: null } }); assert.equal(none.vol, 0, 'senza squadre nessuno è compagno');
  assert.equal(reach({ stage: STAGE.RACE, settings: { voice: 'prossimita' } }, run(0), { ...run(1), out: true }, { ears: [{ x: 0, y: 0, ang: 0, team: 0 }], mouth: { x: 0, y: 0, team: 0 } }).vol, 0, 'un compagno eliminato non può dare indicazioni');
});
test('reach: chi è rimpicciolito ha la voce acuta, con ogni regola e solo mentre corre', () => {
  const at = (shrinkT, voice = 'prossimita', stage = STAGE.RACE) => reach({ stage, settings: { voice } }, { seat: 0 }, { seat: 1 }, { ears: [{ x: 0, y: 0, ang: 0 }], mouth: { x: 100, y: 0, shrinkT } }).high;
  assert.equal(at(90), true); assert.equal(at(90, 'tutti'), true); assert.equal(at(0), undefined); assert.equal(at(90, 'tutti', STAGE.RESULTS), undefined);
});

// --- protocollo: settings.voice, mic, rtc, visit ---------------------------------------------------------------

test('settings.voice: si imposta e si valida', () => {
  const s = mergeSettings(DEFAULT_SETTINGS, { voice: 'tutti' });
  assert.equal(s.voice, 'tutti');
  assert.equal(mergeSettings(DEFAULT_SETTINGS, { voice: 'invalido' }).voice, 'prossimita');
  assert.equal(mergeSettings(DEFAULT_SETTINGS, { voice: 'no' }).voice, 'no');
});

test('mic: il server lo riporta, e lo azzera alla caduta', async (t) => {
  const { port, room } = await start(t);
  const a = await createTestClient(port, { name: 'Anna' }).join();
  const b = await createTestClient(port, { name: 'Bruno' }).join();
  a.send({ t: 'mic', v: true });
  await until(() => b.room?.members.find((p) => p.name === 'Anna')?.mic === true, 2000, 'mic acceso');
  // La caduta azzera mic: verifico sul server
  const member = [...room.members.values()].find((p) => p.name === 'Anna');
  assert.equal(member.mic, true, 'mic acceso sul server');
  a.stop();
  await until(() => !member.mic, 3000, 'mic azzerato sul server');
});

test('rtc: l\'inoltro tra due client e la convalida', async (t) => {
  const { port, room } = await start(t);
  const a = await createTestClient(port, { name: 'Anna' }).join();
  const b = await createTestClient(port, { name: 'Bruno' }).join();
  const idA = a.conn.me, idB = b.conn.me;
  // Inoltro valido
  a.send({ t: 'rtc', to: idB, n: 42, k: 'offer', sdp: 'v=0\r\n' });
  const msg = await until(() => b.notices.find((m) => m.t === 'rtc'), 2000, 'rtc arriva');
  assert.equal(msg.from, idA);
  assert.equal(msg.n, 42);
  assert.equal(msg.k, 'offer');
  assert.equal(msg.sdp, 'v=0\r\n');
  assert.equal(typeof msg.visit, 'number');
  assert.ok(msg.visit >= 1);
  // Messaggio rtc con k sbagliato: errore
  b.notices.length = 0;
  const before = room.members.get(idA)?.conn?.strikes ?? 0;
  a.send({ t: 'rtc', to: idB, n: 1, k: 'pranswer', sdp: 'x' });
  await sleep(50);
  // Con k sbagliato il server deve contare un errore
  const after = room.members.get(idA)?.conn?.strikes ?? 0;
  assert.ok(after > before, 'k sbagliato conta come errore');
});

test('rtc: una risposta passa solo dopo la sua offerta, e una volta sola', async (t) => {
  const { port } = await start(t), a = await createTestClient(port, { name: 'Anna' }).join(), b = await createTestClient(port, { name: 'Bruno' }).join(), got = () => a.notices.filter((m) => m.t === 'rtc').map((m) => m.n);
  const reply = (n) => b.send({ t: 'rtc', to: a.conn.me, n, k: 'answer', sdp: 'x' }); reply(7); await sleep(80); assert.deepEqual(got(), []);
  a.send({ t: 'rtc', to: b.conn.me, n: 7, k: 'offer', sdp: 'x' }); await until(() => b.notices.some((m) => m.t === 'rtc')); reply(8); reply(7); reply(7); await sleep(120); assert.deepEqual(got(), [7]);
});

test('rtc: SDP grande (10 kB) passa tra due client', async (t) => {
  const { port } = await start(t);
  const a = await createTestClient(port, { name: 'Anna' }).join();
  const b = await createTestClient(port, { name: 'Bruno' }).join();
  const bigSdp = 'v=0\r\n' + 'a=candidate:'.padEnd(10000, 'x');
  a.send({ t: 'rtc', to: b.conn.me, n: 1, k: 'offer', sdp: bigSdp });
  const msg = await until(() => b.notices.find((m) => m.t === 'rtc'), 3000, 'rtc grande arriva');
  assert.equal(msg.sdp, bigSdp);
});

test('rtc: rifiutato quando voice e\' no', async (t) => {
  const { port, room } = await start(t);
  const a = await createTestClient(port, { name: 'Anna' }).join();
  const b = await createTestClient(port, { name: 'Bruno' }).join();
  a.send({ t: 'settings', s: { voice: 'no' } });
  await until(() => b.room?.settings.voice === 'no', 2000);
  b.notices.length = 0;
  a.send({ t: 'rtc', to: b.conn.me, n: 1, k: 'offer', sdp: 'v=0' });
  await sleep(100);
  assert.ok(!b.notices.some((m) => m.t === 'rtc'), 'nessun rtc quando voice e\' no');
});

test('quota rtc: l\'eccesso si butta in silenzio', async (t) => {
  const { port, room } = await start(t);
  const a = await createTestClient(port, { name: 'Anna' }).join();
  const b = await createTestClient(port, { name: 'Bruno' }).join();
  const srvConn = [...room.members.values()].find((p) => p.name === 'Anna').conn;
  // Riduco la quota a 2 e aspetto che sia effettiva
  srvConn.signals = 2;
  await sleep(50);
  // Invio 5 messaggi: solo i primi 2 devono passare
  for (let i = 1; i <= 5; i++) a.send({ t: 'rtc', to: b.conn.me, n: i, k: 'offer', sdp: `s${i}` });
  await sleep(400);
  const got = b.notices.filter((p) => p.t === 'rtc');
  assert.ok(got.length <= 2, `al massimo 2 passano, ne sono arrivati ${got.length}`);
  // Non deve essere un errore: niente strike per l'eccesso
  assert.equal(srvConn.strikes, 0, 'nessuno strike per l\'eccesso di rtc');
});

test('visit: cresce al rientro', async (t) => {
  const { port, room } = await start(t);
  const a = await createTestClient(port, { name: 'Anna', code: 'annaannaannaanna' }).join();
  const member = [...room.members.values()].find((p) => p.name === 'Anna');
  const v1 = member.visit;
  assert.ok(v1 >= 1, 'visit iniziale');
  // La connessione cade (senza mandare leave: la pagina si e' chiusa di colpo)
  for (const c of [...room.members.values()]) if (c.name === 'Anna' && c.conn) c.conn.ws.terminate();
  a.stop();
  await until(() => !member.conn, 3000, 'Anna scollegata');
  // Rientra col codice dell'account: il server la riconosce
  const a2 = await createTestClient(port, { name: 'Anna', code: 'annaannaannaanna' }).join();
  assert.ok(member.visit > v1, `visit deve crescere: ${member.visit} > ${v1}`);
});

test('done: arriva ai client quando uno taglia il traguardo', async (t) => {
  const { port, room } = await start(t, { times: { after: 60000, arrivals: 60000 } });
  const a = await createTestClient(port, { name: 'Anna' }).join();
  a.send({ t: 'settings', s: { fill: 2, cc: 200 } });
  a.send({ t: 'start' });
  await until(() => room.match, 6000, 'gara iniziata');
  // Forzo la fine del kart di Anna simulando il traguardo
  const member = [...room.members.values()].find((p) => p.name === 'Anna');
  assert.ok(member.seat >= 0, 'Anna corre');
  assert.equal(member.done, false, 'done iniziale');
  const kart = room.match.race.karts[member.seat];
  kart.finished = true;
  kart.finishTick = room.match.race.tick;
  // Il tick successivo deve propagare done
  await until(() => member.done === true, 3000, 'done sul server');
  // E il client lo vede
  await until(() => {
    const anna = a.room?.members.find((p) => p.name === 'Anna');
    return anna?.done === true;
  }, 2000, 'done sul client');
});

test('rtc attraverso il ponte: SDP da 10 kB arriva', { skip: process.platform !== 'linux' && 'la rete interna serve Linux' }, async (t) => {
  // Due giochi in rete: Anna su B, Bruno passa dal suo server A attraverso il ponte
  const lanOpt = { udp: 43500 + (process.pid % 300), targets: () => ['127.255.255.255'], times: { every: 150, gone: 700, reply: 30 } };
  const appA = createGameServer({ root, sim: { createRace }, lan: lanOpt });
  const appB = createGameServer({ root, sim: { createRace }, lan: lanOpt });
  const portA = await appA.listen(0, '127.0.0.1');
  const portB = await appB.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return Promise.all([appA.close(), appB.close()]); });
  const anna = await createTestClient(portB, { name: 'Anna' }).join();
  // Bruno si collega via ponte dal suo server
  const via = `/ponte?a=127.0.0.1:${portB}`;
  const bruno = await createTestClient(portA, { name: 'Bruno', path: via, owner: true }).join();
  await until(() => appB.room.members.size === 2, 3000, 'due in stanza');
  const bigSdp = 'v=0\r\n' + 'x'.repeat(10000);
  bruno.send({ t: 'rtc', to: anna.conn.me, n: 7, k: 'offer', sdp: bigSdp });
  const msg = await until(() => anna.notices.find((p) => p.t === 'rtc'), 4000, 'rtc via ponte');
  assert.equal(msg.sdp, bigSdp);
  assert.equal(msg.k, 'offer');
});

test('messaggio normale troppo grande: ancora rifiutato', async (t) => {
  const { port, room } = await start(t);
  const a = await createTestClient(port, { name: 'Anna' }).join();
  const conn = [...room.members.values()].find((m) => m.name === 'Anna').conn;
  const before = conn.strikes;
  // Un messaggio non-rtc oltre LIMITS.json: errore
  a.send({ t: 'profile', name: 'x'.repeat(2000) });
  await sleep(100);
  assert.ok(conn.strikes > before, 'messaggio normale troppo grande conta come errore');
});
