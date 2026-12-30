// Il ponte: chi gioca resta sulla propria pagina, con account e tempi suoi, e il suo server passa i messaggi alla lobby di un altro computer.
// Non legge niente di ciò che passa. Contratto: docs/CONTRATTI.md, sezione 29.
import { lookup } from 'node:dns/promises';
import { isIPv4 } from 'node:net';
import { WebSocket, WebSocketServer } from 'ws';
import { parseAddress } from '../../shared/net/address.js';
import { CLOSE, LIMITS, WS_PATH } from '../../shared/net/protocol.js';

const OPEN_MS = 4000, STATE_BYTES = 1 << 20, HIGH = 1 << 20, LOW = 1 << 17, MAX_LINKS = LIMITS.clients + 8, MAX_FROM = 6, IDLE_MS = 30000;
export const VIA = 'x-turbo-via';

/** Reti private, e la fascia di Tailscale: da lì può venire la lobby di qualcuno che si conosce. */
export const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip);
const passable = (code) => code === 1000 || (code >= 3000 && code <= 4999);

/** `known(host, port)`: un gioco trovato in rete. `isSelf(host, port)`: è questo stesso server. `isHere(host)`: è questo computer. */
export function createBridge({ known, isSelf, isHere = () => false, resolve = async (name) => (await lookup(name, { family: 4 })).address, times = {} }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.signal, perMessageDeflate: false, clientTracking: false, autoPong: false });
  const links = new Set();

  /** → l'indirizzo numerico a cui collegarsi, o ''. Chi gioca su questo computer va dove potrebbe andare comunque; gli altri solo in rete locale. */
  async function target({ host, port }, own) {
    let ip = host;
    if (!isIPv4(host)) try { ip = await resolve(host); } catch { return ''; }
    if (isSelf(ip, port)) return '';
    // Le altre porte di questo computer restano di chi ci sta seduto, a meno che non ci sia un altro gioco.
    return own || known(ip, port) || (isPrivate(ip) && !isHere(ip)) ? ip : '';
  }

  const from = (req) => [...links].filter((l) => l.from === req.socket.remoteAddress).length;
  const room = (req) => links.size < MAX_LINKS && from(req) < MAX_FROM;
  function join(near, ip, port, who) {
    const far = new WebSocket(`ws://${ip}:${port}${WS_PATH}`, { headers: { [VIA]: '1' }, perMessageDeflate: false, maxPayload: STATE_BYTES, autoPong: false, handshakeTimeout: times.open ?? OPEN_MS, followRedirects: false });
    const link = { near, far, from: who };
    let up = false;
    links.add(link);
    // Una lobby vera manda un battito ogni pochi secondi: un filo muto occupa solo il posto.
    let heard = performance.now();
    const idle = setInterval(() => { if (performance.now() - heard > (times.idle ?? IDLE_MS)) { near.terminate(); far.terminate(); } }, (times.idle ?? IDLE_MS) / 4);
    idle.unref();
    near.pause();
    // I battiti passano da una parte all'altra: così la lobby misura la latenza vera, e si accorge di chi non c'è più.
    const pass = (from, to) => {
      from.on('message', (data, binary) => {
        heard = performance.now();
        if (to.readyState !== 1) return;
        to.send(data, { binary });
        if (to.bufferedAmount > HIGH && !from.isPaused) { from.pause(); const wait = setInterval(() => { if (to.bufferedAmount < LOW || to.readyState !== 1) { clearInterval(wait); from.resume(); } }, 20); }
      });
      from.on('ping', (d) => { heard = performance.now(); if (to.readyState === 1) to.ping(d); });
      from.on('pong', (d) => { heard = performance.now(); if (to.readyState === 1) to.pong(d); });
      from.on('error', () => {});      // seguirà sempre 'close'
    };
    pass(near, far); pass(far, near);
    far.on('open', () => { far._socket?.setNoDelay(true); up = true; near.resume(); });
    far.on('close', (code, why) => {
      links.delete(link); clearInterval(idle);
      if (near.readyState > 1) return;
      near.resume();                   // da fermo non leggerebbe la risposta alla chiusura
      if (!up) near.close(CLOSE.UNREACHED);
      else if (passable(code)) near.close(code, why);
      else near.terminate();
      setTimeout(() => near.terminate(), 2000).unref();
    });
    near.on('close', (code, why) => { if (passable(code) && far.readyState === 1) { far.close(code, why); setTimeout(() => far.terminate(), 2000).unref(); } else far.terminate(); });
  }

  return {
    get size() { return links.size; },
    /** `own`: chi lo chiede sta su questo computer. */
    async upgrade(req, socket, head, own) {
      const a = parseAddress(new URL(req.url, 'http://x').searchParams.get('a') ?? ''), ip = a && room(req) ? await target(a, own) : '';
      if (socket.destroyed) return;
      wss.handleUpgrade(req, socket, head, (near) => {
        socket.setNoDelay(true);
        if (ip && room(req)) { join(near, ip, a.port, req.socket.remoteAddress); return; }
        near.on('error', () => {});
        near.close(CLOSE.UNREACHED);
        setTimeout(() => near.terminate(), 2000).unref();
      });
    },
    close() { for (const { near, far } of links) { near.close(CLOSE.HOME); far.terminate(); } },
  };
}
