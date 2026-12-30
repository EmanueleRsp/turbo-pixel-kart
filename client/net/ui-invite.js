// «Invita»: i giocatori in rete, chi può unirsi alla lobby, e il link per chi non ha il gioco aperto o entra dal telefono.
import { addressText } from '/shared/net/address.js';
import { ACCESS } from '/shared/net/lan.js';
import { C, board, chip, wrapText, fitText } from '../ui/kit.js';
import { drawQr, qrSide } from './ui-parts.js';
import { clockText, drawFace } from './ui-lobbies.js';
import { lobbyMark } from '../game/crossing.js';

/** La pagina è aperta sul computer dove gira il gioco. */
export const isLocal = (loc) => /^(localhost|127\.|\[::1\])/.test(loc.hostname);
/** Indirizzi da mostrare: quello con cui si è entrati, se non è «localhost», altrimenti quelli della rete locale. */
export function shareAddresses(server, loc) {
  const local = isLocal(loc), port = server?.port || Number(loc.port) || 80;
  const full = (ip) => (port === 80 ? ip : `${ip}:${port}`);
  const list = (server?.lan || []).map(full), first = local ? null : loc.host;
  const out = [...(first ? [first] : []), ...list.filter((a) => a !== first)];
  return { main: out[0] || null, other: out[1] || null, tailscale: server?.tailscale?.[0] && server.tailscale[0] !== loc.hostname ? full(server.tailscale[0]) : null };
}
/** `where`: l'indirizzo del computer che ospita, se non è questo. */
export const addressesOf = (server, where) => shareAddresses(server, where ? { hostname: where.host, host: addressText(where), port: where.port } : location);
/** Il link che porta dritti nella lobby. `pass`: il segreto che apre anche una lobby chiusa; ce l'ha solo l'host. `secure`: chi lo apre passa alla pagina protetta. */
export const lobbyUrl = (address, pass = '', secure = false) => `http://${address}/#${lobbyMark({ remote: null, pass, secure })}`;

/** Copia un testo; false se il browser non lo permette. Fuori da localhost il gioco è in http, dove gli appunti moderni non ci sono: resta il modo vecchio. */
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* si prova come una volta */ }
  const el = document.createElement('textarea');
  el.value = text; el.style.cssText = 'position:fixed;opacity:0;font-size:16px';
  document.body.appendChild(el); el.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { el.remove(); }
}

const NAMES = { aperta: 'Aperta', richiesta: 'Su richiesta', invito: 'Solo su invito' };
const HINTS = {
  aperta: 'Visibile in rete: chiunque può unirsi.', richiesta: 'Visibile in rete: per unirsi si invia una richiesta all\'host.', invito: 'Non visibile in rete: ci si unisce solo con un invito o con il link.',
};
export const accessName = (v) => NAMES[v] ?? NAMES.aperta;
export const nextAccess = (v, d) => ACCESS[(ACCESS.indexOf(v) + d + ACCESS.length) % ACCESS.length];

const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });
const DOES = { menu: 'Nel menu', lobby: 'In un\'altra lobby', gara: 'In gara' };
const PASS = 16;     // caratteri del segreto nel link
const L = { x: 8, y: 32, w: 262, h: 184 }, ROWS = 4;

/** Chi si può invitare: i giocatori in rete che non sono già qui. */
export const guestsOf = (lan, room) => lan.people.filter((p) => !room.members.some((m) => m.on && m.pid === p.pid)).sort((a, b) => a.name.localeCompare(b.name));

/** `o`: {room, host, lan, server, where, link, special, page, left(sec)} */
export function drawInvitePage(ctx, art, chrome, nav, o) {
  const { room, host, lan } = o, guests = guestsOf(lan, room), pages = Math.max(1, Math.ceil(guests.length / ROWS)), page = Math.min(o.page, pages - 1), can = host || room.access === 'aperta';
  board(ctx, L.x, L.y, L.w, L.h, { accent: C.pink });
  art.text(ctx, 'Giocatori in rete', L.x + 8, 38, small(C.pink));
  guests.slice(page * ROWS, (page + 1) * ROWS).forEach((p, i) => {
    const y = 51 + i * 31, sent = room.invited.find((v) => v.pid === p.pid);
    chip(ctx, L.x + 6, y, L.w - 12, 28, C.plum, 2);
    drawFace(ctx, art, p, 24, L.x + 9, y + 2);
    art.text(ctx, p.name, L.x + 39, y + 4, small(C.cream));
    art.text(ctx, sent ? `Scade tra ${clockText(o.left(sent.left))}` : DOES[p.doing], L.x + 39, y + 15, small(sent ? C.yellow : C.sand));
    chrome.button(ctx, nav, `i:${p.pid}`, sent ? 'Invitato' : 'Invita', L.x + L.w - 74, y + 4, 62, 19, { off: !!sent || !can, color: sent || !can ? null : C.orange });
  });
  if (!guests.length) {
    art.text(ctx, 'Nessun altro giocatore online', L.x + L.w / 2, 84, small(C.cream, 'center'));
    wrapText(art, 'Qui compare chi ha il gioco aperto in questa rete. Agli altri manda il link.', 210, { font: 'small' }).forEach((l, i) => art.text(ctx, l, L.x + L.w / 2, 102 + i * 12, small(C.sand, 'center')));
  } else if (!can) art.text(ctx, 'In questa lobby invita solo l\'host.', L.x + L.w / 2, 194, small(C.sand, 'center'));
  else {
    const wide = pages > 1 ? 168 : L.w - 12;
    chrome.button(ctx, nav, 'all', 'Invita tutti', L.x + 6, 189, wide, 20, { off: guests.every((p) => room.invited.some((v) => v.pid === p.pid)) });
    if (pages > 1) chrome.button(ctx, nav, 'more', `${page + 1} di ${pages}  →`, L.x + 180, 189, 76, 20);
  }

  const x = 278, w = 194;
  board(ctx, x, 32, w, 64, { accent: C.yellow });
  art.text(ctx, 'Accesso alla lobby', x + 8, 38, small(C.yellow));
  chrome.row(ctx, nav, 'access', '', accessName(room.access), x + 6, 51, w - 12, { valueW: 150, fixed: !host, off: !host });
  wrapText(art, HINTS[room.access], w - 18, { font: 'small' }).forEach((l, i) => art.text(ctx, l, x + 9, 73 + i * 11, small(C.sand)));
  board(ctx, x, 101, w, 115, { accent: C.teal });
  const a = addressesOf(o.server, o.where);
  if (!a.main) { wrapText(art, 'Questo computer non è collegato a una rete: accendi il Wi-Fi o attacca il cavo, poi riavvia il gioco.', w - 20, { font: 'small' }).forEach((l, i) => art.text(ctx, l, x + w / 2, 136 + i * 12, small(C.cream, 'center'))); return null; }
  const url = lobbyUrl(a.main, host && room.access !== 'aperta' ? o.link : '', o.special);
  // Il segreto allunga il link: il codice ha sempre la grandezza di quando c'è, così non salta cambiando accesso.
  const long = lobbyUrl(a.main, '0'.repeat(PASS), true).length, side = qrSide(url, 2, long);
  art.text(ctx, 'Link d\'invito', x + 8, 106, small(C.teal));
  chrome.row(ctx, nav, 'kind', '', o.special ? 'Con voce e movimento' : 'Normale', x + 6, 117, w - 12, { valueW: 150 });
  if (side) drawQr(ctx, url, x + 7, 139, 2, long);
  const tx = x + side + 14, tw = w - side - 22;
  const [ip, port] = a.main.split(':');
  art.text(ctx, fitText(art, ip, tw, { font: 'small' }), tx, 142, small(C.cream)); if (port) art.text(ctx, `Porta ${port}`, tx, 153, small(C.sand));
  if (!host && room.access !== 'aperta') wrapText(art, 'L\'ingresso va approvato dall\'host.', tw, { font: 'small' }).slice(0, 2).forEach((l, i) => art.text(ctx, l, tx, 167 + i * 11, small(C.sand)));
  else (o.special ? ['Il browser mostra', 'un avviso'] : ['Dal telefono:', 'inquadra il codice']).forEach((l, i) => art.text(ctx, l, tx, 167 + i * 11, small(C.sand)));
  chrome.button(ctx, nav, 'copy', 'Copia link', tx, 192, tw, 20, { color: C.orange });
  return url;
}
