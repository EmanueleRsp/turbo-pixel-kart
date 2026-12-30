// Eliminazione con più persone vere, kart in prestito, bot di coppa e ingresso da un altro computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { CHARACTERS, KARTS, PORT } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { cutOf } from '../../shared/sim/rules/knockout.js';
import { createGameServer, trustedOrigin } from '../../server/app.js';
import { closeText, DEFAULT_SETTINGS, STAGE, cleanKarts, lentBody, mergeSettings } from '../../shared/net/protocol.js';
import { parseAddress } from '../../shared/net/address.js';
import { addPoints, makeBots } from '../../shared/net/roster.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
async function start(t, times = {}) {
  const app = createGameServer({ root, sim: { createRace }, times }), port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  return { port, room: app.room };
}
const racing = async (room) => { await until(() => room.stage === STAGE.RACE, 9000, 'partenza'); const { race } = room.match; race.phase = 'racing'; race.goTick = race.tick; return race; };
const kart = (race, name) => race.karts.find((k) => k.name === name);
/** Chi si salva chiude subito il giro, uno dietro l'altro; gli ultimi due restano lontani, e chi si chiama così sta in fondo. */
async function lap(race, ...last) {
  const L = race.track.length, round = race.rule.round + 1;
  // Tutti in fila: davanti chi non è citato, in fondo gli altri nell'ordine dato.
  const alive = race.karts.filter((k) => !k.out && !k.finished), line = [...alive.filter((k) => !last.includes(k.name)), ...last.map((n) => kart(race, n)).filter((k) => alive.includes(k))];
  line.forEach((k, i) => {
    const safe = i < Math.max(1, line.length - 2), s = safe ? L - 20 - i * 25 : L - 700 - i * 60, p = race.track.respawnAt(s), v = safe ? 420 : 0;
    Object.assign(k, { x: p.x, y: p.y, z: 0, ang: p.ang, vx: Math.cos(p.ang) * v, vy: Math.sin(p.ang) * v, speed: v, lap: round, cp: 7, sec: 7, s, seg: race.track.nearest ? race.track.nearest(p.x, p.y)?.seg ?? k.seg : k.seg, lost: false, spinT: 0, respawnT: 0, invT: 60, airT: 0 });
  });
  await until(() => race.rule.round >= round || race.phase === 'finished', 6000, `taglio ${round}`);
}

test('eliminazione in tre: chi è fuori guarda, cade e rientra; l\'esito dice a ciascuno a che giro è uscito', async (t) => {
  const { port, room } = await start(t, { after: 200 });
  const [a, b, c] = await Promise.all(['Anna', 'Bruno', 'Carla'].map((name, i) => createTestClient(port, { name, code: `${name.toLowerCase()}${'x'.repeat(16)}`.slice(0, 16) }).join())), host = [a, b, c].find((x) => x.room.host === x.conn.me);
  host.send({ t: 'settings', s: { mode: 'eliminazione', fill: 6 } }); await until(() => room.settings.mode === 'eliminazione'); host.send({ t: 'start', force: true });
  const race = await racing(room); assert.equal(race.config.laps, 3); assert.deepEqual(race.config.rules, { knockout: true }); await sleep(300);
  await lap(race, 'Bruno', 'Carla');
  assert.deepEqual([kart(race, 'Bruno').outRound, kart(race, 'Carla').outRound, kart(race, 'Anna').out], [1, 1, false]);
  await until(() => b.session.race.karts.find((k) => k.name === 'Bruno').out, 3000, 'lo sa anche il suo computer');
  await until(() => b.events.some((e) => e.type === 'eliminated'), 2000, 'evento'); assert.equal(b.session.driving, false);
  assert.deepEqual(cutOf(b.session.race).slice().sort(), cutOf(race).slice().sort(), 'la riga del taglio è la stessa per tutti');
  // Fuori, ma le istantanee continuano ad arrivare: si guardano gli altri.
  const seen = b.frames; await until(() => b.frames > seen + 10, 3000, 'chi è fuori continua a vedere'); assert.equal(kart(race, 'Bruno').bot, false);
  // Bruno cade e rientra: è sempre fuori, allo stesso giro, e riprende a guardare.
  const m = [...room.members.values()].find((x) => x.name === 'Bruno'); m.conn.ws.terminate();
  await until(() => b.conn.status !== 'dentro', 2000, 'caduta'); await until(() => b.conn.status === 'dentro' && b.session.race.karts.find((k) => k.name === 'Bruno').outRound === 1, 5000, 'rientro');
  const back = b.frames; await until(() => b.frames > back + 10, 4000, 'istantanee dopo il rientro'); assert.equal(m.seat >= 0, true);
  // Carla torna in sala: la gara va avanti, e lei è segnata come fuori.
  c.session.destroy(); c.session = null; await until(() => a.room.members.find((x) => x.name === 'Carla').out, 3000, 'stato di chi è fuori'); assert.equal(room.stage, STAGE.RACE);
  await lap(race); await lap(race);
  await until(() => a.outcomes.length && b.outcomes.length && c.outcomes.length, 6000, 'esito a tutti e tre, anche a chi è uscito ed è tornato in sala');
  const rows = a.outcomes[0].o.rows, by = (n) => rows.find((r) => r.name === n);
  assert.deepEqual([by('Bruno').out, by('Carla').out, by('Anna').out === 1], [1, 1, false]); assert.ok(by('Bruno').rank >= 5 && by('Carla').rank >= 5);
  assert.equal(rows.filter((r) => r.finished).length, 1); assert.equal(by('Bruno').drove, 1, 'chi esce ha guidato tutta la sua gara');
  await until(() => room.stage === STAGE.LOBBY && a.room.results); assert.equal(a.room.results.rows.find((r) => r.name === 'Bruno').out, 1);
});

test('eliminazione: uscite tutte le persone la gara si chiude da sola, senza aspettare i bot', async (t) => {
  const { port, room } = await start(t, { after: 200 }), a = await createTestClient(port, { name: 'Anna' }).join();
  a.send({ t: 'settings', s: { mode: 'eliminazione', fill: 1 } }); await sleep(100); a.send({ t: 'start', force: true });
  await until(() => a.notices.some((n) => /almeno due kart/.test(n.text)), 2000, 'avviso'); assert.equal(room.stage, STAGE.LOBBY);
  a.send({ t: 'settings', s: { fill: 8 } }); await sleep(100); a.send({ t: 'start', force: true });
  const race = await racing(room); await sleep(200); await lap(race, 'Anna'); assert.ok(kart(race, 'Anna').out);
  race.rule.aloneT = 11 * 60; await until(() => room.stage === STAGE.LOBBY, 6000, 'gara chiusa');
  await until(() => a.outcomes.length, 2000, 'esito'); assert.equal(a.outcomes[0].o.complete, true); assert.ok(a.outcomes[0].o.rows.filter((r) => !r.finished && !r.out).length >= 5, 'gli altri erano ancora in pista');
});

test('kart da vincere: prestati a tutti, o solo a chi li ha', async (t) => {
  assert.equal(DEFAULT_SETTINGS.lend, true); assert.equal(mergeSettings(DEFAULT_SETTINGS, { lend: false }).lend, false); assert.equal(mergeSettings(DEFAULT_SETTINGS, { lend: 'no' }).lend, true);
  const prize = KARTS.find((k) => k.unlock);
  assert.deepEqual(cleanKarts([KARTS[0].id, 'inventato', prize?.id, prize?.id, 7]), prize ? [prize.id] : [], 'si dichiarano solo kart da vincere che esistono'); assert.deepEqual(cleanKarts('girevole'), []);
  assert.equal(lentBody(KARTS[1].id, [], false), KARTS[1].id, 'quelli di tutti non si negano a nessuno'); assert.equal(lentBody('inventato', [], true), KARTS[0].id);
  if (!prize) return;
  assert.deepEqual([lentBody(prize.id, [], true), lentBody(prize.id, [prize.id], false), lentBody(prize.id, [], false)], [prize.id, prize.id, KARTS[0].id]);
  const { port, room } = await start(t), a = await createTestClient(port, { name: 'Anna', body: prize.id, karts: [prize.id] }).join(), b = await createTestClient(port, { name: 'Bruno', body: prize.id }).join();
  const bodies = async (lend) => {
    a.send({ t: 'settings', s: { lend, fill: 0 } }); await sleep(100); a.send({ t: 'start', force: true }); await until(() => room.match, 3000, 'gara');
    const out = Object.fromEntries(room.match.race.config.players.map((p) => [p.name, p.body])); room.toLobby(); await sleep(50); return out;
  };
  assert.deepEqual(await bodies(true), { Anna: prize.id, Bruno: prize.id }); assert.ok(!b.notices.some((n) => n.t === 'notice'));
  assert.deepEqual(await bodies(false), { Anna: prize.id, Bruno: KARTS[0].id });
  await until(() => b.notices.some((n) => n.text?.includes(prize.name) && /da sbloccare/.test(n.text)), 2000, 'avviso a chi non ce l\'ha'); assert.ok(!a.notices.some((n) => n.t === 'notice'));
});

test('coppa: se qualcuno prende il pilota di un bot, è il bot a cambiare e si tiene i punti', () => {
  const person = (char) => ({ id: 'u1', name: 'Anna', char, bot: false }), before = makeBots({ humans: [person(CHARACTERS[0].id)], fill: 5, skill: 'normale', seed: 3 });
  const taken = before[1].char, after = makeBots({ humans: [person(taken)], fill: 5, skill: 'normale', seed: 4, keep: before });
  assert.deepEqual(after.map((b) => b.id), before.map((b) => b.id)); assert.equal(new Set([taken, ...after.map((b) => b.char)]).size, 5, 'nessun doppione');
  assert.deepEqual(after.filter((_, i) => i !== 1), before.filter((_, i) => i !== 1), 'gli altri non cambiano');
  assert.notEqual(after[1].name, before[1].name); assert.equal(after[1].skill, before[1].skill); assert.equal(new Set(after.map((b) => b.name)).size, 4);
  const one = addPoints([], [before[1], before[0]]), two = addPoints(one, [after[1], after[0]]), row = two.find((r) => r.id === after[1].id);
  assert.deepEqual([row.char, row.name, row.points], [after[1].char, after[1].name, one.find((r) => r.id === row.id).points * 2], 'in classifica col pilota nuovo e i punti di prima');
});

test('indirizzo del collega: si capisce come lo si scrive, e il resto si rifiuta', () => {
  const ok = { '192.168.1.20': ['192.168.1.20', PORT], ' 192.168.1.20:5000 ': ['192.168.1.20', 5000], 'http://10.0.0.3:4242/': ['10.0.0.3', 4242], 'PC-Sala': ['pc-sala', PORT], 'pc-sala.local:80': ['pc-sala.local', 80], localhost: ['localhost', PORT] };
  for (const [text, [host, port]] of Object.entries(ok)) assert.deepEqual(parseAddress(text), { host, port }, text);
  for (const bad of ['', '   ', '192.168.1', '192.168.1.256', '192.168.01.2', '1.2.3.4.5', '0.0.0.0', '192.168.1.20:0', '192.168.1.20:70000', '192.168.1.20:', 'http://sito.example', 'pc_sala', '-pc', 'pc sala', '192.168.1.20/ws?x=1',
    'utente@192.168.1.20', 'javascript:alert(1)', 'ws://10.0.0.3', '[::1]', '192.168.1.20#a', `${'a'.repeat(300)}`, null, 7, {}]) assert.equal(parseAddress(bad), null, String(bad));
});

const upgrade = (port, headers) => new Promise((ok, ko) => {
  const r = http.request({ port, host: '127.0.0.1', path: '/ws', headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': 13, 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers } }, (res) => { res.resume(); ok(res.statusCode); });
  r.on('upgrade', (res, sock) => { sock.destroy(); ok(101); }); r.on('error', ko); r.end();
});
test('sicurezza: in lobby entra solo la pagina di questo stesso gioco', async (t) => {
  const { port } = await start(t), host = `127.0.0.1:${port}`, from = (origin, h = host) => upgrade(port, { host: h, origin });
  for (const o of [`http://${host}`, `https://${host}`]) { assert.equal(await from(o), 101, o); assert.ok(trustedOrigin(o, host)); }
  const evil = ['null', '', 'http://localhost:4242', 'http://127.0.0.1:4242', `http://localhost:${port}`, `http://${host}.evil.test`, `http://${host}@evil.test`, 'http://evil.test', `http://evil.test/#${host}`, 'http://192.168.1.99:4242', 'http://[::1]:4242', 'file://', 'chrome-extension://abc'];
  for (const o of evil) { assert.equal(trustedOrigin(o, host), false, o); if (o) assert.equal(await from(o), 403, o); }
  // Un'origine buona non salva da un dominio altrui che punta a questo computer.
  assert.equal(await from(`http://evil.test:${port}`, `evil.test:${port}`), 403); assert.equal(await from(`http://localhost.evil.test:${port}`, `localhost.evil.test:${port}`), 403);
});

test('dal proprio gioco si entra nella stanza di un collega e si torna nella propria, ognuna col suo posto', async (t) => {
  const mine = await start(t), his = await start(t), host = await createTestClient(his.port, { name: 'Carla' }).join();
  const mem = {}, a = createTestClient(mine.port, { name: 'Anna', owner: true, store: { get: (w) => mem[w], set: (v, w) => { mem[w] = v; } } }); await a.join();
  const where = { host: '127.0.0.1', port: his.port }; a.room = null; a.conn.goTo(where); await until(() => a.room?.members.length === 2, 4000, 'nella stanza dell\'altro');
  assert.equal(mine.room.members.size, 0, 'la propria è rimasta vuota'); assert.equal(a.room.host, host.conn.me);
  const id = a.conn.me; [...his.room.members.values()].find((m) => m.name === 'Anna').conn.ws.terminate();
  await until(() => a.conn.status === 'rientro', 2000, 'caduta'); await until(() => a.conn.status === 'dentro', 4000, 'rientro'); assert.equal(a.conn.me, id, 'stesso posto, nella stanza giusta'); assert.deepEqual(a.conn.remote, where);
  a.room = null; a.conn.goTo(null); await until(() => a.room, 4000, 'a casa'); assert.equal(a.room.members.length, 1); assert.equal(his.room.members.size, 1);
  a.conn.goTo({ host: '127.0.0.1', port: 1 }); await until(() => a.conn.status === 'chiuso', 6000, 'nessuno'); assert.match(a.conn.error, /Nessuno risponde a 127\.0\.0\.1:1/);
});

test('gioco diverso o versione diversa: si resta fuori sapendo che cosa fare', () => {
  assert.match(closeText(4003), /aggiornate/); assert.match(closeText(4007), /altro gioco/);
});
