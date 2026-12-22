#!/usr/bin/env node
// Avvio: npm start, oppure node server/index.js --port 5000 (o PORT=5000).
import { fileURLToPath } from 'node:url';
import { PORT } from '../shared/constants.js';
import { createRace } from '../shared/sim/race.js';
import { createGameServer } from './app.js';
import { findAddresses, firewallHint } from './addresses.js';

function readPort(argv, env) {
  const i = argv.findIndex((a) => a === '--port' || a === '-p' || a.startsWith('--port='));
  const raw = i < 0 ? env.PORT : argv[i].includes('=') ? argv[i].split('=')[1] : argv[i + 1];
  if (raw === undefined || (i < 0 && raw === '')) return PORT;
  const n = Number(raw);
  return raw !== '' && Number.isInteger(n) && n >= 0 && n <= 65535 ? n : null;
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('Uso: npm start -- [--port NUMERO]\nAvvia Turbo Pixel Kart e la stanza per giocare in rete locale.');
  process.exit(0);
}
const wanted = readPort(args, process.env);
if (wanted === null) {
  console.error('La porta deve essere un numero tra 0 e 65535. Esempio: npm start -- --port 5000');
  process.exit(1);
}

const clock = () => new Date().toLocaleTimeString('it-IT');
const app = createGameServer({
  root: fileURLToPath(new URL('..', import.meta.url)), sim: { createRace }, log: (t) => console.log(`  ${clock()}  ${t}`),
});

let port;
try { port = await app.listen(wanted); } catch (e) {
  if (e.code === 'EADDRINUSE') console.error(`La porta ${wanted} è già occupata: forse il gioco è già avviato in un'altra finestra.\nPer usarne un'altra: npm start -- --port ${wanted === 65535 ? 4242 : wanted + 1}`);
  else if (e.code === 'EACCES') console.error(`Non ho il permesso di usare la porta ${wanted}: scegline una sopra 1024, per esempio npm start -- --port 4242`);
  else console.error(`Il server non parte: ${e.message}`);
  process.exit(1);
}

const { lan, tailscale } = findAddresses();
const line = (label, ip) => console.log(`  ${label.padEnd(22)} http://${ip}:${port}`);
console.log('\n  TURBO PIXEL KART\n');
line('Da questo computer', 'localhost');
if (lan.length) lan.forEach((ip, i) => line(i ? '' : 'Dagli altri in rete', ip));
else console.log('  Nessuna rete locale trovata: per ora si gioca solo da questo computer.');
tailscale.forEach((ip, i) => line(i ? '' : 'Con Tailscale', ip));
if (lan.length) console.log(`\n  ${firewallHint(port)}`);
console.log('  Per spegnere: Ctrl+C\n');

let closing = false;
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    if (closing) process.exit(1); // secondo Ctrl+C: subito
    closing = true;
    console.log('\n  Spengo il server…');
    await app.close();
    process.exit(0);
  });
}
