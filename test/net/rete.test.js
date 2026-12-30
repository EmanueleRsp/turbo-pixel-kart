// Più giochi accesi sulla stessa rete: si trovano, si entra passando dal proprio, ci si invita.
import test from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { VIA, createBridge, isPrivate } from '../../server/lan/bridge.js';
import { broadcasts, createDiscovery, parseLine } from '../../server/lan/discovery.js';
import { GAME } from '../../shared/constants.js';
import { CLOSE, PROTOCOL } from '../../shared/net/protocol.js';
import { cleanLobbyName, cleanPeer } from '../../shared/net/lan.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const code = (n) => `${n.toLowerCase()}${'x'.repeat(16)}`.slice(0, 16);
let udp = 43100 + (process.pid % 800);
/** Giochi accesi su questo computer, che si annunciano sulla sua rete interna. */
async function games(t, n, more = {}) {
  const lan = { udp: udp++, targets: () => ['127.255.255.255'], times: { every: 150, gone: 700, reply: 30 } };
  const list = await Promise.all(Array.from({ length: n }, async () => { const app = createGameServer({ root, sim: { createRace }, lan, ...more }); return { app, port: await app.listen(0, '127.0.0.1') }; }));
  t.after(() => { stopAll(); return Promise.all(list.map((g) => g.app.close())); });
  return list;
}
/** La pagina aperta di qualcuno: ciò che sa di chi c'è in rete. */
async function page(t, port, name, { guest = false, ...over } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/rete`, { headers: guest ? { [VIA]: '1' } : {} }), p = { ws, lan: null, say: (o) => ws.send(JSON.stringify(o)) };
  t.after(() => ws.terminate());
  ws.on('message', (d) => { p.lan = JSON.parse(d); });
  await new Promise((ok, ko) => { ws.on('open', ok); ws.on('error', ko); });
  p.here = (o = {}) => p.say({ t: 'here', name, char: 'gatto', doing: 'menu', key: Buffer.from(name.padEnd(8, '_')).toString('hex').slice(0, 16), ...over, ...o });
  p.here(); await until(() => p.lan, 2000, `${name} in rete`);
  return p;
}
const linux = { skip: process.platform !== 'linux' && 'la rete interna diffonde gli annunci solo su Linux' };

test('annunci: si legge solo una riga ben fatta, e si manda solo alle reti locali vere', () => {
  assert.deepEqual(parseLine(`TURBO pets ${PROTOCOL} 0123abcd 4242 7 ?`), { game: 'pets', v: PROTOCOL, id: '0123abcd', port: 4242, stamp: '7', asks: true });
  for (const bad of ['', 'TURBO pets 3 0123abcd 0 7', 'TURBO pets 3 0123ABCD 4242 7', 'TURBO pets 3 0123abcd 99999 7', 'TURBO pets 3 0123abcd 4242 7 ?x', ' TURBO pets 3 0123abcd 4242 7']) assert.equal(parseLine(bad), null, bad);
  const card = (address, netmask) => [{ family: 'IPv4', address, netmask, internal: false }];
  assert.deepEqual(broadcasts({ eth0: card('192.168.1.20', '255.255.255.0'), wlan0: card('10.1.2.3', '255.255.252.0'), docker0: card('172.17.0.1', '255.255.0.0'), eth1: card('192.168.9.9', '255.255.255.255') }), ['192.168.1.255', '10.1.3.255']);
  for (const ip of ['10.0.0.1', '192.168.0.9', '172.16.0.1', '172.31.9.9', '100.64.0.1', '100.127.1.1']) assert.ok(isPrivate(ip), ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '100.128.0.1', '127.0.0.1', '169.254.169.254', '192.169.0.1']) assert.ok(!isPrivate(ip), ip);
  assert.equal(cleanLobbyName('  Sala   Ufficio <b> '), 'Sala Ufficio b'); assert.equal(cleanPeer({ id: 'altro' }, '0123abcd'), null);
});

test('le lobby in rete si vedono da sole, si aggiornano e spariscono', linux, async (t) => {
  const [a, b] = await games(t, 2), emma = await page(t, a.port, 'Emma'); await until(() => emma.lan.on, 2000);
  assert.deepEqual(emma.lan.lobbies, [], 'una lobby vuota non si mostra');
  const bruno = await createTestClient(b.port, { name: 'Bruno', code: code('Bruno') }).join();
  await until(() => emma.lan.lobbies.length === 1, 3000, 'compare'); const [l] = emma.lan.lobbies;
  assert.deepEqual([l.name, l.players, l.access, l.busy, l.port, l.old], ['Bruno', 1, 'aperta', false, b.port, '']);
  bruno.send({ t: 'access', v: 'richiesta' }); await until(() => emma.lan.lobbies[0].access === 'richiesta', 3000, 'si aggiorna');
  bruno.send({ t: 'access', v: 'invito' }); await until(() => !emma.lan.lobbies.length, 3000, 'solo su invito: sparisce');
  bruno.send({ t: 'access', v: 'aperta' }); await until(() => emma.lan.lobbies.length === 1, 3000); await b.app.close(); await until(() => !emma.lan.lobbies.length, 3000, 'spento: sparisce subito');
});

test('si entra da un altro computer passando dal proprio: codici, nomi e gettone arrivano interi', linux, async (t) => {
  const [a, b] = await games(t, 2), via = `/ponte?a=127.0.0.1:${b.port}`;
  const bruno = await createTestClient(b.port, { name: 'Bruno', code: code('Bruno') }).join();
  const emma = await createTestClient(a.port, { name: 'Emma', code: code('Emma'), path: via, owner: true }).join();
  assert.equal(b.app.room.members.size, 2); assert.equal(a.app.room.members.size, 0); assert.equal(emma.me.own, false, 'chi arriva dal ponte non siede al computer che ospita');
  await until(() => emma.conn.rtt > 0, 4000, 'latenza'); await until(() => [...b.app.room.members.values()].find((m) => m.name === 'Emma').conn.ping > 0, 3000, 'la misura anche la lobby');
  // Il ponte cade: si rientra col gettone, nello stesso posto.
  const id = emma.conn.me; for (const c of b.app.conns) if (c.member?.name === 'Emma') c.ws.terminate(); await until(() => emma.conn.status !== 'dentro', 2000); await until(() => emma.conn.status === 'dentro', 4000); assert.equal(emma.conn.me, id);
  bruno.send({ t: 'host', id: bruno.conn.me }); b.app.room.crown(b.app.room.members.get(bruno.conn.me), ''); bruno.send({ t: 'kick', id }); await until(() => emma.conn.code === CLOSE.KICKED, 2000); assert.match(emma.conn.error, /Bruno ti ha espulso/);
});

test('il ponte: solo dalla propria pagina, mai verso di sé, e dagli altri solo in rete locale', linux, async (t) => {
  const [a, b] = await games(t, 2), url = (to) => `ws://127.0.0.1:${a.port}/ponte?a=${to}`;
  const end = (to, headers = {}) => new Promise((ok) => { const ws = new WebSocket(url(to), { headers }); ws.on('close', (c) => ok(c)); ws.on('unexpected-response', (_, r) => { ok(r.statusCode); ws.terminate(); }); ws.on('error', () => {}); });
  assert.equal(await end(`127.0.0.1:${b.port}`, { origin: 'http://sito.example' }), 403); assert.equal(await end(`127.0.0.1:${b.port}`, { origin: 'http://localhost:1' }), 403);
  assert.equal(await end(`127.0.0.1:${a.port}`), CLOSE.UNREACHED, 'sé stesso'); assert.equal(await end('127.0.0.1:9'), CLOSE.UNREACHED, 'nessuno risponde'); assert.equal(await end('non valido'), CLOSE.UNREACHED);
  // Chi non siede qui: verso una porta qualunque di questo computer non passa; verso un gioco trovato in rete sì.
  const plain = http.createServer((_, res) => res.end('x')); await new Promise((ok) => plain.listen(0, '127.0.0.1', ok)); t.after(() => plain.close());
  let hits = 0; plain.on('upgrade', (_, s) => { hits++; s.destroy(); }); assert.equal(await end(`127.0.0.1:${plain.address().port}`, { [VIA]: '1' }), CLOSE.UNREACHED); assert.equal(hits, 0);
  assert.equal(await end(`127.0.0.1:${plain.address().port}`), CLOSE.UNREACHED); assert.equal(hits, 1);
});

test('inviti: arrivano, si accettano anche in una lobby solo su invito, si rifiutano, scadono', linux, async (t) => {
  const [a, b] = await games(t, 2, { times: { invite: 900 } }), emma = await page(t, a.port, 'Emma'), dario = await page(t, b.port, 'Dario');
  const host = await createTestClient(b.port, { name: 'Bruno', code: code('Bruno') }).join(); host.send({ t: 'access', v: 'invito' });
  const pid = await until(() => dario.lan.people.find((p) => p.name === 'Emma')?.pid, 3000, 'Emma in rete');
  host.send({ t: 'invite', to: pid }); const i = await until(() => emma.lan.invites[0], 3000, 'invito'); assert.deepEqual([i.by.name, i.lobby.access, i.room.port], ['Bruno', 'invito', b.port]);
  await until(() => host.room.invited.length === 1); emma.say({ t: 'refuse', pass: i.pass }); await until(() => host.notices.some((n) => /Invito non accettato: Emma/.test(n.text)), 2000, 'rifiutato'); await until(() => !emma.lan.invites.length);
  host.notices.length = 0; host.send({ t: 'invite', to: pid }); await until(() => emma.lan.invites[0], 2000); await until(() => host.notices.some((n) => /Invito non accettato: Emma/.test(n.text)), 3000, 'scaduto, con le stesse parole'); await until(() => !emma.lan.invites.length, 2000);
  host.send({ t: 'invite', to: pid }); const j = await until(() => emma.lan.invites[0], 2000);
  const c = await createTestClient(a.port, { name: 'Emma', code: code('Emma'), pid, pass: j.pass, path: `/ponte?a=127.0.0.1:${b.port}` }).join(); assert.ok(c.me); await until(() => !emma.lan.invites.length, 2000, 'usato');
  // Chi ha invitato se ne va: l'invito sparisce.
  const carla = await page(t, a.port, 'Carla'), cp = await until(() => dario.lan.people.find((p) => p.name === 'Carla')?.pid, 3000); host.send({ t: 'invite', to: cp }); await until(() => carla.lan.invites[0], 2000); host.stop(); await until(() => !carla.lan.invites.length, 2000, 'decaduto');
  carla.here({ visible: false }); await until(() => !dario.lan.people.some((p) => p.name === 'Carla'), 3000, 'non visibile in rete');
});

test('un invito finto non passa: serve essere un gioco trovato in rete, e non un browser', linux, async (t) => {
  const [a, b] = await games(t, 2), emma = await page(t, a.port, 'Emma'); await until(() => a.app.hub.known('127.0.0.1', b.port), 3000);
  const post = (body, headers = {}) => fetch(`http://127.0.0.1:${a.port}/api/lan/invite`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }).then((r) => r.status);
  const ok = { id: b.app.hub.id, pass: '0123456789abcdef', pid: emma.lan.you, by: { name: 'Bruno' }, lobby: {}, left: 5000 };
  assert.equal(await post({ ...ok, id: 'ffffffff' }), 403); assert.equal(await post(ok, { origin: 'http://sito.example' }), 403); assert.equal(await post(ok, { 'content-type': 'text/plain' }), 403); assert.equal(emma.lan.invites.length, 0);
  assert.equal(await post(ok), 200); await until(() => emma.lan.invites.length === 1, 1000);
});

test('chi apre il link di un altro, ma ha il gioco acceso, ritrova la strada del suo profilo', linux, async (t) => {
  const [a, b] = await games(t, 2), mine = await page(t, a.port, 'Emma'); assert.equal(mine.lan.own, true); assert.equal(mine.lan.home, null);
  const there = await page(t, b.port, 'Ospite', { guest: true }); await until(() => there.lan.home, 3000, 'gioco di casa'); assert.deepEqual(there.lan.home, { door: `http://127.0.0.1:${a.port}`, port: a.port });
  await sleep(10);
});

test('il ponte non si riempie: un filo muto cade, e ognuno ne tiene pochi', async (t) => {
  const mute = new WebSocketServer({ port: 0, host: '127.0.0.1' }); await new Promise((ok) => mute.on('listening', ok));
  const bridge = createBridge({ known: () => true, isSelf: () => false, times: { idle: 400 } }), web = http.createServer(); web.on('upgrade', (req, s, head) => bridge.upgrade(req, s, head, false)); await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
  t.after(() => { bridge.close(); mute.close(); web.closeAllConnections(); web.close(); });
  const codes = [], open = () => { const ws = new WebSocket(`ws://127.0.0.1:${web.address().port}/ponte?a=127.0.0.1:${mute.address().port}`); ws.on('close', (c) => codes.push(c)); ws.on('error', () => {}); };
  for (let i = 0; i < 9; i++) open();
  await until(() => codes.filter((c) => c === CLOSE.UNREACHED).length === 3, 2000, 'gli altri si rifiutano'); assert.equal(bridge.size, 6); await until(() => bridge.size === 0, 2000, 'nessun battito: cadono');
});

test('annunci: uno solo non riempie l\'elenco', async (t) => {
  const port = udp++, seen = [], one = createDiscovery({ id: 'aaaaaaaa', port: () => 1111, stamp: () => 1, onPeer: (p) => seen.push(p.id), onGone() {}, udp: port, targets: () => [], times: { every: 100, gone: 5000, reply: 20 } });
  await one.start(); const other = dgram.createSocket('udp4'); t.after(() => { other.close(); return one.close(); });
  await new Promise((ok) => other.bind(0, '127.0.0.1', ok));
  for (let i = 0; i < 9; i++) other.send(`TURBO ${GAME} ${PROTOCOL} bbbbbbb${i} 2222 1 ?`, port, '127.0.0.1');
  await until(() => seen.length >= 4, 2000); await sleep(150); assert.equal(new Set(seen).size, 4);
});

test('due lobby in rete non hanno mai lo stesso nome, e chi crea la sua può sceglierlo', linux, async (t) => {
  const list = await games(t, 2), [a, b] = list.sort((x, y) => (x.app.hub.id < y.app.hub.id ? -1 : 1));
  const one = await createTestClient(a.port, { name: 'Giocatore 47', code: code('uno') }).join(), two = await createTestClient(b.port, { name: 'Giocatore 47', code: code('due') }).join(), eye = await page(t, a.port, 'Emma');
  const names = () => eye.lan.lobbies.map((l) => l.label).sort();
  await until(() => names().join() === 'Lobby di Giocatore 47,Lobby di Giocatore 47 2', 4000, 'numerata'); await until(() => two.room.label === 'Lobby di Giocatore 47 2', 2000, 'lo sa anche chi è dentro');
  two.send({ t: 'name', v: '  Sala <b>Rossa ' }); await until(() => names().includes('Sala bRossa'), 3000, 'nome scelto');
  one.send({ t: 'name', v: 'sala brossa' }); await until(() => names().join() === 'Sala bRossa 2,sala brossa', 4000, 'maiuscole o no, è lo stesso nome');
  const guest = await createTestClient(a.port, { name: 'Carla', code: code('Carla') }).join(); guest.send({ t: 'name', v: 'Mia' }); await sleep(80); assert.equal(one.room.label, 'sala brossa', 'decide solo chi ospita');
  // Il nome resta anche se l'host cambia, e finisce con la lobby.
  one.stop(); await until(() => guest.room.host === guest.conn.me, 3000); assert.equal(guest.room.label, 'sala brossa'); guest.stop(); await until(() => !a.app.room.members.size, 3000); assert.equal(a.app.room.custom, '');
});
