// Il filo col server di questa pagina: gli dice chi c'è e che cosa sta facendo, e ne riceve lobby, persone e inviti della rete.
// Resta aperto in ogni schermata e si riprende da solo. Contratto: docs/CONTRATTI.md, sezione 29.
import { NET_PATH } from '/shared/net/lan.js';
import { GAME } from '/shared/constants.js';

const KEY = `turbo-${GAME}-kart:scheda`, RETRY = [500, 1500, 4000, 8000], CHECK = 0.4;
const NOBODY = Object.freeze({ on: false, id: '', you: '', own: false, lobbies: [], people: [], invites: [], home: null });

/** La stessa persona anche ricaricando la pagina; un'altra scheda è un altro posto. */
function tabKey() {
  const fresh = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
  try { const old = sessionStorage.getItem(KEY); if (/^[0-9a-f]{16}$/.test(old)) return old; sessionStorage.setItem(KEY, fresh); } catch { /* storage negato: vale finché la pagina è aperta */ }
  return fresh;
}

/** `me()` → {name, char, …aspetto, doing, at, visible}. */
export function createPresence({ me, url = null, Socket = globalThis.WebSocket, key = tabKey(), now = () => performance.now() }) {
  let ws = null, timer = null, tries = 0, told = '', wait = 0;
  const net = {
    lan: NOBODY,
    /** Collegato almeno una volta; e quante volte di fila non ci si è riusciti. */
    met: false, get misses() { return tries; }, get linked() { return ws?.readyState === 1; },
    start() { if (!ws && !timer) connect(); },
    stop() { clearTimeout(timer); timer = null; const old = ws; ws = null; if (old) { old.onclose = old.onmessage = old.onopen = null; old.close(); } },
    update(dt) { if ((wait -= dt) > 0) return; wait = CHECK; tell(); },
    refuse(pass) { net.lan = { ...net.lan, invites: net.lan.invites.filter((i) => i.pass !== pass) }; if (net.linked) ws.send(JSON.stringify({ t: 'refuse', pass })); },
    /** Quanto resta di un invito, in secondi. */
    left: (invite) => Math.max(0, Math.ceil((invite.until - now()) / 1000)),
  };
  function connect() {
    timer = null;
    const sock = ws = new Socket(url ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${NET_PATH}`);
    sock.onopen = () => { told = ''; tell(); };
    sock.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.t !== 'lan') return;
      net.met = true; tries = 0;
      const at = now();
      net.lan = { ...msg, invites: msg.invites.map((i) => ({ ...i, until: at + i.left * 1000 })) };
    };
    sock.onerror = () => {};     // seguirà sempre 'close'
    sock.onclose = () => { if (ws !== sock) return; ws = null; net.lan = { ...NOBODY, you: net.lan.you, id: net.lan.id }; timer = setTimeout(connect, RETRY[Math.min(tries++, RETRY.length - 1)]); };
  }
  function tell() {
    if (!net.linked) return;
    const text = JSON.stringify({ t: 'here', key, ...me() });
    if (text !== told) { told = text; ws.send(text); }
  }
  return net;
}
