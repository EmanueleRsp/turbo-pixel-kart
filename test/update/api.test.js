// Chi può chiedere che cosa, e come si legge una risposta che non è quella attesa.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { createApi, whoAsks } from '../../server/update/api.js';
import { checkRemote, parseNews, LIMIT } from '../../server/update/check.js';
import { createUpdater, explain } from '../../server/update/updater.js';
import { depsKey, readPackage, repoKey, sameRepo, sourceOf } from '../../server/update/source.js';
import { cleanEnv } from '../../server/update/run.js';
import { followUpdate } from '../../client/net/restart.js';
import { client, news, until } from './kit.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

async function serve(t, updater) {
  const app = createGameServer({ root, sim: { createRace }, api: createApi(updater), closed: updater.busy });
  const port = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  return { port, ...client(() => port) };
}
/** Un aggiornatore che non fa nulla e conta. */
const stub = () => {
  const s = { checks: 0, updates: 0, auto: true, view: async (who) => ({ version: '2.0.0', host: who === 'host', code: who === 'host' ? '' : who }), check() { s.checks++; }, setAuto(v) { s.auto = v; },
    busy: () => false, progress: () => ({ step: s.updates ? 'check' : 'idle', error: '', version: '2.0.0' }), async update() { s.updates++; return s.updates > 1 ? { reason: 'già', code: 'running' } : null; } };
  return s;
};

test('chiamate: gettone usa e getta, metodi, corpo', async (t) => {
  const u = stub(), g = await serve(t, u);
  const v = await g.call('GET', '/api/version?x=1');
  assert.equal(v.headers['cache-control'], 'no-store'); assert.equal(v.headers['cross-origin-resource-policy'], 'same-origin'); assert.equal(v.headers['access-control-allow-origin'], undefined);
  const { token } = v.json; assert.ok(token.length >= 32); assert.notEqual((await g.version()).token, token);
  const post = (path, body, headers) => g.call('POST', path, { body, headers });
  assert.equal((await post('/api/check', { token })).code, 202); assert.equal(u.checks, 1);
  assert.equal((await post('/api/check', { token })).code, 403, 'già usato');
  for (const bad of [{}, { token: '' }, { token: null }, { token: ['a'] }, { token: 'x'.repeat(32) }, { token: '__proto__' }]) assert.equal((await post('/api/update', bad)).code, 403);
  for (const bad of ['', '{', '[]', 'null', '"a"', JSON.stringify({ token: 'x'.repeat(2000) })]) assert.equal((await post('/api/update', bad)).code, 400);
  assert.equal(u.updates, 0);
  assert.equal((await g.post('/api/update')).code, 202); assert.equal((await g.post('/api/update')).code, 409);
  await g.post('/api/check', { auto: false }); assert.equal(u.auto, false); assert.equal(u.checks, 1);
  await g.post('/api/check', { auto: true }); assert.equal(u.auto, true); assert.equal(u.checks, 2);
  assert.equal((await g.call('PUT', '/api/update')).code, 405); assert.equal((await g.call('GET', '/api/check')).code, 405); assert.equal((await g.call('OPTIONS', '/api/update')).code, 405);
  assert.equal((await g.call('GET', '/api/altro')).code, 404); assert.equal((await g.call('GET', '/')).code, 200);
});

test('un altro sito, un Host falso, un modulo, un intermediario: rifiutati, e senza gettone', async (t) => {
  const u = stub(), g = await serve(t, u), other = `http://localhost:${g.port === 4243 ? 4242 : 4243}`;
  const refused = {
    'altro sito': { origin: 'https://sito.example' }, 'altro gioco su questo computer': { origin: other }, 'origine nascosta': { origin: 'null' }, 'senza Origin': { origin: undefined },
    'https': { origin: `https://localhost:${g.port}` }, 'Host falso': { host: 'sito.example', origin: 'http://sito.example' }, 'Host che punta qui': { host: `sito.example:${g.port}`, origin: `http://sito.example:${g.port}` },
    'Host di un\'altra porta': { host: 'localhost:1', origin: 'http://localhost:1' }, 'indirizzo di rete': { host: `192.168.1.5:${g.port}`, origin: `http://192.168.1.5:${g.port}` },
    'intermediario': { 'x-forwarded-for': '10.0.0.5' }, 'pagina di un altro sito': { 'sec-fetch-site': 'cross-site' }, 'altra porta, stesso sito': { 'sec-fetch-site': 'same-site' },
  };
  for (const [name, headers] of Object.entries(refused)) {
    const { token } = await g.version();
    for (const path of ['/api/update', '/api/check']) assert.equal((await g.call('POST', path, { headers, body: { token } })).code, 403, `${name} ${path}`);
    if (name !== 'senza Origin') assert.equal((await g.call('GET', '/api/version', { headers })).json?.token, undefined, name);
  }
  const { token } = await g.version();
  assert.equal((await g.call('POST', '/api/update', { headers: { 'content-type': 'text/plain' }, body: { token } })).code, 400, 'un modulo HTML');
  assert.equal(u.updates + u.checks, 0);
  const ask = (remoteAddress, headers = {}, localPort = 4242) => whoAsks({ socket: { remoteAddress, localPort }, headers: { host: 'localhost:4242', ...headers } });
  assert.equal(ask('127.0.0.1'), 'host'); assert.equal(ask('::ffff:127.0.0.1'), 'host'); assert.equal(ask('::1', { host: '[::1]:4242' }), 'host'); assert.equal(ask('127.0.0.1', { host: 'localhost' }, 80), 'host');
  for (const ip of ['203.0.113.9', '::ffff:203.0.113.9', '2001:db8::1', '127.0.0.1.example', '', undefined]) assert.equal(ask(ip), 'guest', String(ip));
});

/** Un sito che risponde come gli si dice. */
async function site(t, reply) {
  const hits = [], web = http.createServer((req, res) => { hits.push(req); reply(req, res); });
  await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
  t.after(() => { web.closeAllConnections(); web.close(); });
  return { hits, source: { name: 'turbo-pixel-kart', version: '2.0.0', raw: `http://127.0.0.1:${web.address().port}` } };
}
const good = JSON.stringify({ name: 'turbo-pixel-kart', version: '2.1.0' });

test('controllo: risposte strane, enormi, lente o assenti', async (t) => {
  const file = `export const NEWS = ${JSON.stringify([news('2.1.0')])};\n`;
  const ok = await site(t, (req, res) => res.end(req.url === '/package.json' ? good : file));
  const r = await checkRemote(ok.source);
  assert.equal(r.version, '2.1.0'); assert.equal(r.news[0].cards.length, 4);
  assert.deepEqual(ok.hits.map((h) => h.url), ['/package.json', '/shared/news-own.js']);
  for (const h of ok.hits) { assert.equal(h.headers.cookie, undefined); assert.equal(h.headers.referer, undefined); assert.equal(h.headers['user-agent'], 'turbo-kart'); }
  const bad = {
    'non è JSON': (res) => res.end('<html>'), 'vuota': (res) => res.end(), 'nullo': (res) => res.end('null'), 'altro gioco': (res) => res.end('{"name":"altro","version":"9.0.0"}'),
    'numero strano': (res) => res.end('{"name":"turbo-pixel-kart","version":"9.0.0; rm"}'), 'numero che non è testo': (res) => res.end('{"name":"turbo-pixel-kart","version":{"a":1}}'),
    'errore': (res) => res.writeHead(500).end(good), 'altrove': (res) => res.writeHead(302, { location: 'http://127.0.0.1:1/' }).end(),
    'troncata': (res) => { res.writeHead(200, { 'content-length': 999 }); res.write(good.slice(0, 9)); res.destroy(); }, 'muta': () => {},
  };
  for (const [name, reply] of Object.entries(bad)) { const s = await site(t, (req, res) => reply(res)); await assert.rejects(checkRemote(s.source, { ms: 300 }), name); }
  let sent = 0;
  const huge = await site(t, (req, res) => { const more = () => { while (!res.destroyed && res.write('x'.repeat(65536))) sent += 65536; }; res.on('drain', more); more(); });
  await assert.rejects(checkRemote(huge.source), /grande/); assert.ok(sent < 50e6);
  await assert.rejects(checkRemote({ name: 'x', raw: 'file:///etc' })); await assert.rejects(checkRemote({ name: 'x', raw: '' }));
  await assert.rejects(checkRemote({ name: 'turbo-pixel-kart', raw: 'http://127.0.0.1:1' }), 'rete assente');
  const noNews = await site(t, (req, res) => res.end(req.url === '/package.json' ? good : 'x'.repeat(LIMIT.news + 1)));
  assert.deepEqual((await checkRemote(noNews.source)).news, [], 'il numero basta');
});

test('novità lette come testo: mai eseguite, e quelle di questo gioco si leggono', () => {
  const here = parseNews(readFileSync(join(root, 'shared/news-own.js'), 'utf8'));
  assert.equal(here[0].version, readPackage(root).version, 'shared/news-own.js deve restare JSON puro dopo «export const NEWS =»');
  assert.deepEqual(parseNews('export const NEWS = [globalThis.preso = 1];'), []); assert.equal(globalThis.preso, undefined);
  for (const s of ['', 'export const NEWS = [', 'export const NEWS = {"a":1};', 'export const NEWS = [1, null, {"version":"2.0.0"}];']) assert.deepEqual(parseNews(s), []);
});

test('aggiornatore: tace senza rete, ricorda la scelta, non controlla se spento', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'turbo-scelte-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'package.json'), good.replace('2.1.0', '2.0.0'));
  let calls = 0; const lines = [], fetcher = async () => { calls++; throw new Error('rete assente'); };
  const make = () => createUpdater({ root: dir, fetcher, log: (s) => lines.push(s) });
  const u = make(); await u.check(); const v = await u.view('host');
  // Il finto package.json non dice da dove viene il gioco: non si chiede nulla a nessuno.
  assert.equal(calls, 0); assert.deepEqual([v.failed, v.latest, v.canUpdate, v.code, v.checkedAt, v.checking], [true, null, false, 'unknown', null, false]); assert.deepEqual(lines, []);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'turbo-pixel-kart', version: '2.0.0', updates: { raw: 'http://127.0.0.1:1' } }));
  const w = make(); await w.check(); await w.check(); assert.equal(calls, 1, 'due richieste di fila: una sola esce');
  w.setAuto(false); assert.ok(existsSync(join(dir, '.turbo/scelte.json')));
  const x = make(); assert.equal((await x.view('host')).auto, false);
  x.start(); await new Promise((ok) => setTimeout(ok, 1800)); assert.equal(calls, 1, 'spento non controlla'); await x.stop();
  const y = make(); y.setAuto(true); y.start(); await until(() => calls === 2); await y.stop();
  assert.equal((await y.update()).code, 'unknown'); assert.equal(y.busy(), false);
  assert.equal((await y.view('guest')).code, 'guest');
});

test('repository, dipendenze, ambiente, frasi', () => {
  const home = 'https://github.com/Tizio/turbo-pixel-kart.git';
  for (const u of ['https://github.com/tizio/turbo-pixel-kart', 'git+https://github.com/Tizio/turbo-pixel-kart.git', 'git@github.com:Tizio/turbo-pixel-kart.git', 'ssh://git@github.com:22/Tizio/turbo-pixel-kart.git/', 'https://chiave@github.com/Tizio/turbo-pixel-kart']) assert.ok(sameRepo(u, home), u);
  for (const u of ['https://github.com/Caio/turbo-pixel-kart', 'https://github.com.example/Tizio/turbo-pixel-kart', 'https://github.com/Tizio/turbo-pixel-kart-2', 'https://example.com/github.com/Tizio/turbo-pixel-kart', '/tmp/turbo-pixel-kart', '', undefined]) assert.ok(!sameRepo(u, home), String(u));
  assert.ok(!sameRepo('', '')); assert.equal(repoKey('C:\\giochi\\kart\\'), 'C:\\giochi\\kart');
  const own = sourceOf(readPackage(root));
  assert.match(own.raw, /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/turbo-\w+-kart\/main$/); assert.ok(own.repo.includes(own.name)); assert.equal(own.node, 20);
  const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')), pkg = readPackage(root);
  assert.equal(lock.version, pkg.version, 'package-lock.json va riallineato: npm install --package-lock-only'); assert.equal(lock.packages[''].version, pkg.version);
  const other = structuredClone(lock); other.version = other.packages[''].version = '9.9.9';
  assert.equal(depsKey({ ...pkg, version: '9.9.9' }, other), depsKey(pkg, lock));
  other.packages['node_modules/ws'].version = '99.0.0'; assert.notEqual(depsKey(pkg, other), depsKey(pkg, lock));
  assert.deepEqual(cleanEnv({ PATH: 'x', GIT_DIR: 'y', npm_config_local_prefix: 'z', npm_package_json: 'p', npm_config_registry: 'r', GIT_SSH_COMMAND: 's' }), { PATH: 'x', npm_config_registry: 'r', GIT_SSH_COMMAND: 's' });
  for (const code of ['latest', 'unknown', 'guest', 'address', 'room', 'running', 'no-git', 'worktree', 'git', 'git-error', 'origin', 'detached', 'branch', 'dirty', 'ahead', 'readonly', 'node', 'npm', 'link']) {
    const [reason, commands] = explain(code, { source: own, latest: '2.1.0', port: 4242, detail: '22' });
    assert.ok(reason.length <= 170, code); assert.ok(commands.every((c) => c.length <= 80), code);
  }
});

test('la pagina segue l\'aggiornamento: silenzio durante il riavvio, poi ricarica', async () => {
  const page = async (answers, patience = 1000) => {
    const steps = []; let reloads = 0;
    const fetch = async () => { const a = answers.length > 1 ? answers.shift() : answers[0]; if (!a) throw new Error('muto'); return { ok: true, json: async () => a }; };
    const end = await Promise.race([followUpdate({ every: 1, patience, fetch, onStep: (s) => steps.push(s), reload: () => { reloads++; } }), new Promise((ok) => setTimeout(ok, 200, 'ricaricata'))]);
    return { steps, reloads, end };
  };
  const s = (step, error = '') => ({ step, error });
  assert.deepEqual(await page([s('download'), s('download'), s('restart'), null, null, s('done')]), { steps: ['download', 'restart', 'done'], reloads: 1, end: 'ricaricata' });
  assert.deepEqual(await page([s('restart'), null, s('failed', 'rotta')]), { steps: ['restart', 'failed'], reloads: 0, end: 'rotta' });
  assert.match((await page([s('test'), s('idle')])).end, /interrotto/); assert.match((await page([s('restart'), null], 60)).end, /terminale/);
});
