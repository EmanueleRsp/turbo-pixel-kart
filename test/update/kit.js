// Un'origine finta, un clone vero e un sito finto per il controllo, tutti in una cartella temporanea: qui dentro git e npm lavorano sul serio,
// ma mai su questa cartella e mai fuori da questo computer.
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { cleanEnv, npmCommand } from '../../server/update/run.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const dirs = new Set();
process.on('exit', () => { for (const d of dirs) rmSync(d, { recursive: true, force: true, maxRetries: 3 }); });

export const news = (version) => ({ version, date: '2026-12-25', title: `Uscita ${version}`, cards: [1, 2, 3, 4].map((n) => ({ figure: 'kart', title: `Scheda ${n}`, text: `Novità ${n} della ${version}` })) });

/** Origine e gioco installato. `modules`: con le dipendenze installate davvero (npm, senza rete). */
export function makeGame() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'turbo-prova-')));
  dirs.add(base);
  const origin = join(base, 'origine'), game = join(base, 'gioco');
  const env = { ...cleanEnv(), npm_config_offline: 'true', npm_config_cache: join(base, 'cache'), npm_config_update_notifier: 'false', GIT_CONFIG_GLOBAL: join(base, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
  delete env.PORT;
  writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Prova\n\temail = prova@example.invalid\n[init]\n\tdefaultBranch = main\n');
  const sh = (cwd, cmd, ...args) => execFileSync(cmd, args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const git = (cwd, ...args) => sh(cwd, 'git', ...args);
  const npm = (cwd, ...args) => { const [cmd, ...first] = npmCommand(); return sh(cwd, cmd, ...first, ...args); };
  const put = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };

  mkdirSync(join(origin, 'vendor'), { recursive: true });
  for (const d of ['server', 'shared']) cpSync(join(ROOT, d), join(origin, d), { recursive: true });
  cpSync(join(ROOT, '.gitignore'), join(origin, '.gitignore'));
  put(join(origin, 'client/index.html'), 'gioco 2.0.0');
  npm(join(origin, 'vendor'), 'pack', realpathSync(join(ROOT, 'node_modules/ws')), '--silent');
  const tgz = readdirSync(join(origin, 'vendor'))[0];

  // Il sito finto: di suo dà i file dell'origine, `site.reply` lo fa comportare male.
  const site = { hits: [], reply: null, url: '' };
  const web = http.createServer((req, res) => {
    site.hits.push({ url: req.url, headers: req.headers });
    if (site.reply) { site.reply(req, res); return; }
    const f = join(origin, req.url);
    if (existsSync(f)) res.end(readFileSync(f)); else res.writeHead(404).end();
  });

  const pkg = { name: 'turbo-pixel-kart', version: '2.0.0', type: 'module', private: true, repository: { type: 'git', url: origin }, updates: { raw: '' }, engines: { node: '>=20' },
    scripts: { start: 'node server/index.js' }, dependencies: { ws: `file:vendor/${tgz}` } };
  const kit = {
    base, origin, game, env, git, npm, put, site, pkg,
    async open() {
      await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
      pkg.updates.raw = site.url = `http://127.0.0.1:${web.address().port}`;
      git(origin, 'init', '-q');
      kit.publish('2.0.0', { deps: true });
      git(base, 'clone', '-q', origin, 'gioco');
      npm(game, 'ci', '--ignore-scripts', '--no-audit', '--no-fund');
      return kit;
    },
    close() { web.closeAllConnections(); web.close(); rmSync(base, { recursive: true, force: true, maxRetries: 3 }); dirs.delete(base); },
    /** Pubblica una versione sull'origine. `files`: {percorso: testo, oppure null per toglierlo}. `deps`: rifà package-lock.json. */
    publish(version, { files = {}, deps = false, change = () => {} } = {}) {
      pkg.version = version; change(pkg);
      put(join(origin, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
      put(join(origin, 'client/index.html'), `gioco ${version}`);
      put(join(origin, 'shared/news-own.js'), `// novità\nexport const NEWS = ${JSON.stringify([news(version), ...(version === '2.0.0' ? [] : [news('2.0.0')])], null, 2)};\n`);
      for (const [p, text] of Object.entries(files)) if (text === null) rmSync(join(origin, p)); else put(join(origin, p), text);
      if (deps) npm(origin, 'install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund');
      git(origin, 'add', '-A'); git(origin, 'commit', '-qm', version);
      return git(origin, 'rev-parse', 'HEAD').trim();
    },
    /** Un pacchetto finto da mettere tra le dipendenze. */
    pack(name) {
      const dir = join(base, `pacco-${name}`);
      put(join(dir, 'package.json'), JSON.stringify({ name, version: '1.0.0', main: 'index.js' })); put(join(dir, 'index.js'), `module.exports = ${JSON.stringify(name)};`);
      npm(join(origin, 'vendor'), 'pack', dir, '--silent');
      return `file:vendor/${name}-1.0.0.tgz`;
    },
    head: () => git(game, 'rev-parse', 'HEAD').trim(),
    dirty: () => git(game, 'status', '--porcelain').trim(),
    page: () => readFileSync(join(game, 'client/index.html'), 'utf8'),
    /** Accende il gioco come fa npm start. → {port, text(), api, stop, exited} */
    async start({ dir = game, port = 0, more = {}, args = [], node = process.execPath } = {}) {
      const child = spawn(node, [join(dir, 'server/index.js'), '--port', String(port), ...args], { cwd: dir, env: { ...env, ...more }, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      child.stdout.setEncoding('utf8').on('data', (d) => { out += d; }); child.stderr.setEncoding('utf8').on('data', (d) => { out += d; });
      const exited = new Promise((ok) => child.on('exit', (code) => ok(code)));
      running.add(child); exited.then(() => running.delete(child));
      const g = { child, exited, text: () => out, port: 0, stop: (sig = 'SIGINT') => { child.kill(sig); return exited; } };
      await until(() => /localhost:(\d+)/.test(out) || child.exitCode !== null, 20000, () => `il gioco non parte: ${out}`);
      if (child.exitCode !== null) throw new Error(`il gioco si è spento: ${out}`);
      g.port = Number(/localhost:(\d+)/.exec(out)?.[1] ?? 0);
      return Object.assign(g, client(() => g.port));
    },
  };
  return kit;
}
const running = new Set();
process.on('exit', () => { for (const c of running) c.kill('SIGKILL'); });

/** Le chiamate della pagina. `headers` sostituisce o aggiunge, `undefined` toglie. */
export function client(portOf) {
  const call = (method, path, { body, headers = {}, address = '127.0.0.1' } = {}) => new Promise((ok, ko) => {
    const port = portOf(), all = { host: `localhost:${port}`, ...(method === 'POST' ? { origin: `http://localhost:${port}`, 'content-type': 'application/json' } : {}), ...headers };
    const r = http.request({ port, host: address, path, method, agent: false, headers: Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)) }, (res) => {
      let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => { let json = null; try { json = JSON.parse(b); } catch { /* testo */ } ok({ code: res.statusCode, headers: res.headers, body: b, json }); });
    });
    r.on('error', ko); r.end(typeof body === 'string' ? body : body && JSON.stringify(body));
  });
  const version = async () => (await call('GET', '/api/version')).json;
  const post = async (path, more = {}, opts = {}) => call('POST', path, { body: { token: (await version()).token, ...more }, ...opts });
  return {
    call, version, post,
    /** Controlla e aspetta la risposta. */
    async check() {
      let v = await version();
      for (let i = 0; i < 100 && (v.checking || (!v.checkedAt && !v.failed)); i++) { await sleep(50); v = await version(); }
      return v;
    },
    /** Segue l'aggiornamento fino in fondo. → {step, error, steps, gap}; `gap`: per quanti millisecondi non ha risposto nessuno. */
    async follow(ms = 60000) {
      const steps = [], end = performance.now() + ms;
      let last = performance.now(), gap = 0;
      while (performance.now() < end) {
        const s = (await call('GET', '/api/update').catch(() => null))?.json;
        if (s) {
          gap = Math.max(gap, performance.now() - last); last = performance.now();
          if (steps.at(-1) !== s.step) steps.push(s.step);
          if (s.step === 'done' || s.step === 'failed') return { ...s, steps, gap };
        }
        await sleep(15);
      }
      throw new Error(`fermo a: ${steps}`);
    },
  };
}
export async function until(cond, ms = 10000, what = () => 'condizione') {
  const end = performance.now() + ms;
  while (performance.now() < end) { const v = await cond(); if (v) return v; await sleep(20); }
  throw new Error(`Scaduta l'attesa: ${what()}`);
}
