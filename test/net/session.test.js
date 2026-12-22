import './browser-paths.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { STAGE } from '../../shared/net/protocol.js';
import { measureRace, report } from './measure.js';
import { createTestClient, stopAll } from './client.js';
import net from 'node:net';
import { createLagProxy } from '../../tools/net-lag-proxy.mjs';
import { SnapshotEncoder } from '../../shared/net/codec.js';
import { encodeFrame } from '../../shared/net/protocol.js';
import { config, players, sleep, until } from './helpers.js';

const { createClock } = await import('../../client/net/clock.js');
const { createRemote } = await import('../../client/net/remote.js');
const { createNetSession } = await import('../../client/net/net-session.js');
const { qrMatrix } = await import('../../client/net/qr.js');

test('orologio: insegue il server senza scatti, davanti quando si guida e indietro quando si guarda', () => {
  const c = createClock();
  let tick = 1000, shown = null, worst = 0;
  c.addRtt(40);
  for (let ms = 0; ms < 8000; ms += 1000 / 144) {
    while (tick < 1000 + ms * 0.06) { tick += 2; c.arrival(tick, ms + (tick % 7), 2); }
    const was = shown;
    shown = c.advance(ms, ms < 4000);
    if (was !== null && ms > 50) worst = Math.max(worst, Math.abs(shown - was - 60 / 144));
    if (ms > 3000 && ms < 4000) assert.ok(shown - tick > 2 && shown - tick < 7, `anticipo ${shown - tick}`);
    if (ms > 6000) assert.ok(tick - shown > 1 && tick - shown < 6, `ritardo ${tick - shown}`);
  }
  assert.ok(worst < 0.2, `il tempo mostrato è saltato di ${worst} tick`);
  c.hold(20000); c.arrival(2200, 20000);
  assert.ok(Math.abs(c.advance(20001, false) - 2200) < 6, 'dopo un vuoto lungo si salta al presente');
});

test('altri kart: interpolazione, prolungamento limitato, ricomparsa senza scivolate', () => {
  const r = createRemote(), kart = (x, o = {}) => ({ x, y: 0, z: 0, ang: 0, vx: 300, vy: 0, vz: 0, onGround: true, spinT: 0, respawnT: 0, ...o });
  const out = { x: 0, y: 0, z: 0, ang: 0 };
  r.push({ tick: 10, karts: [kart(100)], entities: [] }, null);
  r.push({ tick: 12, karts: [kart(110)], entities: [{ eid: 1, type: 'disco', x: 0, y: 0, z: 0, vx: 600, vy: 0, vz: 0, ang: 0 }] }, null);
  r.kart(0, 11, out); assert.equal(out.x, 105);
  r.kart(0, 14, out); assert.ok(Math.abs(out.x - 120) < 1e-6);
  assert.equal(r.entities(11).length, 0);
  assert.ok(Math.abs(r.entities(15)[0].x - 30) < 1e-6);
  r.kart(0, 500, out); assert.ok(out.x < 110 + 300 * 0.3, 'oltre il limite ci si ferma');
  // Il vero stato smentisce il prolungamento: nessun salto a video, poi l'errore svanisce.
  r.push({ tick: 14, karts: [kart(114)], entities: [] }, 14);
  r.kart(0, 14, out); assert.ok(Math.abs(out.x - 120) < 1e-6);
  for (let i = 0; i < 60; i++) r.decay(1 / 60);
  r.kart(0, 14, out); assert.ok(Math.abs(out.x - 114) < 0.1);
  r.push({ tick: 16, karts: [kart(2000)], entities: [] }, 15);
  r.kart(0, 15.2, out); assert.equal(out.x, 2000);
});

test('codice QR: forma valida, e identico a quello controllato con un lettore vero', () => {
  const m = qrMatrix('http://192.168.1.7:4242');
  assert.equal(m.length, 25);
  const row = (r, a, b) => m[r].slice(a, b).join('');
  for (const [r, c] of [[0, 0], [0, 18], [18, 0]]) { assert.equal(row(r, c, c + 7), '1111111'); assert.equal(row(r + 3, c, c + 7), '1011101'); }
  assert.equal(row(6, 8, 17), '101010101'); assert.equal(m[17][8], 1);
  // Correzione d'errore: impronta della matrice letta correttamente da jsQR durante lo sviluppo.
  let h = 0; for (const v of m.flat()) h = (Math.imul(h, 31) + v) >>> 0;
  assert.equal(h, 617733761);
  assert.equal(qrMatrix('x'.repeat(200)), null);
});

test('flusso interrotto: una sola richiesta di ripartenza, e col fotogramma chiave si riprende', () => {
  const on = {}, sent = [], conn = { status: 'dentro', on: (type, fn) => { on[type] = fn; return () => {}; }, send: (o) => sent.push(o), sendBytes() {} };
  const cfg = config({ players: players(4) }), race = createRace(cfg), enc = new SnapshotEncoder(), s = createNetSession(conn, { race: 1, config: cfg, you: -1 });
  const next = () => { race.step(); race.step(); return enc.encode(race, race.events); };
  // Pronti solo dopo il primo disegno, che cade tra la seconda e la terza chiamata.
  s.update(); s.update();
  assert.equal(sent.length, 0);
  s.update();
  assert.deepEqual(sent.map((m) => m.t), ['loaded']);
  next(); on.frame(encodeFrame(0, null, enc.keyframe(race)), 0);
  on.frame(encodeFrame(0, null, next()), 33);
  on.frame(new Uint8Array([4, 0, 0, 9]), 60);
  for (let i = 0; i < 6; i++) on.frame(encodeFrame(0, null, next()), 66 + i * 33);
  assert.equal(sent.filter((m) => m.again).length, 1);
  next(); on.frame(encodeFrame(0, null, enc.keyframe(race)), 300);
  on.frame(encodeFrame(0, null, next()), 333);
  assert.equal(s.remote.latest.tick, race.tick);
  s.destroy();
});

test('rete finta: ritarda, ma non scambia mai l\'ordine dei dati', async (t) => {
  let got = '';
  const server = net.createServer((c) => c.on('data', (d) => { got += d; }));
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const proxy = createLagProxy({ target: server.address().port, delay: 12, jitter: 10, loss: 3, rto: 40 }), c = net.connect(await proxy.listen());
  t.after(async () => { c.destroy(); await proxy.close(); server.close(); });
  c.setNoDelay(true);
  let want = '';
  for (let i = 0; i < 300; i++) { want += `${i},`; c.write(`${i},`); await sleep(2); }
  await until(() => got.length >= want.length, 4000, 'tutto arrivato');
  assert.equal(got, want);
});

const NETS = [
  ['LAN', null, { own: 6, others: 6, jump: 3 }],
  ['Wi-Fi (8 ± 8 ms, 0,3% perso)', { delay: 4, jitter: 4, loss: 0.3, rto: 60 }, { own: 9, others: 9, jump: 4 }],
  ['rete cattiva (80 ± 30 ms, 2% perso)', { delay: 40, jitter: 15, loss: 2, rto: 120 }, { own: 40, others: 90, jump: 14 }],
];
for (const [name, net, lim] of NETS) {
  test(`gara in rete, ${name}: errore di previsione e fluidità`, async () => {
    const m = await measureRace({ net, seconds: 5, fill: 8 });
    report(name, m);
    assert.ok(m.predict.n > 80, 'riconciliazioni');
    assert.ok(m.own.p95 < lim.own, `proprio kart p95 ${m.own.p95}`);
    assert.ok(m.others.p95 < lim.others, `altri p95 ${m.others.p95}`);
    assert.ok(m.ownJump.p99 < lim.jump, `scatti p99 ${m.ownJump.p99}`);
    assert.ok(m.stale < m.frames * 0.1, `fermo ${m.stale} fotogrammi su ${m.frames}`);
    // Ogni evento una volta sola: quelli previsti qui non si ripetono quando li conferma il server.
    const me = m.clients[0].session.localIdxs[0], hops = m.events.filter((e) => e.k === me && ['hop', 'driftStart', 'miniTurbo'].includes(e.type));
    hops.forEach((e, i) => { for (const o of hops.slice(i + 1)) assert.ok(o.type !== e.type || Math.abs(o.tick - e.tick) > 3, `${e.type} ripetuto ai tick ${e.tick} e ${o.tick}`); });
  });
}

test('scheda nascosta: guida un bot, al ritorno si riallinea e riprende il volante', async (t) => {
  const app = createGameServer({ root: fileURLToPath(new URL('../../', import.meta.url)), sim: { createRace } });
  const port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  const c = await createTestClient(port, { name: 'Distratta' }).join();
  c.send({ t: 'start' });
  await until(() => app.room.stage === STAGE.RACE && c.session?.race.phase === 'racing', 12000, 'verde');
  await sleep(500);
  const { race } = app.room.match, kart = race.karts[c.session.localIdxs[0]];
  c.paused = true;
  await until(() => kart.bot, 5000, 'bot dopo tre secondi di silenzio');
  c.events.length = 0;
  c.paused = false;
  await until(() => !kart.bot && c.session.driving, 3000, 'di nuovo alla guida');
  await sleep(400);
  const lead = c.session.race.tick - race.tick;
  assert.ok(lead >= 0 && lead < 8, `anticipo dopo il ritorno: ${lead}`);
  assert.ok(Math.hypot(c.session.race.karts[kart.idx].x - kart.x, c.session.race.karts[kart.idx].y - kart.y) < 60);
  assert.ok(c.events.every((e) => e.tick > race.tick - 120), 'i suoni arretrati non si ascoltano');
});
