import { ALTRO, IO, PRIMO, VESTITO, nomeDi } from '../own.js';
import test from 'node:test';
import { cleanLook } from '../../shared/look.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer, trustedHost } from '../../server/app.js';
import { Match } from '../../server/match.js';
import { findAddresses, firewallHint, lanSubnet } from '../../server/addresses.js';
import { STAGE, CLOSE, cleanName, mergeSettings, DEFAULT_SETTINGS, PROTOCOL, encodeInputs, decodeInputs } from '../../shared/net/protocol.js';
import { makeBots } from '../../shared/net/roster.js';
import { CHARACTERS } from '../../shared/constants.js';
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
  assert.equal(home.headers['x-frame-options'], 'SAMEORIGIN', 'mai nella cornice di un altro sito');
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
  assert.match(firewallHint(4242, 'linux', (p) => (p === '/etc/ufw/ufw.conf' ? 'ENABLED=yes\n' : ''), '192.168.1.0/24'), /ufw allow from 192\.168\.1\.0\/24 to any port 4242 proto tcp && sudo ufw allow from 192\.168\.1\.0\/24 to any port 42425 proto udp/);
  assert.equal(lanSubnet({ eth0: [{ family: 'IPv4', address: '172.16.8.20', netmask: '255.255.254.0', internal: false }] }), '172.16.8.0/23');
  assert.equal(lanSubnet({}), null);
  assert.deepEqual(findAddresses({ wlan0: a('100.70.1.2') }), { lan: ['100.70.1.2'], tailscale: [] }, 'fascia 100.64 su una scheda vera');
});

test('convalida: nomi, impostazioni, comandi', () => {
  assert.equal(cleanName('  Ema\u0000<b>  nuele\u202e della Valle '), 'Emab nuele d');
  assert.equal(cleanName('Zoë 日本'), 'Zoe'); assert.equal(cleanName('Ñandú 😀 Müller'), 'Nandu Muller'); assert.equal(cleanName('Perché'), 'Perché'); assert.equal(cleanName(12), '');
  const s = mergeSettings(DEFAULT_SETTINGS, { mode: 'coppa', cc: 9999, fill: 1e9, track: '__proto__', items: 'si', skill: 'difficile', extra: 1 });
  assert.deepEqual(s, { ...DEFAULT_SETTINGS, mode: 'coppa', skill: 'difficile' });
  assert.deepEqual(mergeSettings(DEFAULT_SETTINGS, null), DEFAULT_SETTINGS);
  assert.equal(DEFAULT_SETTINGS.power, true); assert.equal(mergeSettings(DEFAULT_SETTINGS, { power: false }).power, false); assert.equal(mergeSettings(DEFAULT_SETTINGS, { power: 'no' }).power, true);
  assert.deepEqual(decodeInputs(encodeInputs(700, [[5, -127], [73, 64]])).inputs.map((i) => [i.accel, i.drift, i.item, i.aim, Math.round(i.steer * 127)]), [[true, true, false, 0, -127], [true, false, true, -1, 64]]);
  assert.equal(decodeInputs(new Uint8Array([1, 5, 200])), null); assert.equal(decodeInputs(new Uint8Array([1])), null);
});

test('bot di riempimento: nomi tutti diversi e piloti diversi finché ce ne sono, e in coppa restano gli stessi', () => {
  for (let seed = 1; seed < 60; seed++) for (const n of [1, 5, 11]) {
    const humans = Array.from({ length: n }, (_, i) => ({ id: `u${i}`, name: i ? `U${i}` : nomeDi(IO), char: CHARACTERS[i % CHARACTERS.length].id })), bots = makeBots({ humans, fill: 12, skill: 'normale', seed }), all = [...humans, ...bots];
    assert.equal(all.length, 12);
    for (const f of ['id', 'name', 'char']) assert.equal(new Set(all.map((p) => p[f])).size, f === 'char' ? Math.min(12, CHARACTERS.length) : 12, f);
    assert.deepEqual(makeBots({ humans, fill: 12, skill: 'normale', seed: seed + 1, keep: bots }), bots);
  }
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
  assert.match(c.conn.error, /espuls/); assert.equal(c.token, null);
  a.conn.close();
  await until(() => b.room.host === b.conn.me && b.room.members.length === 1);
  b.stop();
});

test('stanza: gli oggetti potenziati si spengono da lì, in gara e in battaglia', async (t) => {
  const { port, room } = await start(t), [a] = await join2(port, 'Anna');
  for (const [s, power] of [[{}, true], [{ power: false }, false], [{ power: false, mode: 'battaglia' }, false], [{ power: true, mode: 'battaglia' }, true]]) {
    a.send({ t: 'settings', s }); a.send({ t: 'start' });
    await until(() => room.match, 6000, 'gara'); assert.equal(room.match.race.config.power, power, JSON.stringify(s));
    a.send({ t: 'stop' }); await until(() => room.stage === STAGE.LOBBY);
  }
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
  // Cade la rete: il kart resta suo e fermo in pista, poi rientra da solo col gettone e riparte.
  const bs = b.session, sock = [...room.members.values()].find((m) => m.name === 'Bruno').conn.ws;
  sock.terminate();
  await until(() => kart.gone && kart.awayT > 0, 2000, 'risulta scollegato'); assert.equal(kart.bot, false);
  await until(() => /rientrare/.test(bs.notice || ''), 2000, 'avviso a chi è caduto');
  await until(() => b.conn.status === 'dentro' && !kart.gone && !kart.awayT && bs.driving, 5000, 'Bruno di nuovo alla guida');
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

const VESTE = { ...VESTITO, paint: 'oro', livery: 'fiamme', charm: 'dado', horn: 'nave', party: 'petali', rarity: 4, shiny: true };
test('coppa: quattro gare, punti cumulati, griglia dalla classifica, poi lobby', async (t) => {
  const { port, room } = await start(t, { times: { after: 50, results: 60000 } });
  const [a] = await join2(port, 'Anna'), b = await createTestClient(port, { name: 'Bruno', char: ALTRO, look: VESTE }).join();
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
    // Il vestito di Bruno, tutto, arriva ad Anna nella stanza, in pista e in classifica.
    await until(() => a.room.cup?.round === r + 1);
    for (const x of [a.room.members[1], a.session.race.karts.find((k) => k.name === 'Bruno'), a.room.cup.table[0], a.room.results.rows[0]]) assert.deepEqual([x.char, cleanLook(x)], [ALTRO, cleanLook(VESTE)]);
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
  junk.send(JSON.stringify({ t: 'hello', v: PROTOCOL, name: { a: 1 }, char: ['x'], body: '../../', look: { hat: { id: 'crown' }, eyes: '__proto__', rarity: 9, shiny: 'sì', altro: 1 }, token: { length: 9 } }));
  await until(() => room.members.size === 2);
  const m = [...room.members.values()].at(-1);
  assert.match(m.name, /^Giocatore \d/); assert.equal(m.char, PRIMO); assert.deepEqual(m.look, cleanLook());
  for (const x of [{ t: 'kick', id: '__proto__' }, { t: 'settings', s: { __proto__: { cc: 1 } } }, { t: 'profile', name: 'a'.repeat(900) }, { t: 'loaded', race: NaN }, { t: 'ready', v: 'si' }]) junk.send(JSON.stringify(x));
  for (let i = 0; i < 40; i++) junk.send('spazzatura');
  assert.equal(await end, CLOSE.ABUSE);
  const giant = await open(), end2 = closed(giant); giant.send('x'.repeat(100000)); assert.equal(await end2, 1009);
  const flood = await open(), end3 = closed(flood);
  flood.send(JSON.stringify({ t: 'hello', v: PROTOCOL, name: 'Raffica' }));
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
  assert.match(extra.conn.error, /completo/);
  // Chi è caduto senza salutare non tiene fuori chi arriva.
  room.members.get(all[5].conn.me).conn.ws.terminate();
  await until(() => all[5].conn.status === 'rientro', 3000, 'caduto'); all[5].stop();
  await until(() => [...room.members.values()].some((m) => !m.conn), 3000, 'posto tenuto');
  const late = await createTestClient(port, { name: 'Tardi' }).join();
  assert.equal(room.members.size, 24); late.stop();
  for (const c of all) c.stop();
});

const upgrade = (port, headers) => new Promise((ok, ko) => {
  const r = http.request({ port, host: '127.0.0.1', path: '/ws', headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': 13, 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers } }, (res) => { res.resume(); ok(res.statusCode); });
  r.on('upgrade', (res, sock) => { sock.destroy(); ok(101); }); r.on('error', ko); r.end();
});
test('un sito esterno non entra nella stanza, nemmeno facendo puntare il suo dominio a questo computer', async (t) => {
  for (const h of ['localhost:4242', '127.0.0.1:4242', '192.168.1.7:4242', '[::1]:4242', '10.0.0.3']) assert.equal(trustedHost(h), true, h);
  for (const h of ['evil.test:4242', 'localhost.evil.test', '192.168.1.7.evil.test', '', undefined]) assert.equal(trustedHost(h), false, String(h));
  const { port } = await start(t), here = `127.0.0.1:${port}`;
  assert.equal(await upgrade(port, { host: here, origin: `http://${here}` }), 101);
  assert.equal(await upgrade(port, { host: 'evil.test', origin: 'http://evil.test' }), 403);
  assert.equal(await upgrade(port, { host: here, origin: 'http://evil.test' }), 403);
  assert.equal((await get(port, '/', { host: 'evil.test' })).code, 403);
});

test('collegamenti: i rifiutati si chiudono davvero e uno solo non può prenderli tutti', async (t) => {
  const { port, app } = await start(t), count = () => new Promise((ok) => app.server.getConnections((_, n) => ok(n)));
  const dial = (text) => { const s = net.connect({ port, host: '127.0.0.1', allowHalfOpen: true }); s.on('error', () => {}); if (text) s.write(text); t.after(() => s.destroy()); return s; };
  for (let i = 0; i < 60; i++) dial('GET /altro HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');
  await sleep(500); assert.equal(await count(), 0, 'chi non chiude il suo lato non resta appeso');
  for (let i = 0; i < 200; i++) dial();
  await sleep(500); assert.ok(await count() <= 96, `aperti ${await count()}`);
});

test('una raffica di ping nativi chiude il collegamento come una di messaggi', async (t) => {
  const { port, app } = await start(t), ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const gone = new Promise((ok) => ws.on('close', ok)), codes = [];
  await new Promise((ok) => ws.on('open', ok));
  const [c] = app.conns, close = c.close.bind(c); c.close = (code) => { codes.push(code); close(code); };
  for (let i = 0; i < 2000 && ws.readyState === 1; i++) ws.ping();
  // Il codice arriva al client solo se la raffica gli lascia leggere la risposta: si guarda perché il server ha chiuso.
  await gone; assert.equal(codes[0], CLOSE.ABUSE);
});

test('chi gioca da solo può ricaricare la pagina: la gara lo aspetta; se non torna, si chiude', async (t) => {
  const { port, room } = await start(t, { times: { lonely: 1500 } });
  const [a] = await join2(port, 'Anna');
  a.send({ t: 'start' }); await until(() => room.stage === STAGE.RACE, 6000);
  const id = room.raceId, seat = [...room.members.values()][0].seat;
  const { token } = a; [...room.members.values()][0].conn.ws.terminate(); await until(() => room.online().length === 0);
  assert.equal(room.stage, STAGE.RACE, 'la gara continua');
  await until(() => room.online().length === 1, 6000, 'rientro');
  assert.equal(room.raceId, id); assert.equal(room.byToken.get(token).seat, seat);
  a.send = () => {}; const m = room.byToken.get(token), { ws } = m.conn; a.conn.close(1000); ws.terminate();
  await until(() => room.stage === STAGE.LOBBY, 5000, 'nessuno torna: si chiude');
});

/** Collegamento finto: basta alla stanza, che non sa di rete. */
const fake = () => { const c = { out: [], ping: 0, json: (o) => c.out.push(o), send() {}, buffered: () => 0, close(code) { c.code = code; } }; return c; };
const hello = (name, token) => ({ v: PROTOCOL, name, token });
test('chi guarda e perde la rete torna a guardare; chi aveva smesso no', async (t) => {
  const { room } = await start(t), a = fake(), b = fake(), A = room.join(a, hello('Anna')), B = room.join(b, hello('Bea'));
  room.handle(B, { t: 'spect', v: true }); room.handle(A, { t: 'start' });
  assert.ok(b.out.some((m) => m.t === 'start'));
  room.drop(B, b); const b2 = fake(); room.join(b2, hello('Bea', B.token));
  assert.equal(b2.out.find((m) => m.t === 'start')?.race, room.raceId);
  room.handle(B, { t: 'loaded', race: room.raceId }); room.handle(B, { t: 'quit', race: room.raceId });
  room.drop(B, b2); const b3 = fake(); room.join(b3, hello('Bea', B.token));
  assert.equal(b3.out.some((m) => m.t === 'start'), false);
});
test('rientro con i dodici posti presi: si guarda, e nessuno sparisce dalla gara senza saperlo', async (t) => {
  const { room } = await start(t), all = Array.from({ length: 12 }, (_, i) => { const c = fake(); return { c, m: room.join(c, hello(`P${i}`)) }; });
  room.drop(all[5].m, all[5].c);
  const late = room.join(fake(), hello('Nuovo')); assert.equal(late.spect, false);
  room.join(fake(), hello('P5', all[5].m.token));
  assert.equal(all[5].m.spect, true); assert.equal(room.players().length, 12);
  all[5].m.spect = false; room.handle(all[0].m, { t: 'start', force: true }); // tredici piloti, comunque ci si sia arrivati
  const out = [...room.members.values()].filter((m) => m.seat < 0);
  assert.equal(out.length, 1); assert.equal(out[0].spect, true); assert.ok(out[0].conn.out.some((m) => m.t === 'notice'));
});
test('un lancio arrivato tardi parte nella direzione scelta', () => {
  const got = [], race = { tick: 10, phase: 'racing', karts: [{ idx: 0, finished: false }], events: [], entities: [], boxes: [], coinsT: [], finishOrder: [], setInput: (_, i) => got.push(i), step() { this.tick++; }, setBot() {} };
  const m = new Match({ sim: { createRace: () => race }, config: {}, seats: [0] }), no = { steer: 0, accel: true, brake: false, drift: false, item: false, look: false, aim: 0 };
  m.addInputs(0, { lastTick: 9, inputs: [{ ...no, item: true, aim: -1 }] });
  assert.deepEqual([m.pickInput(m.seats.get(0), 11)].map((i) => [i.item, i.aim]), [[true, -1]]);
  assert.equal(m.seats.get(0).late, null, 'una volta sola');
});
