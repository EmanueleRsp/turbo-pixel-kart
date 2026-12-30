// Versione, controllo e aggiornamento visti dal gioco: che cosa si sa, che cosa si può fare, a che punto siamo.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareVersions, newsSince } from '../../shared/version.js';
import { checkRemote } from './check.js';
import { gitIn, inspect, kindOf } from './git.js';
import { npmCommand, runNpm } from './run.js';
import { BRANCH, WORK, depsAsked, nodeHere, nodeNeeded, readPackage, sourceOf } from './source.js';
import { UpdateError, apply, begin, busyElsewhere, giveUp, prepare, readJournal } from './install.js';

const DAY = 24 * 3600 * 1000, FIRST = 1500, AGAIN = 5000; // tra due controlli a richiesta passano almeno cinque secondi
const LOOK = 500;                                        // git non si interroga a ogni lettura della pagina

const UPDATE = ['git pull --ff-only', 'npm install', 'npm start'];
/** Perché non si può, e che cosa scrivere nel terminale (con il gioco spento, nella sua cartella). */
export function explain(code, { detail = '', source, latest, port }) {
  const clone = [`git clone ${source.repo}`, `cd ${source.page.split('/').pop()}`, 'npm install', 'npm start'];
  return {
    '': ['', []],
    latest: ['Hai già l\'ultima versione.', []],
    unknown: ['Non so ancora se c\'è una versione nuova.', []],
    guest: ['Può aggiornare solo l\'host, dal suo computer.', []],
    address: [`Per aggiornare, su questo computer apri il gioco da http://localhost:${port}`, []],
    room: ['C\'è una lobby aperta: uscite tutti e riprova.', []],
    running: ['L\'aggiornamento è già in corso.', []],
    'no-git': ['Questa copia non è stata scaricata con git: scaricala di nuovo in un\'altra cartella.', clone],
    worktree: ['Questa cartella è una copia di lavoro collegata a un\'altra: si aggiorna a mano.', UPDATE],
    git: ['Su questo computer non trovo git: installalo da git-scm.com e riavvia il gioco.', []],
    'git-error': ['git non riesce a leggere la cartella del gioco. Prova a mano: il terminale dirà perché.', UPDATE],
    origin: ['Questa copia viene da un altro repository: scarica quella originale in un\'altra cartella.', clone],
    detached: ['Questa copia è ferma su una versione precisa: torna al ramo principale e aggiorna.', [`git switch ${BRANCH}`, ...UPDATE]],
    branch: [`Questa copia è su un altro ramo${detail ? ` (${detail.slice(0, 40)})` : ''}: torna al principale e aggiorna.`, [`git switch ${BRANCH}`, ...UPDATE]],
    dirty: [`Ci sono file modificati${detail ? ` (${detail.slice(0, 60)})` : ''}: così si mettono da parte e si aggiorna.`, ['git stash', ...UPDATE]],
    ahead: ['Questa copia ha modifiche tue già registrate: uniscile a mano.', [`git pull --rebase origin ${BRANCH}`, 'npm install', 'npm start']],
    readonly: ['Non posso scrivere nella cartella del gioco: aggiorna a mano, con i permessi giusti.', UPDATE],
    node: [`La versione ${latest} chiede Node.js ${detail} o più recente: qui c'è il ${nodeHere()}. Prendilo da nodejs.org.`, UPDATE],
    npm: ['La versione nuova ha bisogno di npm, che qui non trovo: installa di nuovo Node.js da nodejs.org.', UPDATE],
    link: ['Le dipendenze sono un collegamento a un\'altra cartella: aggiorna a mano.', UPDATE],
  }[code];
}

/**
 * `roomOpen()`: c'è qualcuno in stanza. `restart(piano)`: i file sono cambiati, si riparte. `last`: com'è finito l'aggiornamento prima di
 * questo avvio. Il resto si sostituisce solo nelle prove.
 */
export function createUpdater({ root, roomOpen = () => false, restart = () => {}, port = () => 0, log = () => {}, last = null, fetcher, git = gitIn(root), npm = npmCommand() }) {
  const pkg = readPackage(root), source = sourceOf(pkg), prefsFile = join(root, WORK, 'scelte.json');
  let auto = true, known = null, checkedAt = null, failed = false, checking = null, triedAt = -Infinity;
  let state = { step: last?.step ?? 'idle', error: last?.error ?? '' }, job = null, abort = null, seen = null, timers = [];
  try { auto = JSON.parse(readFileSync(prefsFile, 'utf8')).auto !== false; } catch { /* mai scelto */ }

  function setAuto(on) {
    auto = on;
    try {
      if (!['', 'dir'].includes(kindOf(join(root, WORK)))) return;
      mkdirSync(join(root, WORK), { recursive: true });
      writeFileSync(prefsFile, JSON.stringify({ auto }));
    } catch (e) { log(`Non riesco a ricordare la scelta: ${e.message}`); }
  }

  /** Uno per volta. Non lancia: senza risposta resta ciò che si sapeva. */
  function check() {
    if (checking || job || performance.now() - triedAt < AGAIN) return checking ?? Promise.resolve();
    checking = checkRemote(source, { fetcher }).then((r) => { known = r; checkedAt = Date.now(); failed = false; seen = null; }, () => { failed = true; })
      .finally(() => { checking = null; triedAt = performance.now(); });
    return checking;
  }

  const newer = () => !!known && compareVersions(known.version, pkg.version) > 0;
  /** Il primo motivo per cui adesso non si può, guardando prima ciò che costa meno. `quick`: va bene la risposta di un attimo fa. */
  async function obstacle({ quick = false } = {}) {
    if (!known) return { code: 'unknown' };
    if (!newer()) return { code: 'latest' };
    if (!quick || !seen || performance.now() - seen.at > LOOK) seen = { at: performance.now(), found: look() };
    const found = await seen.found;
    if (found.code) return found;
    if (busyElsewhere(root)) return { code: 'running' };
    return roomOpen() ? { code: 'room' } : found;
  }
  async function look() {
    const found = await inspect(root, source, git);
    if (found.code) return found;
    if (nodeNeeded(known.pkg) > nodeHere()) return { code: 'node', detail: String(nodeNeeded(known.pkg)) };
    if (depsAsked(known.pkg) !== depsAsked(pkg)) {
      if (kindOf(join(root, 'node_modules')) === 'link') return { code: 'link' };
      if ((await runNpm(npm, ['--version'], { cwd: root, ms: 15000 })).code) return { code: 'npm' };
    }
    return found;
  }
  const say = (found) => { const [reason, commands] = explain(found.code, { ...found, source, latest: known?.version, port: port() }); return { reason, code: found.code, commands }; };

  /** Ciò che vede la pagina. `who`: 'host', 'address' (il computer che ospita, ma non da localhost) o 'guest'. */
  async function view(who) {
    const found = who !== 'host' ? { code: who } : job ? { code: 'running' } : await obstacle({ quick: true });
    return { version: pkg.version, host: who === 'host', latest: known?.version ?? null, news: newer() ? newsSince(known.news, pkg.version) : [],
      canUpdate: !found.code, ...say(found), checkedAt, checking: !!checking, failed, auto };
  }

  const step = (name) => { state = { step: name, error: '' }; log(STEPS[name] ?? name); };
  async function work() {
    const { signal } = abort;
    let mine = false;                                   // il diario di un'altra finestra non si tocca
    try {
      const found = await inspect(root, source, git);
      if (found.code) throw new UpdateError(say(found).reason);
      begin(root, found.head); mine = true;
      const plan = await prepare(root, source, { git, npm, step, signal, from: found.head });
      const again = await inspect(root, source, git);   // preparare può durare minuti: intanto qualcuno può aver toccato la cartella
      if (again.code || again.head !== found.head) throw new UpdateError(again.code ? say(again).reason : 'La cartella del gioco è cambiata nel frattempo: riprova.');
      if (signal.aborted) throw new UpdateError('Aggiornamento interrotto.');
      state = { step: 'apply', error: '' };
      await apply(root, plan, { git });
      step('restart');
      return plan;
    } catch (e) {
      if (mine && readJournal(root)?.phase === 'prepare') await giveUp(root).catch(() => {});   // più in là il diario serve a chi riparte
      state = { step: 'failed', error: signal.aborted ? 'Aggiornamento interrotto.' : e instanceof UpdateError ? e.text : 'L\'aggiornamento si è fermato per un errore. Il terminale dice quale.' };
      log(`Aggiornamento non riuscito. ${e.message}`);
      return null;
    }
  }

  return {
    version: pkg.version, view, check, setAuto,
    /** Mentre si aggiorna nessuno entra in stanza. */
    busy: () => !!job,
    progress: () => ({ ...state, version: pkg.version }),
    /** Da chiamare una volta, a server acceso. */
    start() {
      const daily = () => { if (auto) check(); };
      timers = [setTimeout(daily, FIRST), setInterval(daily, DAY)];
      timers.forEach((t) => t.unref());
    },
    /** Parte se si può: → null, oppure {reason, code}. Due richieste insieme: la seconda trova `running`. */
    async update() {
      if (job) return say({ code: 'running' });
      let open;
      job = new Promise((ok) => { open = ok; });        // occupato da subito: chi arriva mentre si guarda la cartella aspetta fuori
      abort = new AbortController();
      const free = () => { job = null; abort = null; open(null); };
      const found = await obstacle().catch((e) => { free(); throw e; });
      if (found.code) { free(); return say(found); }
      state = { step: 'check', error: '' };
      work().then((plan) => { seen = null; if (plan) { open(plan); restart(plan); } else free(); });
      return null;
    },
    /** Prima di spegnere: interrompe ciò che si può interrompere e aspetta il resto. */
    async stop() { timers.forEach(clearTimeout); abort?.abort(); await job; },
  };
}

const STEPS = { download: 'Scarico la versione nuova…', modules: 'Scarico le dipendenze…', test: 'Provo la versione nuova…', restart: 'Riavvio il gioco…' };
