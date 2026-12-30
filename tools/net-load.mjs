#!/usr/bin/env node
// Prova di carico: avvia il server vero in un processo suo e ci fa correre N client completi.
// uso: node tools/net-load.mjs [--clients 12] [--seconds 20] [--port 4312] [--track prato]
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHARACTERS } from '../shared/constants.js';
import { createTestClient } from '../test/net/client.js';
import { sleep, until } from '../test/net/helpers.js';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const N = +arg('clients', 12), SECS = +arg('seconds', 20), PORT = +arg('port', 4312), track = arg('track', 'prato');
const root = fileURLToPath(new URL('../', import.meta.url));
const server = spawn(process.execPath, [...process.execArgv, `${root}server/index.js`, '--port', String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
let out = '';
server.stdout.on('data', (d) => { out += d; });
// Tempo di processore del server, in secondi (solo Linux: altrove la riga manca).
const cpu = () => { try { const f = readFileSync(`/proc/${server.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+f[11] + +f[12]) / 100; } catch { return NaN; } };
const rss = () => { try { return +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${server.pid}/status`, 'utf8'))[1] / 1024; } catch { return NaN; } };

let code = 0;
try {
  await until(() => /Ctrl\+C/.test(out), 8000, 'avvio del server');
  const cs = [];
  for (let i = 0; i < N; i++) cs.push(await createTestClient(PORT, { name: `Carico ${i}`, char: CHARACTERS[i % CHARACTERS.length].id }).join());
  cs[0].send({ t: 'settings', s: { track, fill: 12 } });
  await sleep(300);
  cs[0].send({ t: 'start', force: true });
  await until(() => cs.every((c) => c.session?.driving), 30000, 'tutti alla guida');
  await until(() => cs[0].session.race.phase === 'racing', 8000, 'verde');
  const b0 = cs.map((c) => c.bytesIn), f0 = cs.map((c) => c.frames), c0 = cpu(), t0 = performance.now(), k0 = cs[0].session.remote.latest.tick;
  await sleep(SECS * 1000);
  const s = (performance.now() - t0) / 1000, used = cpu() - c0;
  const rate = cs.map((c, i) => (c.bytesIn - b0[i]) / s), hz = cs.map((c, i) => (c.frames - f0[i]) / s);
  const errs = cs.map((c) => c.session.predictor.stats.sum / c.session.predictor.stats.n);
  console.log(`${N} client, ${SECS} s su ${track}`);
  console.log(`  server: ${(used / s * 100).toFixed(1)}% di un processore, ${rss().toFixed(0)} MB, ${((cs[0].session.remote.latest.tick - k0) / s).toFixed(1)} tick/s`);
  console.log(`  per client: ${(rate.reduce((a, b) => a + b) / N / 1024).toFixed(1)} KiB/s (max ${(Math.max(...rate) / 1024).toFixed(1)}), ${(hz.reduce((a, b) => a + b) / N).toFixed(1)} istantanee/s; in uscita dal server ${(rate.reduce((a, b) => a + b) / 1024).toFixed(0)} KiB/s`);
  console.log(`  errore di previsione medio ${(errs.reduce((a, b) => a + b) / N).toFixed(2)} unità, al peggio ${Math.max(...cs.map((c) => c.session.predictor.stats.max)).toFixed(1)}`);
  if (Math.min(...hz) < 27) { console.log('  ATTENZIONE: qualche client riceve meno di 27 istantanee al secondo'); code = 1; }
  for (const c of cs) c.stop();
} catch (e) { console.error(e.message); code = 1; }
server.kill('SIGTERM');
await new Promise((ok) => server.on('exit', ok));
console.log(out.split('\n').slice(0, 9).join('\n'));
process.exit(code);
