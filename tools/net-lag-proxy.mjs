#!/usr/bin/env node
// Rete cattiva a comando: un proxy TCP davanti al server che ritarda, fa ballare e "perde" i pacchetti.
// uso: node tools/net-lag-proxy.mjs [--listen 4311] [--target PORT] [--delay 40] [--jitter 15] [--loss 2] [--rto 200]
//   delay   ms per direzione · jitter  variazione casuale in ms · loss  % di blocchi persi · rto  ms prima della ritrasmissione
// Il WebSocket viaggia su TCP: un pacchetto perso non sparisce, ferma tutto ciò che segue finché non è ritrasmesso. Qui è uguale.
import net from 'node:net';
import { PORT } from '../shared/constants.js';

export function createLagProxy({ target, host = '127.0.0.1', delay = 0, jitter = 0, loss = 0, rto = 200, random = Math.random }) {
  const opts = { delay, jitter, loss, rto };
  const sockets = new Set();
  const stats = { chunks: 0, lost: 0, bytes: [0, 0] };

  function pipe(from, to, dir) {
    let ready = 0; // l'ordine si conserva: nessun blocco esce prima di quello che lo precede
    const queue = []; // {data, at}: una fila sola con un timer solo, perché due timer con la stessa scadenza possono scambiarsi
    const flush = () => {
      while (queue.length && queue[0].at <= performance.now()) { const { data } = queue.shift(); if (!to.destroyed) to.write(data); }
      if (queue.length) setTimeout(flush, Math.max(1, queue[0].at - performance.now()));
    };
    from.on('data', (data) => {
      stats.chunks++; stats.bytes[dir] += data.length;
      let wait = opts.delay + (random() * 2 - 1) * opts.jitter;
      if (random() * 100 < opts.loss) { stats.lost++; wait += opts.rto; }
      const at = Math.max(performance.now() + Math.max(0, wait), ready);
      ready = at;
      queue.push({ data, at });
      if (queue.length === 1) setTimeout(flush, Math.max(1, at - performance.now()));
    });
    const end = () => setTimeout(() => to.destroy(), Math.max(0, ready - performance.now()) + 10);
    from.on('close', end); from.on('error', () => {});
  }
  const server = net.createServer((a) => {
    const b = net.connect(target, host);
    a.setNoDelay(true); b.setNoDelay(true);
    sockets.add(a).add(b);
    for (const s of [a, b]) s.on('close', () => sockets.delete(s));
    pipe(a, b, 0); pipe(b, a, 1);
  });
  return {
    opts, stats,
    listen: (port = 0) => new Promise((ok, ko) => { server.once('error', ko); server.listen(port, '127.0.0.1', () => ok(server.address().port)); }),
    /** Taglia tutti i collegamenti, come un cavo staccato. */
    cut() { for (const s of sockets) s.destroy(); },
    close() { this.cut(); return new Promise((ok) => server.close(() => ok())); },
  };
}

if (process.argv[1]?.endsWith('net-lag-proxy.mjs')) {
  const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : Number(process.argv[i + 1]); };
  const p = createLagProxy({ target: arg('target', PORT), delay: arg('delay', 40), jitter: arg('jitter', 15), loss: arg('loss', 2), rto: arg('rto', 200) });
  p.listen(arg('listen', 4311)).then(
    (port) => console.log(`http://127.0.0.1:${port} → ${arg('target', PORT)}: ${p.opts.delay} ± ${p.opts.jitter} ms per direzione, ${p.opts.loss}% di perdita`),
    (e) => { console.error(e.message); process.exit(1); },
  );
}
