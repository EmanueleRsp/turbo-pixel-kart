#!/usr/bin/env node
// Avvio: npm start, oppure node server/index.js --port 5000 (o PORT=5000). Tiene acceso server/main.js e, dopo un aggiornamento, lo riapre
// coi file nuovi; se non parte rimette quelli di prima. Qui solo moduli di Node: deve partire anche con le dipendenze a pezzi.
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { PORT } from '../shared/constants.js';
import { LOBBY_NAME, cleanLobbyName } from '../shared/net/lan.js';
import { PROBE_OK, readJournal, recover, revert, settle } from './update/install.js';
import { readPackage } from './update/source.js';

const START_MS = 30000, TRIAL_MS = 4000; // entro quanto deve partire, e per quanto una versione appena messa resta in prova
const root = fileURLToPath(new URL('..', import.meta.url));
const title = readPackage(root).name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

function readPort(argv, env) {
  const i = argv.findIndex((a) => a === '--port' || a === '-p' || a.startsWith('--port='));
  const raw = i < 0 ? env.PORT : argv[i].includes('=') ? argv[i].split('=')[1] : argv[i + 1];
  if (raw === undefined || (i < 0 && raw === '')) return PORT;
  const n = Number(raw);
  return raw !== '' && Number.isInteger(n) && n >= 0 && n <= 65535 ? n : null;
}

/** `--lobby NOME`: una lobby sempre aperta, che si vede in rete anche vuota. → '' se non c'è, null se il nome non va. */
function readLobby(argv, env) {
  const i = argv.findIndex((a) => a === '--lobby' || a.startsWith('--lobby='));
  const raw = i < 0 ? env.LOBBY ?? '' : argv[i].includes('=') ? argv[i].slice(8) : argv[i + 1] ?? '';
  return i < 0 && !raw ? '' : cleanLobbyName(raw) || null;
}

const args = process.argv.slice(2), probe = args.includes('--prova'), lobby = readLobby(args, process.env);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Uso: npm start -- [--port NUMERO] [--lobby NOME]\nAvvia ${title}, da giocare anche in rete locale.\nCon --lobby c'è sempre una lobby aperta con quel nome, anche quando non gioca nessuno.`);
  process.exit(0);
}
let port = probe ? 0 : readPort(args, process.env);
if (port === null) {
  console.error('La porta deve essere un numero tra 0 e 65535. Esempio: npm start -- --port 5000');
  process.exit(1);
}

if (lobby === null) {
  console.error(`Dopo --lobby serve un nome, al massimo ${LOBBY_NAME} caratteri. Esempio: npm start -- --lobby "Sala Ufficio"`);
  process.exit(1);
}

let worker = null, closing = false;

/**
 * Apre il gioco. → {version}, oppure {error: {code, message}} se non parte. Dopo, se cade lui cade tutto; con `trial` invece i primi
 * secondi sono di prova: `held` dice poi se ha retto, null, oppure l'errore.
 */
function open({ last = null, again = false, trial = false } = {}) {
  return new Promise((ok) => {
    let up = false, next = null, timer = null, fell = null;
    const w = worker = new Worker(new URL('./main.js', import.meta.url), { workerData: { root, title, port, last, again, probe, lobby } });
    const lost = (error) => { if (up) return; up = true; clearTimeout(timer); w.removeAllListeners(); w.on('error', () => {}); w.terminate().then(() => ok({ error })); };
    timer = setTimeout(() => lost({ code: 'TIMEOUT', message: 'nessuna risposta dopo l\'avvio' }), START_MS);
    w.on('message', (m) => {
      if (m.t === 'fail') lost(m);
      else if (m.t === 'ready') { up = true; clearTimeout(timer); port = m.port; ok({ version: m.version, held: trial ? new Promise((end) => { fell = end; setTimeout(() => { fell = null; end(null); }, TRIAL_MS); }) : null }); }
      else if (m.t === 'restart') next = m.plan;
      else if (m.t === 'stopped') process.exit(0);
    });
    w.on('error', (e) => { if (!up) lost(e); else if (fell) fell(e); else { console.error(e); process.exit(1); } });
    w.on('exit', (code) => {
      if (!up) lost({ message: `chiuso con codice ${code}` });
      else if (next && !closing) verify(next.version);
      else if (fell && !closing) fell({ message: `chiuso con codice ${code}` });
      else process.exit(closing ? 0 : code || 1);
    });
  });
}

/** I file sono quelli della versione nuova: parte, e resta in piedi? Se no si torna indietro. */
async function verify(version, again = true) {
  const { to } = readJournal(root), r = await open({ last: { step: 'done', error: '' }, again, trial: true });
  r.error ||= await r.held;
  if (!r.error) { if (!closing && readJournal(root)?.to === to) await settle(root); return; }   // se no il diario è già di un altro aggiornamento
  if (r.error.code === 'EADDRINUSE') { giveUp(r.error); return; }   // non è colpa della versione: si riprova al prossimo avvio
  console.error(`  La versione ${version} non è partita: ${r.error.message}\n  Torno a quella di prima…`);
  try { await revert(root, readJournal(root)); } catch (e) {
    console.error(`  Non ci riesco: ${e.message}\n  Riavvia con npm start per riprovare.`);
    process.exit(1);
  }
  start({ last: { step: 'failed', error: `La versione ${version} non è partita: è rimasta quella di prima.` }, again });
}

async function start(how) {
  const r = await open(how);
  if (r.error) giveUp(r.error);
}
function giveUp(e) {
  if (e.code === 'EADDRINUSE') console.error(`La porta ${port} è già occupata: forse il gioco è già avviato in un'altra finestra.\nPer usarne un'altra: npm start -- --port ${port === 65535 ? PORT : port + 1}`);
  else if (e.code === 'EACCES') console.error(`Non ho il permesso di usare la porta ${port}: scegline una sopra 1024, per esempio npm start -- --port ${PORT}`);
  else if (e.code === 'ERR_MODULE_NOT_FOUND') console.error(`Mancano le dipendenze: npm install, poi di nuovo npm start.\n${e.message}`);
  else console.error(`Il server non parte: ${e.stack ?? e.message}`);
  process.exit(1);
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    if (closing) process.exit(1); // secondo Ctrl+C: subito
    closing = true;
    console.log('\n  Spengo il server…');
    worker?.postMessage({ t: 'stop' });
    if (!worker) process.exit(0);
  });
}

if (probe) {
  const r = await open();
  if (r.error) { console.error(r.error.stack ?? r.error.message); process.exit(1); }
  console.log(PROBE_OK);
  process.exit(0);
}
let left = null;
try { left = await recover(root); } catch (e) {
  console.error(`Un aggiornamento si è interrotto e non riesco a rimettere a posto i file: ${e.message}\nNella cartella del gioco: git status, poi git restore . e di nuovo npm start.`);
  process.exit(1);
}
if (left === 'reverted') console.log('\n  L\'ultimo aggiornamento si era interrotto: ho rimesso la versione di prima.');
if (left === 'verify') await verify(readJournal(root).version, false); else await start();
