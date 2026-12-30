// I passi che toccano il disco. Tutto si prepara a parte in .turbo/prova; il gioco cambia solo in `apply`, e `revert` lo riporta
// com'era senza bisogno della rete. Il diario (.turbo/diario.json) dice da dove si era partiti anche se il computer si spegne a metà.
// Solo moduli di Node: gira anche quando node_modules è a pezzi, e chi lo chiama può essere di una versione più vecchia del diario.
import { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync, rmdirSync, statSync, unlinkSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { uptime } from 'node:os';
import { run, runNpm, npmCommand } from './run.js';
import { gitIn, kindOf } from './git.js';
import { BRANCH, WORK, depsKey, nodeNeeded, nodeHere } from './source.js';
import { compareVersions, isVersion } from '../../shared/version.js';

/** Un guasto previsto: `text` è la frase per chi gioca, il resto va nel terminale. */
export class UpdateError extends Error {
  constructor(text, detail = '') { super(detail || text); this.text = text; }
}
const fail = (text, r) => { throw new UpdateError(text, r ? (r.err || r.out).trim().slice(0, 2000) : ''); };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const at = (root, ...p) => join(root, WORK, ...p);

export const PROBE_OK = 'prova riuscita';
const HOUR = 3600000;

// --- diario ----------------------------------------------------------------------------------------------------------

export function readJournal(root) {
  try {
    const j = JSON.parse(readFileSync(at(root, 'diario.json'), 'utf8'));
    return /^[0-9a-f]{40,64}$/.test(j.from) && (j.phase === 'prepare' || /^[0-9a-f]{40,64}$/.test(j.to)) ? j : null;
  } catch { return null; }
}
/** Il diario fa anche da lucchetto: con `fresh` lancia EEXIST se un altro processo ce l'ha già. */
function writeJournal(root, j, fresh = false) {
  mkdirSync(at(root), { recursive: true });
  const text = JSON.stringify({ v: 1, ...j, pid: process.pid, at: Date.now() });
  if (fresh) { writeFileSync(at(root, 'diario.json'), text, { flag: 'wx' }); return; }
  writeFileSync(at(root, 'diario.nuovo'), text);
  renameSync(at(root, 'diario.nuovo'), at(root, 'diario.json'));
}
const dropJournal = (root) => { try { unlinkSync(at(root, 'diario.json')); } catch { /* già via */ } };

/** Chi ha scritto il diario è ancora al lavoro? Dopo un riavvio del computer il numero di processo non vuol dire più nulla. */
function alive(j) {
  if (j.pid === process.pid || j.at < Date.now() - uptime() * 1000 || j.at < Date.now() - HOUR) return false;
  try { process.kill(j.pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
export const busyElsewhere = (root) => { const j = readJournal(root); return !!j && alive(j); };

/** Prende il lucchetto per tutta la durata dell'aggiornamento. */
export function begin(root, from) {
  if (busyElsewhere(root)) throw new UpdateError('Il gioco è acceso anche in un\'altra finestra, che si sta già aggiornando.');
  dropJournal(root);
  try { writeJournal(root, { from, phase: 'prepare' }, true); } catch (e) { throw new UpdateError('Non riesco a scrivere nella cartella del gioco.', e.message); }
}

// --- cartelle --------------------------------------------------------------------------------------------------------

/** Su Windows un antivirus può tenere occupata una cartella per qualche istante. */
async function move(from, to) {
  for (let i = 0; ; i++) {
    try { renameSync(from, to); return; } catch (e) {
      if (i >= 20 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      await sleep(100);
    }
  }
}
const wipe = (path) => rm(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
/** Via ciò che serve solo durante un aggiornamento. Le scelte e i file messi in salvo restano. */
export const tidy = (root) => Promise.all(['prova', 'indice', 'moduli-prima', 'moduli-scarto'].map((f) => wipe(at(root, f))));

const readJson = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; } };
const depsIn = (dir, lock = readJson(join(dir, 'package-lock.json'))) => depsKey(readJson(join(dir, 'package.json')), lock);
/** Mette un file in .turbo/in-salvo e lo toglie da dov'era: `folder` raccoglie quelli della stessa volta. */
function setAside(root, folder, path) {
  const to = at(root, 'in-salvo', folder, path);
  mkdirSync(dirname(to), { recursive: true });
  renameSync(join(root, path), to);
}

// --- preparazione: il gioco non cambia -------------------------------------------------------------------------------

/** Scarica e prepara a parte. → {from, to, version, modules}. `step(nome)` racconta, `signal` interrompe. */
export async function prepare(root, source, { git = gitIn(root), npm = npmCommand(), step = () => {}, signal, from }) {
  const stage = at(root, 'prova'), ask = (args, opts) => git(args, { signal, ...opts });
  await tidy(root);
  step('download');
  const got = await ask(['fetch', '--no-tags', '--quiet', source.repo, `refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}`], { ms: 180000 });
  if (/rejected|non-fast-forward/.test(got.err)) fail('La versione pubblicata non continua quella che hai: va aggiornata a mano.', got);
  if (got.code) fail('Non riesco a scaricare la versione nuova. Controlla la connessione e riprova.', got);
  const to = (await ask(['rev-parse', '--verify', `refs/remotes/origin/${BRANCH}^{commit}`])).out.trim();
  if (!/^[0-9a-f]{40,64}$/.test(to)) fail('La versione scaricata non si legge.');
  if ((await ask(['merge-base', '--is-ancestor', from, to])).code) fail('Questa copia contiene modifiche che la versione pubblicata non ha: va aggiornata a mano.');
  let pkg = null;
  try { pkg = JSON.parse((await ask(['show', `${to}:package.json`], { keep: 1e6 })).out); } catch { /* sotto */ }
  if (pkg?.name !== source.name || !isVersion(pkg.version)) fail('La versione scaricata non si legge.');
  if (compareVersions(pkg.version, source.version) <= 0) fail('Non c\'è ancora una versione più nuova da scaricare: riprova tra qualche minuto.');
  if (nodeNeeded(pkg) > nodeHere()) fail(`La versione ${pkg.version} chiede Node.js ${nodeNeeded(pkg)} o più recente: qui c'è il ${nodeHere()}.`);

  // I file escono in una cartella a parte con un indice a parte: né il ramo né la copia in uso se ne accorgono.
  const env = { GIT_INDEX_FILE: at(root, 'indice') };
  mkdirSync(stage, { recursive: true });
  let r = await ask(['read-tree', to], { env });
  if (!r.code) r = await ask(['checkout-index', '-a', '-f', '-q', `--prefix=${WORK}/prova/`], { env, ms: 120000 });
  if (r.code) fail('Non riesco a preparare la versione nuova: forse il disco è pieno.', r);

  let lock = null;   // quello pubblicato con la versione di adesso, non come npm lo ha riscritto qui
  try { lock = JSON.parse((await ask(['show', `${from}:package-lock.json`], { keep: 5e6 })).out); } catch { /* non c'era */ }
  const modules = depsIn(root, lock) !== depsIn(stage);
  if (modules) {
    if (kindOf(join(root, 'node_modules')) === 'link') fail('Le dipendenze sono un collegamento a un\'altra cartella: questa versione va installata a mano.');
    step('modules');
    // Niente script dei pacchetti: ciò che arriva da terzi si scarica, non si esegue.
    r = await runNpm(npm, ['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--no-update-notifier', '--loglevel=error'], { cwd: stage, ms: 600000, signal });
    if (r.missing || r.code === 127) fail('Manca npm su questo computer: serve per le dipendenze della versione nuova.', r);
    if (r.code) fail('Non riesco a scaricare le dipendenze. Controlla la connessione e riprova.', r);
  }

  step('test');
  // Senza dipendenze sue, la prova usa quelle del gioco: Node le cerca risalendo le cartelle.
  r = await run(process.execPath, [join(stage, 'server/index.js'), '--prova'], { cwd: stage, ms: 60000, signal });
  if (r.code || !r.out.includes(PROBE_OK)) fail(`La versione ${pkg.version} qui non parte: resta quella di adesso.`, r);
  return { from, to, version: pkg.version, modules };
}

// --- applicazione ----------------------------------------------------------------------------------------------------

/** Differenze tra due versioni: [{path, before, after}], impronte vuote se il file non c'è. */
async function changes(git, from, to) {
  const r = await git(['diff', '--raw', '--no-renames', '--no-abbrev', '-z', from, to], { keep: 5e7 });
  if (r.code) throw new Error(r.err);
  const parts = r.out.split('\0'), list = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [oldMode, mode, before, after] = parts[i].slice(1).split(' ');
    list.push({ path: parts[i + 1], before: /^0+$/.test(before) ? '' : before, after: /^0+$/.test(after) ? '' : after, chmod: oldMode !== mode });
  }
  return list;
}

/** Impronte dei file di `list` come sono adesso su disco: Map percorso → impronta, senza quelli che non ci sono. */
async function hashes(root, git, list) {
  const here = list.filter((c) => kindOf(join(root, c.path)) === 'file');
  const r = here.length ? await git(['hash-object', '--stdin-paths'], { input: `${here.map((c) => c.path).join('\n')}\n`, keep: 5e7 }) : { code: 0, out: '' };
  if (r.code) throw new Error(r.err);
  return new Map(r.out.trim().split('\n').map((h, i) => [here[i]?.path, h]));
}

/** Porta il gioco alla versione preparata. Se lancia, il gioco è già tornato com'era. */
export async function apply(root, plan, { git = gitIn(root) } = {}) {
  const list = await changes(git, plan.from, plan.to), now = await hashes(root, git, list);
  const inTheWay = list.find((c) => !c.before && kindOf(join(root, c.path)));
  // `git status` tace sui file segnati «assume-unchanged» o «skip-worktree»: qui si guarda il contenuto, prima di toccare qualcosa.
  const mine = list.find((c) => c.before && c.path !== 'package-lock.json' && kindOf(join(root, c.path)) !== 'link' && now.get(c.path) !== c.before);
  if (mine) fail(`Il file «${mine.path}» non è più quello del gioco: mettine da parte una copia, rimetti l'originale e riprova.`);
  if (inTheWay) fail(`Nella cartella c'è già un file «${inTheWay.path}» che la versione nuova vuole creare: spostalo e riprova.`);
  const modules = join(root, 'node_modules'), j = { ...plan, had: !!kindOf(modules), phase: 'apply' };
  writeJournal(root, j);
  try {
    if ((await git(['diff', '--quiet', '--', 'package-lock.json'])).code === 1) {
      setAside(root, String(Date.now()), 'package-lock.json');
      await git(['checkout', '--quiet', '--', 'package-lock.json']);
    }
    // Al riparo dal Ctrl+C: dura un attimo, e a metà lascerebbe file di due versioni.
    const r = await git(['merge', '--ff-only', '--no-stat', '--quiet', plan.to], { ms: 120000, alone: true });
    if (r.code) throw new Error(r.err || r.out);
    if (plan.modules) {
      if (j.had) await move(modules, at(root, 'moduli-prima'));
      await move(at(root, 'prova', 'node_modules'), modules);
    }
    writeJournal(root, { ...j, phase: 'applied' });
  } catch (e) {
    await revert(root, j, { git });
    throw new UpdateError('Non riesco a sostituire i file: è rimasta la versione di prima.', e.message);
  }
}

/** La versione nuova è partita: quella vecchia non serve più. */
export async function settle(root) { dropJournal(root); await tidy(root); }

/** Chiude senza aver toccato il gioco. */
export const giveUp = settle;

// --- ritorno ---------------------------------------------------------------------------------------------------------

/** Un git ucciso a metà lascia i suoi lucchetti: si tolgono solo quelli nati durante l'aggiornamento e fermi da un po'. */
function dropStaleLocks(root, since) {
  for (const f of ['index.lock', 'HEAD.lock', 'ORIG_HEAD.lock', `refs/heads/${BRANCH}.lock`]) {
    const p = join(root, '.git', f);
    try { const t = statSync(p).mtimeMs; if (t >= since - 2000 && t < Date.now() - 1000) unlinkSync(p); } catch { /* non c'è */ }
  }
}

/**
 * Riporta file, ramo e dipendenze a `j.from`. Tocca solo i file che l'aggiornamento cambia; se uno non è né della versione vecchia né di quella
 * nuova (scritto a metà, o modificato da qualcuno nel frattempo) ne mette prima una copia in .turbo/in-salvo. Si può ripetere.
 */
export async function revert(root, j, { git = gitIn(root) } = {}) {
  dropStaleLocks(root, j.at ?? 0);
  const list = await changes(git, j.from, j.to), now = await hashes(root, git, list), keepAside = [];
  for (const c of list) if (now.has(c.path) && now.get(c.path) !== c.before && now.get(c.path) !== c.after) keepAside.push(c.path);
  for (const p of keepAside) setAside(root, String(j.at ?? 0), p);

  let r;
  for (let i = 0; i < 8; i++) {   // ramo e indice; i file si rimettono uno per uno
    r = await git(['reset', '--quiet', '--mixed', j.from], { alone: true });
    if (!r.code || !/\.lock/.test(r.err)) break;
    await sleep(400);
    dropStaleLocks(root, j.at ?? 0);
  }
  const back = list.filter((c) => c.before && (c.chmod || now.get(c.path) !== c.before)).map((c) => c.path);
  if (back.length) r = await git(['checkout-index', '-f', '-z', '--stdin'], { input: `${back.join('\0')}\0`, alone: true });
  if (r.code && back.length) throw new Error(r.err);
  for (const c of list) {
    if (c.before) continue;
    try { unlinkSync(join(root, c.path)); } catch { continue; }
    try { for (let d = dirname(c.path); d !== '.'; d = dirname(d)) rmdirSync(join(root, d)); } catch { /* non è vuota */ }
  }
  await git(['update-index', '-q', '--refresh']);
  const head = (await git(['rev-parse', 'HEAD'])).out.trim();
  if (head !== j.from) throw new Error(`il ramo è rimasto a ${head}`);

  const modules = join(root, 'node_modules'), old = at(root, 'moduli-prima');
  if (j.modules && existsSync(old)) {
    await wipe(at(root, 'moduli-scarto'));
    if (kindOf(modules)) await move(modules, at(root, 'moduli-scarto'));
    await move(old, modules);
  }
  dropJournal(root);
  await tidy(root);
}

/**
 * All'avvio: rimette a posto ciò che un aggiornamento interrotto ha lasciato. → null se non c'era nulla da fare, 'verify' se i file sono quelli
 * nuovi e resta da vedere se partono, 'reverted' se si è tornati indietro.
 */
export async function recover(root) {
  let j = readJournal(root);
  for (let i = 0; j?.phase === 'apply' && alive(j) && i < 60; i++) { await sleep(250); j = readJournal(root); }  // un'altra finestra sta scrivendo i file
  if (!j) { if (kindOf(at(root)) === 'dir') await tidy(root); return null; }
  if (alive(j)) return null;
  if (j.phase === 'applied') return 'verify';
  if (j.phase === 'apply') { await revert(root, j); return 'reverted'; }
  await settle(root);
  return null;
}
