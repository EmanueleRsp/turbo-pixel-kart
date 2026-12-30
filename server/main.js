// Il gioco acceso: pagina, stanza e aggiornamenti. Gira in un thread aperto da index.js, che per riavviarlo ne apre un altro:
// così i file si rileggono tutti e la finestra del terminale resta la stessa.
import { parentPort, workerData } from 'node:worker_threads';
import { createRace } from '../shared/sim/race.js';
import { createGameServer } from './app.js';
import { findAddresses, firewallHint } from './addresses.js';
import { ownCert } from './secure.js';
import { createUpdater } from './update/updater.js';
import { createApi } from './update/api.js';

/** `port`: quella voluta. `last`: esito dell'ultimo aggiornamento. `again`: è un riavvio. `probe`: solo una prova, su una porta qualunque. `lobby`: il nome di una lobby sempre aperta. */
const { root, title, port: wanted, last = null, again = false, probe = false, lobby = '' } = workerData;
const clock = () => new Date().toLocaleTimeString('it-IT');
const log = (t) => console.log(`  ${clock()}  ${t}`);

let port = 0, closing = null;
const updater = createUpdater({
  root, last, log, port: () => port,
  roomOpen: () => app.busy,
  restart: async (plan) => { await close({ again: true }); parentPort.postMessage({ t: 'restart', plan }); parentPort.close(); },
});
const app = createGameServer({ root, sim: { createRace }, log, cert: ownCert(root, { name: title, ips: Object.values(findAddresses()).flat() }), api: createApi(updater), closed: updater.busy, lobby, lan: probe ? null : {}, work: probe ? null : root });
const close = (how) => (closing ||= app.close(how));

parentPort.on('message', async (m) => {
  if (m.t !== 'stop') return;
  await updater.stop();
  await close();
  parentPort.postMessage({ t: 'stopped' });
});

async function listen() {
  for (let i = 0; ; i++) {
    try { return await app.listen(wanted, probe ? '127.0.0.1' : undefined); } catch (e) {
      // Dopo un riavvio la porta di prima può restare occupata per un momento.
      if (!again || e.code !== 'EADDRINUSE' || i >= 40) { parentPort.postMessage({ t: 'fail', code: e.code, message: e.message }); return null; }
      await new Promise((ok) => setTimeout(ok, 250));
    }
  }
}

const got = await listen();
if (got !== null) {
  port = got;
  if (probe) for (const path of ['/', '/shared/constants.js', '/api/version']) {
    const res = await fetch(`http://127.0.0.1:${port}${path}`);
    if (!res.ok || !(await res.text())) throw new Error(`${path} risponde ${res.status}`);
  }
  else {
    if (again) log(`Versione ${updater.version}, di nuovo su http://localhost:${port}`); else banner();
    updater.start();
  }
  parentPort.postMessage({ t: 'ready', port, version: updater.version });
}

function banner() {
  const { lan, tailscale } = findAddresses();
  const line = (label, ip) => console.log(`  ${label.padEnd(22)} http://${ip}:${port}`);
  console.log(`\n  ${title.toUpperCase()} ${updater.version}\n`);
  line('Da questo computer', 'localhost');
  if (lan.length) lan.forEach((ip, i) => line(i ? '' : 'Dagli altri in rete', ip));
  else console.log('  Nessuna rete locale trovata: per ora si gioca solo da questo computer.');
  tailscale.forEach((ip, i) => line(i ? '' : 'Con Tailscale', ip));
  if (lobby) console.log(`\n  La lobby «${lobby}» è sempre aperta: la trova chi ha il gioco acceso in questa rete.`);
  if (lan.length) console.log(`\n  ${firewallHint(port)}`);
  console.log('  Per spegnere: Ctrl+C\n');
}
