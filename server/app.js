// Il server del gioco come oggetto: file statici e WebSocket sulla stessa porta. index.js lo avvia, i test lo montano a mano.
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { createStatic } from './static.js';
import { Room } from './room.js';
import { Connection } from './connection.js';
import { findAddresses } from './addresses.js';
import { WS_PATH, LIMITS } from '../shared/net/protocol.js';

const BEAT_MS = 1000, PING_PUBLISH = 2;

/** `sim`: {createRace}. */
export function createGameServer({ root, sim, log, times }) {
  const serve = createStatic(root);
  const server = http.createServer((req, res) => { serve(req, res).catch(() => res.destroy()); });
  server.headersTimeout = 10000;
  server.requestTimeout = 15000;
  const room = new Room({ sim, log, times, addresses: findAddresses, port: () => server.address()?.port ?? 0 });
  const conns = new Set();
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.json, perMessageDeflate: false, clientTracking: false });

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const { origin, host } = req.headers;
    let same = true;
    // Un sito qualunque aperto nel browser di un giocatore non deve poter entrare nella stanza al posto suo.
    if (origin) { try { same = new URL(origin).host === host; } catch { same = false; } }
    const refuse = req.url.split('?')[0] !== WS_PATH ? '404 Not Found' : !same ? '403 Forbidden' : conns.size >= LIMITS.clients + 8 ? '503 Service Unavailable' : '';
    if (refuse) { socket.end(`HTTP/1.1 ${refuse}\r\nConnection: close\r\n\r\n`); return; }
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
