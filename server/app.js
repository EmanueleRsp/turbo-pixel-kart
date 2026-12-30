// Il server del gioco come oggetto: file statici e WebSocket sulla stessa porta. index.js lo avvia, i test lo montano a mano.
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import { isIP } from 'node:net';
import { hostname } from 'node:os';
import { WebSocketServer } from 'ws';
import { createStatic } from './static.js';
import { Room } from './room.js';
import { Connection } from './connection.js';
import { findAddresses } from './addresses.js';
import { addSecure } from './secure.js';
import { createBridge } from './lan/bridge.js';
import { createDiscovery } from './lan/discovery.js';
import { createHub } from './lan/hub.js';
import { bare, ownAddress, whoAsks } from './update/api.js';
import { BRIDGE_PATH, NET_PATH } from '../shared/net/lan.js';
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

/** Da dove può venire un collegamento: solo da una pagina di questo stesso server. Un sito qualunque aperto nel browser non deve poter entrare al posto di chi gioca. */
export function trustedOrigin(origin, host) { try { return new URL(origin).host === host; } catch { return false; } }

/**
 * `cert`: chiave e certificato in PEM; se c'è, la stessa porta risponde anche in https. `sim`: {createRace}. `api(req, res)`: true se ha risposto lei. `closed()`: per ora non si entra in stanza.
 * `lobby`: il nome di una lobby sempre aperta. `lan`: cerca gli altri giochi in rete (le opzioni di createDiscovery); null: solo questo. `work`: dove tenere ciò che va ricordato tra un avvio e l'altro.
 */
export function createGameServer({ root, sim, log, times, cert = null, api = () => false, closed = () => false, lobby = '', lan = null, work = null }) {
  const serve = createStatic(root);
  const server = http.createServer((req, res) => {
    if (!trustedHost(req.headers.host)) { res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8', connection: 'close' }).end('Apri il gioco dall\'indirizzo mostrato nel terminale del server.'); return; }
    if (hub.api(req, res) || api(req, res)) return;
    serve(req, res).catch(() => res.destroy());
  });
  server.headersTimeout = 10000;
  server.requestTimeout = 15000;
  server.timeout = 30000; // chi non legge la risposta; i WebSocket hanno il loro battito
  server.maxConnections = MAX_SOCKETS;
  if (cert) addSecure(server, cert);
  const sockets = new Map(); // indirizzo → collegamenti aperti
  const wires = new Set();   // tutti, anche quelli che non hanno ancora detto niente: chiudendo si tagliano
  server.on('connection', (socket) => {
    const from = socket.remoteAddress, n = (sockets.get(from) || 0) + 1;
    sockets.set(from, n); wires.add(socket);
    socket.on('close', () => { wires.delete(socket); const left = sockets.get(from) - 1; if (left) sockets.set(from, left); else sockets.delete(from); });
    if (n > MAX_PER_ADDRESS) socket.destroy();
  });
  const port = () => server.address()?.port ?? 0, id = randomBytes(4).toString('hex');
  const room = new Room({ sim, log, times, addresses: findAddresses, port, fixed: lobby });
  const hub = room.net = createHub({ id, room, port, root: work, log });
  const discovery = lan && createDiscovery({ id, port, stamp: hub.stamp, onPeer: hub.onPeer, onGone: hub.onGone, log, ...lan });
  if (discovery) hub.use(discovery);
  const here = (ip) => /^127\./.test(ip) || ownAddress(ip);
  const bridge = createBridge({ known: hub.known, isSelf: (ip, p) => p === port() && here(ip), isHere: here });
  const conns = new Set();
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.signal, perMessageDeflate: false, clientTracking: false });

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const { origin, host } = req.headers;
    const known = trustedHost(host) && (!origin || trustedOrigin(origin, host));   // fuori dal browser l'intestazione non c'è
    const path = req.url.split('?')[0], own = whoAsks(req) !== 'guest';
    const refuse = ![WS_PATH, NET_PATH, BRIDGE_PATH].includes(path) ? '404 Not Found' : !known ? '403 Forbidden' : closed() || (path === WS_PATH && conns.size >= LIMITS.clients + 16) ? '503 Service Unavailable' : '';
    if (refuse) { socket.end(`HTTP/1.1 ${refuse}\r\nConnection: close\r\n\r\n`, () => socket.destroy()); return; } // senza aspettare che chiuda l'altro
    if (path === NET_PATH) { hub.upgrade(req, socket, head, own); return; }
    if (path === BRIDGE_PATH) { bridge.upgrade(req, socket, head, own).catch(() => socket.destroy()); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      socket.setNoDelay(true);
      const c = new Connection(ws, room, { own, from: bare(req.socket.remoteAddress) });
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
    server, room, conns, hub, bridge,
    /** Qualcuno sta giocando in rete passando da qui. */
    get busy() { return conns.size > 0 || room.members.size > 0 || bridge.size > 0; },
    listen: (port, host = '0.0.0.0') => new Promise((ok, ko) => {
      server.once('error', ko);
      server.listen(port, host, () => { server.off('error', ko); discovery?.start(); ok(server.address().port); });
    }),
    /** `again`: riparte subito, per un aggiornamento. */
    close: ({ again = false } = {}) => new Promise((ok) => {
      clearInterval(beat);
      room.close({ again }); bridge.close(); const quiet = hub.close();
      server.close(() => quiet.then(ok));
      // I client ricevono il codice di chiusura; chi non chiude viene tagliato.
      setTimeout(() => { for (const c of conns) c.ws.terminate(); for (const s of wires) s.destroy(); }, 300);
    }),
  };
}
