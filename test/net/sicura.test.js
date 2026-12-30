// La stessa porta in `http` e in `https`: pagina, stanza, limiti e chiusura.
import test from 'node:test';
import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { createGameServer } from '../../server/app.js';
import { makeCert, ownCert } from '../../server/secure.js';
import { whoAsks } from '../../server/update/api.js';
import { createRace } from '../../shared/sim/race.js';

const root = fileURLToPath(new URL('../../', import.meta.url)), HOST = '127.0.0.1', DAY = 86400000;
async function start(t, over = {}) {
  const app = createGameServer({ root, sim: { createRace }, cert: makeCert(), ...over }), port = await app.listen(0, HOST);
  let open = true; const close = async () => { if (open) { open = false; await app.close(); } }; t.after(close);
  return { app, port, close };
}
const get = (m, port, over = {}) => new Promise((ok, ko) => m.get({ host: HOST, port, path: '/shared/constants.js', rejectUnauthorized: false, agent: false, ...over }, (r) => { let n = 0; r.on('data', (d) => { n += d.length; }); r.on('end', () => ok([r.statusCode, n])); }).on('error', ko));
const gone = (port, bytes) => new Promise((ok) => { const c = net.connect(port, HOST, () => bytes && c.write(bytes)); c.on('error', () => {}); c.on('data', () => {}); c.on('close', ok); });

test('il certificato vale per questo computer, dura meno di 825 giorni e resta lo stesso', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kart-')), now = Date.now();
  try {
    const pem = ownCert(dir, { name: 'Prova', ips: ['192.168.1.20', 'fe80::1'] }), c = new X509Certificate(pem), file = join(dir, '.turbo', 'https.pem');
    assert.ok(c.checkIP('192.168.1.20') && c.checkIP(HOST) && c.checkHost('localhost')); assert.ok(c.verify(c.publicKey)); assert.ok(new Date(c.validTo) - new Date(c.validFrom) < 825 * DAY);
    if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o077, 0, 'la chiave la legge solo chi ospita');
    assert.equal(ownCert(dir), pem); assert.notEqual(ownCert(dir, { now: now + 790 * DAY }), pem, 'vicino alla scadenza se ne fa uno nuovo');
    const home = readFileSync(file, 'utf8'), away = ownCert(dir, { ips: ['10.0.0.7'] }), both = new X509Certificate(away);
    assert.notEqual(away, home, 'indirizzo nuovo, certificato nuovo'); assert.ok(both.checkIP('10.0.0.7') && both.checkIP('192.168.1.20'), 'vale in tutte e due le reti');
    assert.equal(ownCert(dir, { ips: ['192.168.1.20'] }), away, 'tornando alla rete di prima non cambia');
    writeFileSync(file, 'rovinato'); const next = ownCert(dir); assert.ok(new X509Certificate(next)); assert.equal(readFileSync(file, 'utf8'), next);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('la pagina arriva in http e in https dalla stessa porta, anche insieme', async (t) => {
  const { port } = await start(t), all = await Promise.all(Array.from({ length: 24 }, (_, i) => get(i % 2 ? https : http, port)));
  assert.ok(all.every(([code, n]) => code === 200 && n === all[0][1] && n > 1000));
  for (const m of [http, https]) { const agent = new m.Agent({ keepAlive: true, maxSockets: 1 }); for (let i = 0; i < 3; i++) assert.equal((await get(m, port, { agent }))[0], 200); agent.destroy(); }
  for (const m of [http, https]) assert.equal((await get(m, port, { headers: { host: 'sito.example' } }))[0], 403);
});

test('in stanza si entra da tutte e due, un altro sito no', async (t) => {
  const { port } = await start(t);
  const enter = (scheme, origin) => new Promise((ok) => { const w = new WebSocket(`${scheme}://${HOST}:${port}/ws`, { rejectUnauthorized: false, origin }); w.on('open', () => { w.close(); ok(true); }); w.on('error', () => ok(false)); });
  assert.equal(await enter('ws', `http://${HOST}:${port}`), true); assert.equal(await enter('wss', `https://${HOST}:${port}`), true);
  assert.equal(await enter('wss', 'https://sito.example'), false);
});

test('byte senza senso e chi se ne va subito non fermano il server, e un collegamento muto non ne blocca la chiusura', async (t) => {
  const { port, close } = await start(t);
  await Promise.all([gone(port, Buffer.from([22, 3, 1, 0, 5, 1, 2, 3, 4, 5])), gone(port, Buffer.from('ciao\r\n\r\n'))]);
  await new Promise((ok) => { const c = net.connect(port, HOST, () => { c.destroy(); ok(); }); });
  assert.equal((await get(https, port))[0], 200);
  const mute = net.connect(port, HOST); mute.on('error', () => {}); await new Promise((ok) => mute.on('connect', ok));
  const from = performance.now(); await close(); assert.ok(performance.now() - from < 2000);
});

test('chi ospita resta tale anche aprendo il gioco in https da localhost', async (t) => {
  const seen = [], { port } = await start(t, { api: (req, res) => { seen.push(whoAsks(req)); res.end(); return true; } });
  for (const [m, origin] of [[http, 'http'], [https, 'https'], [https, 'http']]) await get(m, port, { headers: { host: `localhost:${port}`, origin: `${origin}://localhost:${port}` } });
  assert.deepEqual(seen, ['host', 'host', 'guest']);
});
