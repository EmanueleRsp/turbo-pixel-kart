// I giochi accesi sulla stessa rete si trovano da soli: ognuno manda ogni pochi secondi un annuncio di una riga a tutta la sottorete. Dentro c'è solo
// come raggiungerlo; il resto lo si chiede a lui, all'indirizzo da cui l'annuncio è arrivato davvero.
import dgram from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { findAddresses } from '../addresses.js';
import { GAME } from '../../shared/constants.js';
import { PROTOCOL } from '../../shared/net/protocol.js';
import { isPrivate } from './bridge.js';
import { LAN_PORT } from '../../shared/net/lan.js';

const EVERY_MS = 3000, GONE_MS = 10000, REPLY_MS = 400, MAX_PEERS = 64, MAX_FROM = 4;
const LINE = /^TURBO ([a-z]{1,12}) (\d{1,4}) ([0-9a-f]{8}) (\d{1,5}) (\d{1,9}|-)( \?)?$/;

/** Gli indirizzi a cui si annuncia: quello di tutta la sottorete, per ogni rete locale. Una scheda che non ha vicini si salta. */
export function broadcasts(ifaces = networkInterfaces()) {
  const lan = new Set(findAddresses(ifaces).lan), out = new Set();
  for (const a of Object.values(ifaces).flat()) {
    if (!a || !lan.has(a.address) || !a.netmask || /^255\.255\.255\.25[45]$/.test(a.netmask)) continue;
    const mask = a.netmask.split('.').map(Number);
    out.add(a.address.split('.').map((n, i) => (Number(n) & mask[i]) | (~mask[i] & 255)).join('.'));
  }
  return [...out];
}
const near = (ip) => isPrivate(ip) || /^(127|169\.254)\./.test(ip);
export function parseLine(text) {
  const m = LINE.exec(text);
  return m && +m[4] > 0 && +m[4] < 65536 ? { game: m[1], v: +m[2], id: m[3], port: +m[4], stamp: m[5], asks: !!m[6] } : null;
}

/** `port()`: dove risponde questo gioco. `stamp()`: cambia quando c'è qualcosa di nuovo da chiedergli. `onPeer(peer, fresh)`, `onGone(peer)`. */
export function createDiscovery({ id, port, stamp, onPeer, onGone, log = () => {}, udp = LAN_PORT, targets = broadcasts, times = {} }) {
  const T = { every: EVERY_MS, gone: GONE_MS, reply: REPLY_MS, ...times }, peers = new Map();
  let sock = null, up = false, soon = null, beat = null, closed = false;

  function say(what, { asks = false } = {}, done) {
    const line = Buffer.from(`TURBO ${GAME} ${PROTOCOL} ${id} ${port()} ${what}${asks ? ' ?' : ''}`), to = up ? [...new Set([...targets(), ...[...peers.values()].map((p) => p.host)])] : [];     // chi si è già fatto sentire lo si avvisa anche di persona: l'annuncio a tutti può passare in un verso solo
    let left = to.length;
    if (!left) { done?.(); return; }
    for (const host of to) sock.send(line, udp, host, () => { if (!--left) done?.(); });    // una rete che non c'è più non è un errore
  }
  function lose(p) { if (peers.delete(p.id)) onGone(p); }
  function hear(buf, from) {
    const m = buf.length < 80 ? parseLine(buf.toString('latin1')) : null;
    if (!m || m.game !== GAME || m.id === id) return;
    const now = performance.now(), old = peers.get(m.id);
    if (old && old.host !== from.address && now - old.seen < T.every * 2) return;        // lo stesso computer da un'altra scheda, o qualcuno che si spaccia per lui
    if (m.stamp === '-') { if (old) lose(old); return; }
    // Si va a chiedere solo a computer della rete locale, e nessuno può riempire l'elenco da solo.
    if (!old && (!near(from.address) || peers.size >= MAX_PEERS || [...peers.values()].filter((p) => p.host === from.address).length >= MAX_FROM)) return;
    const p = old || { id: m.id, stamp: null }, fresh = p.stamp !== m.stamp || p.host !== from.address || p.port !== m.port;
    Object.assign(p, { host: from.address, port: m.port, v: m.v, stamp: m.stamp, seen: now });
    peers.set(p.id, p);
    onPeer(p, fresh);
    if (m.asks || !old) later();
  }
  function later() { soon ||= setTimeout(() => { soon = null; say(stamp()); }, T.reply * (0.3 + Math.random() * 0.7)); }
  function round() {
    say(stamp());
    const now = performance.now();
    for (const p of [...peers.values()]) if (now - p.seen > T.gone) lose(p);
  }

  return {
    peers,
    get on() { return up; },
    start: () => new Promise((ok) => {
      sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sock.on('message', hear);
      sock.on('error', (e) => { if (!up) { log(`Le altre lobby in rete non si vedranno (${e.code || e.message}): si entra con l'indirizzo.`); ok(false); } up = false; });
      sock.bind(udp, () => {
        if (closed) { ok(false); return; }
        up = true;
        sock.setBroadcast(true); sock.unref();
        beat = setInterval(round, T.every); beat.unref();
        say(stamp(), { asks: true });
        ok(true);
      });
    }),
    /** Qualcosa è cambiato: lo si dice subito, ma non più di qualche volta al secondo. */
    changed: later,
    close: () => new Promise((ok) => {
      closed = true;
      clearInterval(beat); clearTimeout(soon); soon = null;
      if (!sock) { ok(); return; }
      const end = () => { up = false; try { sock.close(() => ok()); } catch { ok(); } };
      if (!up) { end(); return; }
      const cut = setTimeout(end, 200);
      say('-', {}, () => { clearTimeout(cut); end(); });
    }),
  };
}
