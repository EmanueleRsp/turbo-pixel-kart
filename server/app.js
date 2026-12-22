// Il server del gioco come oggetto: file statici e WebSocket sulla stessa porta. index.js lo avvia, i test lo montano a mano.
import http from 'node:http';
import { isIP } from 'node:net';
import { hostname } from 'node:os';
import { WebSocketServer } from 'ws';
import { createStatic } from './static.js';
import { Room } from './room.js';
import { Connection } from './connection.js';
import { findAddresses } from './addresses.js';
import { WS_PATH, LIMITS } from '../shared/net/protocol.js';

const BEAT_MS = 1000, PING_PUBLISH = 2;
const MAX_SOCKETS = 512, MAX_PER_ADDRESS = 96; // un browser ne apre una decina: chi va oltre sta solo occupando il server

/**
 * Il gioco si apre da localhost, da un indirizzo IP o dal nome di questo computer. Un dominio qualunque nell'intestazione Host
 * è un sito esterno che ha fatto puntare il proprio nome alla rete locale (DNS rebinding): resta fuori.
 */
export function trustedHost(host = '') {
  const name = host.replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase(), own = hostname().toLowerCase().replace(/\.local$/, '');
  return isIP(name) !== 0 || name === 'localhost' || name === own || name === `${own}.local`;
}

/** `sim`: {createRace}. */
export function createGameServer({ root, sim, log, times }) {
  const serve = createStatic(root);
  const server = http.createServer((req, res) => {
    if (!trustedHost(req.headers.host)) { res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8', connection: 'close' }).end('Apri il gioco dall\'indirizzo mostrato nel terminale del server.'); return; }
    serve(req, res).catch(() => res.destroy());
  });
  server.headersTimeout = 10000;
  server.requestTimeout = 15000;
  server.timeout = 30000; // chi non legge la risposta; i WebSocket hanno il loro battito
  server.maxConnections = MAX_SOCKETS;
  const sockets = new Map(); // indirizzo → collegamenti aperti
  server.on('connection', (socket) => {
    const from = socket.remoteAddress, n = (sockets.get(from) || 0) + 1;
    sockets.set(from, n);
    socket.on('close', () => { const left = sockets.get(from) - 1; if (left) sockets.set(from, left); else sockets.delete(from); });
    if (n > MAX_PER_ADDRESS) socket.destroy();
  });
  const room = new Room({ sim, log, times, addresses: findAddresses, port: () => server.address()?.port ?? 0 });
  const conns = new Set();
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.json, perMessageDeflate: false, clientTracking: false });

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const { origin, host } = req.headers;
    let same = trustedHost(host);
    // Un sito qualunque aperto nel browser di un giocatore non deve poter entrare nella stanza al posto suo.
    if (origin) { try { same &&= new URL(origin).host === host; } catch { same = false; } }
    const refuse = req.url.split('?')[0] !== WS_PATH ? '404 Not Found' : !same ? '403 Forbidden' : conns.size >= LIMITS.clients + 8 ? '503 Service Unavailable' : '';
    if (refuse) { socket.end(`HTTP/1.1 ${refuse}\r\nConnection: close\r\n\r\n`, () => socket.destroy()); return; } // senza aspettare che chiuda l'altro
    wss.handleUpgrade(req, socket, head, (ws) => {
      socket.setNoDelay(true);
      const c = new Connection(ws, room);
      conns.add(c);
      ws.on('close', () => conns.delete(c));
    });
  });

  let beats = 0;
  const beat = setInterval(() => {
    for (const c of conns) c.beat();
    if (++beats % PING_PUBLISH === 0 && conns.size) room.publish();
  }, BEAT_MS);

  return {
    server, room, conns,
    listen: (port, host = '0.0.0.0') => new Promise((ok, ko) => {
      server.once('error', ko);
      server.listen(port, host, () => { server.off('error', ko); ok(server.address().port); });
    }),
    close: () => new Promise((ok) => {
      clearInterval(beat);
      room.close();
      server.close(() => ok());
      // I client ricevono il codice di chiusura; chi non chiude viene tagliato.
      setTimeout(() => { for (const c of conns) c.ws.terminate(); server.closeAllConnections(); }, 300);
    }),
  };
}
