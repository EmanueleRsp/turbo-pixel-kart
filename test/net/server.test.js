import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { findAddresses, firewallHint } from '../../server/addresses.js';
import { STAGE, CLOSE, cleanName, mergeSettings, DEFAULT_SETTINGS, encodeInputs, decodeInputs } from '../../shared/net/protocol.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
async function start(t, opts = {}) {
  const app = createGameServer({ root, sim: { createRace }, ...opts });
  const port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  return { app, port, room: app.room };
}
const join2 = (port, ...names) => names.reduce(async (acc, name) => [...await acc, await createTestClient(port, { name }).join()], Promise.resolve([]));
const get = (port, path, headers = {}, method = 'GET') => new Promise((ok, ko) => {
  const r = http.request({ port, host: '127.0.0.1', path, method, headers }, (res) => { let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => ok({ code: res.statusCode, headers: res.headers, body: b })); });
  r.on('error', ko); r.end();
});

test('file statici: tipi, ETag, e niente fuori da client/ e shared/', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'tpk-'));
  t.after(() => rm(dir, { recursive: true }));
  await mkdir(join(dir, 'client/sotto'), { recursive: true }); await mkdir(join(dir, 'shared')); await mkdir(join(dir, 'server'));
  for (const f of ['client/index.html', 'client/sotto/a.js', 'shared/b.js', 'server/segreto.js', 'package.json', 'client/.nascosto.js', 'client/nota.key']) await writeFile(join(dir, f), `contenuto di ${f}`);
  await symlink(join(dir, 'server/segreto.js'), join(dir, 'client/furbo.js'));
  const { port } = await start(t, { root: dir });
  const home = await get(port, '/?x=1');
  assert.equal(home.code, 200); assert.match(home.headers['content-type'], /text\/html/); assert.equal(home.headers['cache-control'], 'no-cache');
  assert.equal((await get(port, '/', { 'if-none-match': home.headers.etag })).code, 304);
  await writeFile(join(dir, 'client/index.html'), 'nuovo');
  const again = await get(port, '/', { 'if-none-match': home.headers.etag });
  assert.equal(again.code, 200); assert.equal(again.body, 'nuovo');
  assert.match((await get(port, '/sotto/a.js')).headers['content-type'], /javascript/);
  assert.equal((await get(port, '/shared/b.js')).body, 'contenuto di shared/b.js');
  const head = await get(port, '/shared/b.js', {}, 'HEAD'); assert.equal(head.code, 200); assert.equal(head.body, '');
  for (const p of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/server/segreto.js', '/shared/../server/segreto.js', '/shared/..%2f..%2fserver/segreto.js', '//etc/passwd',
    '/server/segreto.js', '/package.json', '/.nascosto.js', '/nota.key', '/furbo.js', '/%', '/a%00.js', '/sotto', '/..\\package.json', '/c:/x.js']) assert.equal((await get(port, p)).code, 404, p);
  assert.equal((await get(port, '/', {}, 'POST')).code, 405);
});

test('indirizzi: reti virtuali ignorate, Tailscale a parte', () => {
  const a = (address, internal = false) => [{ family: 'IPv4', address, internal }, { family: 'IPv6', address: 'fe80::1', internal }];
  const r = findAddresses({ lo: a('127.0.0.1', true), docker0: a('172.17.0.1'), 'br-1f4': a('172.20.0.1'), veth1: a('172.21.0.1'), eno1: a('172.16.8.20'), wlp9: a('192.168.1.5'),
    tailscale0: a('100.121.1.2'), 'vEthernet (WSL)': a('172.30.0.1'), 'Wi-Fi': a('10.0.0.4'), eth9: a('169.254.3.3') });
  assert.deepEqual(r, { lan: ['172.16.8.20', '192.168.1.5', '10.0.0.4'], tailscale: ['100.121.1.2'] });
  assert.match(firewallHint(4242, 'linux', (p) => (p === '/etc/ufw/ufw.conf' ? 'ENABLED=yes\n' : '')), /ufw allow 4242\/tcp/);
});

test('convalida: nomi, impostazioni, comandi', () => {
  assert.equal(cleanName('  Ema\u0000<b>  nuele\u202e della Valle '), 'Emab nuele d');
  assert.equal(cleanName('Zoë 日本'), 'Zoe'); assert.equal(cleanName('Ñandú 😀 Müller'), 'Nandu Muller'); assert.equal(cleanName('Perché'), 'Perché'); assert.equal(cleanName(12), '');
  const s = mergeSettings(DEFAULT_SETTINGS, { mode: 'coppa', cc: 9999, fill: 1e9, track: '__proto__', items: 'si', skill: 'difficile', extra: 1 });
  assert.deepEqual(s, { ...DEFAULT_SETTINGS, mode: 'coppa', skill: 'difficile' });
  assert.deepEqual(mergeSettings(DEFAULT_SETTINGS, null), DEFAULT_SETTINGS);
  assert.deepEqual(decodeInputs(encodeInputs(700, [[5, -127], [73, 64]])).inputs.map((i) => [i.accel, i.drift, i.item, i.aim, Math.round(i.steer * 127)]), [[true, true, false, 0, -127], [true, false, true, -1, 64]]);
  assert.equal(decodeInputs(new Uint8Array([1, 5, 200])), null); assert.equal(decodeInputs(new Uint8Array([1])), null);
});

test('stanza: ospite, impostazioni, pronti, espulsione, passaggio dell\'ospite', async (t) => {
  const { port, room } = await start(t);
  const [a, b, c] = await join2(port, 'Anna', 'Anna', 'Carlo');
  await until(() => c.room.members.length === 3 && a.room.members.length === 3);
  assert.deepEqual(a.room.members.map((m) => m.name), ['Anna', 'Anna 2', 'Carlo']);
  assert.equal(a.room.host, a.conn.me);
  b.send({ t: 'settings', s: { cc: 200 } }); b.send({ t: 'start', force: true }); b.send({ t: 'kick', id: c.conn.me });
  a.send({ t: 'settings', s: { cc: 150, fill: 3, track: 'neon' } });
  await until(() => c.room.settings.cc === 150);
  assert.equal(room.stage, STAGE.LOBBY); assert.equal(c.room.members.length, 3);
  a.send({ t: 'start' });
  await until(() => a.notices.some((n) => n.t === 'confirm' && n.missing === 2));
  // L'ospite ferma la gara: gli altri sanno chi è stato.
  a.send({ t: 'start', force: true }); await until(() => room.stage !== STAGE.LOBBY);
  a.send({ t: 'stop' }); await until(() => b.notices.some((n) => n.t === 'notice'));
  assert.equal(b.notices.find((n) => n.t === 'notice').text, 'Anna ha chiuso la gara.');
  assert.equal(room.stage, STAGE.LOBBY); assert.ok(!a.notices.some((n) => n.t === 'notice'));
  a.send({ t: 'kick', id: c.conn.me });
  await until(() => c.conn.status === 'chiuso');
  assert.match(c.conn.error, /ospite/); assert.equal(c.token, null);
  a.conn.close();
  await until(() => b.room.host === b.conn.me && b.room.members.length === 1);
  b.stop();
});

test('rientro in lobby col gettone: stesso posto; due schede con lo stesso gettone: resta la seconda', async (t) => {
  const { port, room } = await start(t);
  const [a] = await join2(port, 'Anna');
  const id = a.conn.me;
  const twin = await createTestClient(port, { name: 'Anna', token: a.token }).join();
  assert.equal(twin.conn.me, id);
  await until(() => a.conn.status === 'chiuso');
  assert.equal(room.members.size, 1);
  await sleep(500);
  assert.equal(twin.conn.status, 'dentro');
  twin.stop();
  await until(() => room.members.size === 0);
});

test('gara intera: si carica, si corre, uno cade e rientra, uno arriva tardi e guarda, risultati', async (t) => {
  const { port, room } = await start(t, { times: { after: 300, results: 60000 } });
  const [a, b] = await join2(port, 'Anna', 'Bruno');
  a.send({ t: 'settings', s: { fill: 6, track: 'prato' } }); b.send({ t: 'ready', v: true });
  await until(() => a.room.members.every((m) => m.ready || m.id === a.conn.me) && a.room.settings.fill === 6);
  a.send({ t: 'start' });
  await until(() => room.stage === STAGE.RACE, 6000, 'via');
  assert.equal(room.match.race.karts.length, 6);
  await until(() => a.session.driving && b.session.driving);
  await until(() => a.session.race.phase === 'racing', 7000, 'verde');
  const seat = b.session.localIdxs[0], kart = room.match.race.karts[seat];
  await until(() => kart.speed > 100, 4000, 'Bruno accelera');
  // Cade la rete: subito un bot, poi rientra da solo col gettone e riprende il volante.
  const bs = b.session, sock = [...room.members.values()].find((m) => m.name === 'Bruno').conn.ws;
  sock.terminate();
  await until(() => kart.bot === true, 2000, 'bot al volante');
  assert.match(bs.notice, /rientrare/);
  await until(() => b.conn.status === 'dentro' && kart.bot === false && bs.driving, 5000, 'Bruno di nuovo alla guida');
  assert.equal(b.session, bs);
  const late = await createTestClient(port, { name: 'Tardi' }).join();
  assert.equal(late.room.stage, STAGE.RACE); assert.equal(late.starts, 0);
  late.send({ t: 'watch' });
  await until(() => late.session?.remote.latest && late.session.race.tick > 10);
  assert.equal(late.session.spectator, true);
  const gap = room.match.race.tick - late.session.race.tick;
  assert.ok(gap >= 1 && gap < 14, `chi guarda è indietro di ${gap} tick`);
  // Si taglia corto: i kart sono messi in fondo all'ultimo giro.
  const race = room.match.race;
  for (const k of race.karts) { k.finished = true; k.finishTick = race.tick + k.idx; race.finishOrder.push(k.idx); }
  await until(() => a.session.over && b.session.over && late.session.over && a.room.results, 4000, 'fine');
  assert.equal(a.session.race.isOver(), true);
  assert.equal(a.room.results.rows.length, 6); assert.equal(a.room.cup, null);
  assert.equal(a.room.stage, STAGE.LOBBY);
  for (const c of [a, b, late]) c.stop();
});

test('coppa: quattro gare, punti cumulati, griglia dalla classifica, poi lobby', async (t) => {
  const { port, room } = await start(t, { times: { after: 50, results: 60000 } });
  const [a, b] = await join2(port, 'Anna', 'Bruno');
  a.send({ t: 'settings', s: { mode: 'coppa', cup: 'saetta', fill: 4 } });
  await until(() => a.room.settings.mode === 'coppa');
  a.send({ t: 'start', force: true });
  const tracks = [];
  for (let r = 0; r < 4; r++) {
    await until(() => room.stage === STAGE.RACE, 8000, `gara ${r + 1}`);
    const { race } = room.match;
    tracks.push(race.config.trackId);
    if (r) assert.deepEqual(race.config.players.map((p) => p.id), room.cup.table.map((x) => x.id));
    // Vince sempre Bruno, Anna seconda.
    const id = (n) => race.karts.findIndex((k) => k.name === n), order = [id('Bruno'), id('Anna')];
    race.karts.forEach((k) => { if (!order.includes(k.idx)) order.push(k.idx); });
    race.phase = 'racing';
    order.forEach((i, n) => { const k = race.karts[i]; k.finished = true; k.finishTick = race.tick + n; });
    race.finishOrder = order;
    await until(() => room.stage === STAGE.RESULTS, 4000, 'risultati');
    assert.equal(room.cup.round, r + 1);
    assert.deepEqual(room.cup.table.slice(0, 2).map((x) => [x.name, x.points]), [['Bruno', 15 * (r + 1)], ['Anna', 12 * (r + 1)]]);
    a.send({ t: 'next' });
    await until(() => room.stage !== STAGE.RESULTS || r === 3);
  }
  assert.deepEqual(tracks, ['ghiaccio', 'vulcano', 'neon', 'stelle']);
  await until(() => room.stage === STAGE.LOBBY);
  a.stop(); b.stop();
});

test('coppa: chi passa ai risultati prima della chiusura non fa perdere i punti', async (t) => {
  const { port, room } = await start(t, { times: { after: 700, results: 60000 } });
  const [a, b] = await join2(port, 'Anna', 'Bruno');
  a.send({ t: 'settings', s: { mode: 'coppa', fill: 2 } }); await sleep(150);
  a.send({ t: 'start', force: true });
  await until(() => room.stage === STAGE.RACE, 8000);
  const { race } = room.match;
  race.phase = 'racing';
  for (const k of race.karts) { k.finished = true; k.finishTick = race.tick; race.finishOrder.push(k.idx); }
  await until(() => room.match?.finished, 2000);
  for (const c of [a, b]) { c.session.destroy(); c.session = null; }
  await until(() => room.stage === STAGE.RESULTS, 3000, 'risultati');
  assert.equal(room.cup.table.length, 2); assert.equal(room.cup.table[0].points, 15);
});

test('un errore della simulazione chiude la gara, non il server', async (t) => {
  let broken = 'build';
  const sim = { createRace: (c) => { if (broken === 'build') throw new Error('pista rotta (voluto)'); const r = createRace(c), step = r.step.bind(r); r.step = () => { if (r.tick > 20) throw new Error('passo rotto (voluto)'); step(); }; return r; } };
  const { port, room } = await start(t, { sim });
  const [a] = await join2(port, 'Anna');
  a.send({ t: 'start' });
  await until(() => a.notices.some((n) => n.t === 'notice'));
  assert.equal(room.stage, STAGE.LOBBY);
  broken = 'step'; a.notices.length = 0;
  a.send({ t: 'start' });
  await until(() => a.notices.some((n) => n.t === 'notice'), 8000);
  assert.equal(room.stage, STAGE.LOBBY); assert.equal(room.ticker.running, false); assert.equal(a.session.over, true);
});

test('tutti escono durante la gara: la stanza torna libera', async (t) => {
  const { port, room } = await start(t);
  const [a] = await join2(port, 'Anna');
  a.send({ t: 'start' });
  await until(() => room.stage === STAGE.RACE, 6000);
  a.session.destroy(); a.session = null;
  await until(() => room.stage === STAGE.LOBBY, 2000, 'lobby dopo l\'uscita');
  a.send({ t: 'start' });
  await until(() => room.stage === STAGE.RACE, 6000);
  a.stop();
  await until(() => room.stage === STAGE.LOBBY && room.members.size === 0);
  assert.equal(room.ticker.running, false);
});

test('messaggi malformati, giganti, a raffica: il server resta in piedi e gli altri giocano', async (t) => {
  const { app, port, room } = await start(t);
  const [good] = await join2(port, 'Buona');
  const open = (headers) => new Promise((ok, ko) => { const w = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers }); w.on('open', () => ok(w)); w.on('error', ko); });
  const closed = (w) => new Promise((ok) => w.on('close', ok));
  const junk = await open(), end = closed(junk);
  for (const m of ['', '{', '[]', 'null', '{"t":1}', '{"t":"__proto__"}', '{"t":"start"}', Buffer.from([1, 2, 3]), Buffer.alloc(0), Buffer.from([99]), '"x"']) junk.send(m);
  junk.send(JSON.stringify({ t: 'hello', v: 1, name: { a: 1 }, char: ['x'], body: '../../', token: { length: 9 } }));
  await until(() => room.members.size === 2);
  const m = [...room.members.values()].at(-1);
  assert.match(m.name, /^Pilota/); assert.equal(m.char, 'gatto');
  for (const x of [{ t: 'kick', id: '__proto__' }, { t: 'settings', s: { __proto__: { cc: 1 } } }, { t: 'profile', name: 'a'.repeat(900) }, { t: 'loaded', race: NaN }, { t: 'ready', v: 'si' }]) junk.send(JSON.stringify(x));
  for (let i = 0; i < 40; i++) junk.send('spazzatura');
  assert.equal(await end, CLOSE.ABUSE);
  const giant = await open(), end2 = closed(giant); giant.send('x'.repeat(100000)); assert.equal(await end2, 1009);
  const flood = await open(), end3 = closed(flood);
  flood.send(JSON.stringify({ t: 'hello', v: 1, name: 'Raffica' }));
  for (let i = 0; i < 2000; i++) flood.send(JSON.stringify({ t: 'profile', name: `N${i}` }));
  assert.equal(await end3, CLOSE.ABUSE);
  const old = await open(), end4 = closed(old); old.send(JSON.stringify({ t: 'hello', v: 999 })); assert.equal(await end4, CLOSE.VERSION);
  await assert.rejects(open({ origin: 'http://sito-cattivo.example' }), /403/);
  await assert.rejects(new Promise((ok, ko) => { const w = new WebSocket(`ws://127.0.0.1:${port}/altro`); w.on('open', ok); w.on('error', ko); }), /404/);
  assert.equal(good.conn.status, 'dentro');
  good.send({ t: 'start', force: true });
  await until(() => room.stage === STAGE.RACE, 6000);
  assert.ok(app.conns.size >= 1);
  good.stop();
});

test('stanza piena: oltre dodici si guarda, oltre il limite si resta fuori', async (t) => {
  const { port, room } = await start(t);
  const all = await join2(port, ...Array.from({ length: 24 }, (_, i) => `G${i}`));
  assert.equal([...room.members.values()].filter((m) => !m.spect).length, 12);
  const extra = createTestClient(port, { name: 'Extra' });
  extra.conn.open();
  await until(() => extra.conn.status === 'chiuso');
  assert.match(extra.conn.error, /piena/);
  // Chi è caduto senza salutare non tiene fuori chi arriva.
  room.members.get(all[5].conn.me).conn.ws.terminate();
  await until(() => all[5].conn.status === 'rientro', 3000, 'caduto'); all[5].stop();
  await until(() => [...room.members.values()].some((m) => !m.conn), 3000, 'posto tenuto');
  const late = await createTestClient(port, { name: 'Tardi' }).join();
  assert.equal(room.members.size, 24); late.stop();
  for (const c of all) c.stop();
});
