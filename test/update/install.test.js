// L'aggiornamento per intero: il gioco vero, acceso come fa npm start, in un clone vero di un'origine finta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readFileSync, readdirSync, renameSync, symlinkSync, writeFileSync, rmSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { makeGame, until, sleep } from './kit.js';
import { findAddresses } from '../../server/addresses.js';

const kit = makeGame();
await kit.open();
test.after(() => kit.close());
let turn = 0;
/** Versione nuova mai usata: 2.1.0, 2.2.0… */
const next = () => `2.${++turn}.0`;
const leftovers = () => ['diario.json', 'prova', 'indice', 'moduli-prima', 'moduli-scarto'].filter((f) => existsSync(join(kit.game, '.turbo', f)));
/** Rimette il gioco installato sull'ultima versione pubblicata, pulito. */
function reset(to = 'origin/main') { kit.git(kit.game, 'fetch', '-q', 'origin'); kit.git(kit.game, 'switch', '-q', 'main'); kit.git(kit.game, 'reset', '-q', '--hard', to); }
async function play(t, opts) { const g = await kit.start(opts); t.after(() => g.stop('SIGKILL')); return g; }

test('aggiornamento senza dipendenze cambiate: stessa porta, file nuovi, salvata la cartella node_modules', async (t) => {
  const v = next(), to = kit.publish(v, { files: { 'client/nuovo/file.js': 'export {};' } });
  // npm install riscrive package-lock.json a modo suo: non deve fermare l'aggiornamento, né far reinstallare tutto.
  const lock = join(kit.game, 'package-lock.json'); writeFileSync(lock, `${readFileSync(lock, 'utf8')}\n`);
  const g = await play(t), modules = lstatSync(join(kit.game, 'node_modules')).ino, seen = await g.check();
  assert.equal(seen.latest, v);
  assert.deepEqual([seen.host, seen.canUpdate, seen.reason, seen.code, seen.commands, seen.news.map((n) => n.version)], [true, true, '', '', [], [v]]);
  const port = g.port, r = await g.post('/api/update');
  assert.equal(r.code, 202, r.body);
  const end = await g.follow();
  assert.equal(end.step, 'done', g.text()); assert.equal(end.version, v);
  assert.ok(!end.steps.includes('modules'));
  t.diagnostic(`server muto per ${Math.round(end.gap)} ms`);
  assert.equal(g.port, port); assert.equal(kit.head(), to); assert.equal(kit.dirty(), '');
  assert.equal((await g.call('GET', '/')).body, `gioco ${v}`);
  assert.equal((await g.call('GET', '/nuovo/file.js')).code, 200);
  assert.equal(lstatSync(join(kit.game, 'node_modules')).ino, modules);
  await until(() => !leftovers().length, 5000, () => `resta ${leftovers()}`);
  assert.equal(await g.stop(), 0, 'Ctrl+C dopo un aggiornamento');
});

test('dipendenze cambiate: npm le installa, e il giro dopo parte dalla versione aggiornata', async (t) => {
  const v = next();
  kit.publish(v, { deps: true, change: (p) => { p.dependencies.finto = kit.pack('finto'); }, files: { 'server/usa.js': "import 'finto';\n" } });
  const g = await play(t);
  assert.equal((await g.check()).canUpdate, true);
  await g.post('/api/update');
  const end = await g.follow();
  assert.equal(end.step, 'done', g.text()); assert.ok(end.steps.includes('modules'), String(end.steps));
  assert.ok(existsSync(join(kit.game, 'node_modules/finto/index.js'))); assert.ok(existsSync(join(kit.game, 'node_modules/ws/index.js')));
  assert.equal(kit.dirty(), '');
  const now = await g.check(); assert.equal(now.code, 'latest'); assert.deepEqual([now.canUpdate, now.news], [false, []]);
  const again = next(); kit.publish(again);                          // secondo aggiornamento con lo stesso processo, con un controllo a richiesta
  await until(async () => { await g.post('/api/check'); await sleep(200); return (await g.version()).latest === again; }, 15000);
  await g.post('/api/update');
  assert.equal((await g.follow()).step, 'done'); assert.equal((await g.version()).version, again);
});

test('guasti prima di toccare il gioco: npm che fallisce, versione che non parte, file in mezzo', async (t) => {
  const from = kit.head(), files = kit.page();
  const same = async (g, words) => {
    const r = await g.post('/api/update'); assert.equal(r.code, 202, r.body);
    const end = await g.follow();
    assert.equal(end.step, 'failed'); assert.match(end.error, words); assert.equal(kit.head(), from); assert.equal(kit.page(), files); assert.deepEqual(leftovers(), []);
    assert.equal((await g.call('GET', '/')).code, 200);
  };
  const bad = next();
  kit.publish(bad, { deps: true, change: (p) => { p.dependencies.altro = kit.pack('altro'); } });
  const lock = join(kit.origin, 'package-lock.json'), good = readFileSync(lock, 'utf8');
  writeFileSync(lock, good.replace(/("node_modules\/altro"[\s\S]*?"integrity": ")[^"]+/, `$1sha512-${'A'.repeat(86)}==`));
  kit.git(kit.origin, 'commit', '-qam', 'impronta sbagliata');
  let g = await play(t); await g.check();
  await same(g, /dipendenze/); assert.ok(!existsSync(join(kit.game, 'node_modules/altro')));
  await g.stop();

  writeFileSync(lock, good); kit.git(kit.origin, 'commit', '-qam', 'impronta giusta');
  const app = readFileSync(join(kit.origin, 'server/app.js'), 'utf8');
  kit.publish(next(), { files: { 'server/app.js': `${app}\nthrow new Error("rotto");` } });
  g = await play(t); await g.check();
  await same(g, /non parte/); assert.match(g.text(), /rotto/);
  await g.stop();

  kit.publish(next(), { files: { 'server/app.js': app, 'appunti.txt': 'del gioco' } });
  writeFileSync(join(kit.game, 'appunti.txt'), 'miei');
  g = await play(t); await g.check();
  await same(g, /appunti\.txt/); assert.equal(readFileSync(join(kit.game, 'appunti.txt'), 'utf8'), 'miei');
  rmSync(join(kit.game, 'appunti.txt'));
  await g.post('/api/update'); assert.equal((await g.follow()).step, 'done', 'tolto l\'ostacolo si aggiorna');
});

test('la versione nuova passa la prova ma poi non parte: torna quella di prima, dipendenze comprese', async (t) => {
  const from = kit.head(), main = readFileSync(join(kit.origin, 'server/main.js'), 'utf8'), v = next();
  kit.publish(v, { deps: true, change: (p) => { p.dependencies.terzo = kit.pack('terzo'); }, files: { 'server/main.js': main.replace('const got =', 'if (!probe) throw new Error("solo sul serio");\nconst got ='), 'client/solo-nuovo.js': '1' } });
  const g = await play(t), port = g.port; await g.check(); await g.post('/api/update');
  const end = await g.follow();
  assert.equal(end.step, 'failed', g.text()); assert.match(end.error, /rimasta quella di prima/);
  assert.equal(kit.head(), from); assert.equal(kit.dirty(), ''); assert.equal(g.port, port);
  assert.ok(!existsSync(join(kit.game, 'client/solo-nuovo.js'))); assert.ok(!existsSync(join(kit.game, 'node_modules/terzo'))); assert.ok(existsSync(join(kit.game, 'node_modules/ws')));
  assert.equal(await g.stop(), 0);
  kit.publish(next(), { files: { 'server/main.js': main } });
});

test('la versione nuova si accende e cade subito dopo: torna quella di prima, senza spegnersi', async (t) => {
  const from = kit.head(), main = readFileSync(join(kit.origin, 'server/main.js'), 'utf8'), v = next();
  kit.publish(v, { files: { 'server/main.js': `${main}\nif (!probe) setTimeout(() => { throw new Error('dopo un attimo'); }, 700);\n`, 'client/solo-nuovo.js': '1' } });
  const g = await play(t), port = g.port; await g.check(); await g.post('/api/update'); await g.follow();
  await until(async () => (await g.call('GET', '/api/update').catch(() => null))?.json?.step === 'failed', 15000, g.text);
  assert.match((await g.call('GET', '/api/update')).json.error, /rimasta quella di prima/);
  assert.equal(kit.head(), from); assert.equal(kit.dirty(), ''); assert.equal(g.port, port); assert.ok(!existsSync(join(kit.game, 'client/solo-nuovo.js'))); assert.ok(!existsSync(join(kit.game, '.turbo/diario.json')));
  assert.equal(await g.stop(), 0);
  kit.publish(next(), { files: { 'server/main.js': main, 'client/solo-nuovo.js': null } });
});

test('un file modificato che git non segnala: ci si ferma prima di toccare, e resta com\'è', async (t) => {
  const from = kit.head(), page = join(kit.game, 'client/index.html'), was = kit.page();
  kit.publish(next());
  const g = await play(t); await g.check();
  for (const flag of ['assume-unchanged', 'skip-worktree']) {
    kit.git(kit.game, 'update-index', `--${flag}`, 'client/index.html'); writeFileSync(page, 'mio');
    assert.equal((await g.post('/api/update')).code, 202);
    const end = await g.follow(); assert.equal(end.step, 'failed'); assert.match(end.error, /index\.html/);
    assert.equal(kit.page(), 'mio', flag); assert.equal(kit.head(), from); assert.ok(!existsSync(join(kit.game, '.turbo/in-salvo')) || !readdirSync(join(kit.game, '.turbo/in-salvo'), { recursive: true }).some((f) => String(f).endsWith('index.html')));
    kit.git(kit.game, 'update-index', `--no-${flag}`, 'client/index.html'); writeFileSync(page, was);
  }
  assert.equal(kit.dirty(), ''); assert.equal((await g.post('/api/update')).code, 202); assert.equal((await g.follow()).step, 'done');
  await until(() => !leftovers().length, 15000);   // la prova dei primi secondi è finita
});

test('spento a metà: al nuovo avvio si rimettono i file di prima, e ciò che non si riconosce si mette in salvo', async (t) => {
  reset(); const from = kit.head(), before = kit.page();
  const to = kit.publish(next(), { files: { 'client/aggiunto.js': 'nuovo', 'client/tolto.js': 'x' } });
  kit.git(kit.game, 'fetch', '-q', 'origin');
  // Come se il computer si fosse spento mentre git scriveva: un file nuovo, uno già sostituito, uno troncato, il lucchetto di git.
  const j = { v: 1, from, to, version: 'x', modules: true, had: true, phase: 'apply', pid: 999999, at: Date.now() - 5000 };
  kit.put(join(kit.game, '.turbo/diario.json'), JSON.stringify(j));
  kit.put(join(kit.game, 'client/aggiunto.js'), 'nuovo'); writeFileSync(join(kit.game, 'client/index.html'), 'gio');
  writeFileSync(join(kit.game, 'package.json'), readFileSync(join(kit.origin, 'package.json')));
  writeFileSync(join(kit.game, '.git/index.lock'), '');
  renameSync(join(kit.game, 'node_modules'), join(kit.game, '.turbo/moduli-prima'));
  await sleep(1100);
  const g = await play(t);
  assert.match(g.text(), /interrotto/);
  assert.equal(kit.head(), from); assert.equal(kit.page(), before); assert.equal(kit.dirty(), '');
  assert.ok(existsSync(join(kit.game, 'node_modules/ws'))); assert.ok(!existsSync(join(kit.game, 'client/aggiunto.js'))); assert.deepEqual(leftovers(), []);
  assert.ok(existsSync(join(kit.game, '.turbo/in-salvo')));
  await g.stop();

  // Spento quando i file c'erano già tutti: basta vedere se partono.
  kit.git(kit.game, 'merge', '-q', '--ff-only', to);
  kit.put(join(kit.game, '.turbo/diario.json'), JSON.stringify({ ...j, modules: false, phase: 'applied' }));
  const g2 = await play(t);
  await until(() => !leftovers().length); assert.equal(kit.head(), to);
  await g2.stop();
});

test('quando non si può: il motivo e i comandi, e la POST è rifiutata', async (t) => {
  reset(); const v = next(); kit.publish(v);
  const { git, game } = kit;
  const g = await play(t); await g.check();
  const now = async (code, command) => {
    await sleep(550);
    const s = await g.version(); assert.equal(s.code, code); assert.equal(s.canUpdate, false); assert.ok(s.reason.length > 10);
    if (command) assert.ok(s.commands.includes(command), `${code}: ${s.commands}`);
    const r = await g.post('/api/update'); assert.equal(r.code, 409); assert.equal(r.json.code, code); assert.equal(r.json.error, s.reason);
    assert.equal((await g.call('GET', '/api/update')).json.step, 'idle');
  };
  const head = kit.head();
  writeFileSync(join(game, 'client/index.html'), 'mio'); await now('dirty', 'git stash'); git(game, 'checkout', '-q', '.');
  git(game, 'switch', '-q', '-c', 'prove'); await now('branch', 'git switch main'); git(game, 'switch', '-q', 'main');
  git(game, 'checkout', '-q', '--detach'); await now('detached', 'git switch main'); git(game, 'switch', '-q', 'main');
  git(game, 'commit', '-q', '--allow-empty', '-m', 'mio'); await now('ahead'); git(game, 'reset', '-q', '--hard', head);
  git(game, 'remote', 'set-url', 'origin', 'https://example.invalid/altro/gioco.git'); await now('origin', `git clone ${kit.origin}`); git(game, 'remote', 'set-url', 'origin', kit.origin);
  renameSync(join(game, '.git'), join(kit.base, 'git-via')); await now('no-git', 'npm install');
  writeFileSync(join(game, '.git'), `gitdir: ${join(kit.base, 'git-via')}\n`); await now('worktree'); rmSync(join(game, '.git'));
  renameSync(join(kit.base, 'git-via'), join(game, '.git'));

  // Una stanza aperta, anche solo in sala.
  const ws = new WebSocket(`ws://127.0.0.1:${g.port}/ws`); await new Promise((ok) => ws.on('open', ok)); await now('room');
  ws.close(); await until(async () => (await g.version()).canUpdate);

  // Due richieste insieme, con due gettoni buoni: ne passa una, e intanto in stanza non si entra.
  const [a, b] = [(await g.version()).token, (await g.version()).token];
  const both = await Promise.all([a, b].map((token) => g.call('POST', '/api/update', { body: { token } })));
  assert.deepEqual(both.map((r) => r.code).sort(), [202, 409]); assert.equal(both.find((r) => r.code === 409).json.code, 'running');
  assert.equal((await g.version()).code, 'running');
  const late = new WebSocket(`ws://127.0.0.1:${g.port}/ws`);
  assert.match(String(await new Promise((ok) => { late.on('error', ok); late.on('open', () => ok('entrato')); })), /503/);
  assert.equal((await g.follow()).step, 'done'); assert.equal((await g.version()).version, v);
});

test('git o npm mancanti, node_modules collegata, rete che sparisce', async (t) => {
  reset();
  const v = next(); kit.publish(v, { deps: true, change: (p) => { p.dependencies.quarto = kit.pack('quarto'); } });
  let g = await play(t, { more: { PATH: join(kit.base, 'vuota') } });
  assert.equal((await g.check()).latest, v);
  assert.equal((await g.version()).code, 'git'); await g.stop();

  // npm-cli.js accanto a Node si trova anche senza PATH: per farlo mancare serve un Node senza npm vicino.
  if (process.platform !== 'win32') {
    const lonely = join(kit.base, 'solo/bin/node'), gitOnly = join(kit.base, 'solo/path');
    kit.put(join(gitOnly, 'x'), ''); cpSync(process.execPath, mk(lonely)); symlinkSync(kit.git(kit.base, '--exec-path').trim() + '/git', join(gitOnly, 'git'));
    g = await play(t, { node: lonely, more: { PATH: gitOnly, npm_execpath: '' } }); await g.check();
    assert.equal((await g.version()).code, 'npm'); await g.stop();
  }

  const real = join(kit.base, 'moduli-altrove');
  renameSync(join(kit.game, 'node_modules'), real); symlinkSync(real, join(kit.game, 'node_modules'), 'junction');
  g = await play(t); await g.check(); assert.equal((await g.version()).code, 'link'); await g.stop();
  rmSync(join(kit.game, 'node_modules')); renameSync(real, join(kit.game, 'node_modules'));

  // Il controllo ha risposto, poi l'origine non si raggiunge più.
  const from = kit.head();
  g = await play(t); await g.check(); renameSync(kit.origin, `${kit.origin}-via`);
  await g.post('/api/update'); const end = await g.follow(); renameSync(`${kit.origin}-via`, kit.origin);
  assert.equal(end.step, 'failed'); assert.match(end.error, /connessione/); assert.equal(kit.head(), from); assert.equal(kit.dirty(), '');
  // Ctrl+C mentre si aggiorna: si spegne e non resta nulla a metà.
  await g.post('/api/update'); await until(async () => (await g.call('GET', '/api/update')).json.step !== 'check');
  assert.equal(await g.stop(), 0); assert.equal(kit.head(), from); assert.deepEqual(leftovers(), []);
});

test('da un altro indirizzo si vede la versione e basta', async (t) => {
  const g = await play(t), ip = findAddresses().lan[0];
  await g.check();
  if (!ip) { t.skip('nessuna rete locale su questo computer'); return; }
  const v = await g.call('GET', '/api/version', { address: ip, headers: { host: `${ip}:${g.port}` } });
  assert.equal(v.code, 200); assert.equal(v.json.host, false); assert.equal(v.json.canUpdate, false); assert.equal(v.json.token, undefined); assert.equal(v.json.code, 'address');
  const token = (await g.version()).token;
  for (const headers of [{ host: `${ip}:${g.port}`, origin: `http://${ip}:${g.port}` }, {}]) assert.equal((await g.call('POST', '/api/update', { address: ip, headers, body: { token } })).code, 403);
  assert.equal((await g.call('GET', '/api/update', { address: ip })).code, 403);
});
function mk(path) { kit.put(path, ''); return path; }
