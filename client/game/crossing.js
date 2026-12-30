// Lo stesso gioco in `http` e in `https`: per il browser sono due siti, ciascuno col suo salvataggio. Passando dall'uno all'altro account, tempi e
// opzioni viaggiano dopo il «#» dell'indirizzo, che il browser non manda a nessuno. Contratto: docs/CONTRATTI.md, sezione 12.
import { GAME } from '/shared/constants.js';
import { hashCode } from '/shared/hash.js';
import { addressText, parseAddress } from '/shared/net/address.js';

const MARK = '#porta=', LOBBY = /^#?lobby(?:=(?:([a-z0-9.-]{1,70}:\d{1,5})(?:\/([0-9a-f]{16}))?|([0-9a-f]{16})))?(\+)?$/, MAX = 3_000_000, YEAR = 365 * 86400;
const DONE = `turbo-${GAME}-kart:passato`;
const cookie = (loc) => `turbo-${GAME}-movimento-${loc.port || 80}`;   // i cookie, al contrario del resto, valgono per tutti e due
const seal = (loc) => `turbo-${GAME}-passaggio-${loc.port || 80}`, SEAL_S = 900;   // un quarto d'ora: l'avviso del certificato si legge con calma

/** Impronta di ciò che un account ha fatto: dice se da una parte è andato avanti. */
export const markOf = (a) => hashCode(JSON.stringify([a.name, a.stats, a.trophies, a.medals, a.garage, a.giro]));

const pack = (text) => { let s = ''; for (const b of new TextEncoder().encode(text)) s += String.fromCharCode(b); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); };
const unpack = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)));
const done = (win, set) => { try { if (set) win.sessionStorage.setItem(DONE, '1'); return win.sessionStorage.getItem(DONE) !== null; } catch { return true; } };

/**
 * Il link di una lobby: «#lobby» è quella di questo computer, «#lobby=host:porta» un'altra; poi può esserci il segreto di un invito, e in fondo un «+»: con voce e movimento.
 * → {remote: {host, port}|null, pass, secure}, o null. L'indirizzo torna subito pulito.
 */
export function lobbyLink(win = globalThis) {
  const { hash, pathname } = win.location, m = LOBBY.exec(hash.split('&').at(-1));
  if (!m) return null;
  if (hash.startsWith(MARK)) win.history.replaceState(null, '', pathname + hash.slice(0, hash.lastIndexOf('&'))); else win.history.replaceState(null, '', pathname);
  const remote = m[1] ? parseAddress(m[1]) : null;
  return m[1] && !remote ? null : { remote, pass: m[2] || m[3] || '', secure: !!m[4] };
}
export const lobbyMark = (link) => (link ? `lobby${link.remote ? `=${addressText(link.remote)}${link.pass ? `/${link.pass}` : ''}` : link.pass ? `=${link.pass}` : ''}${link.secure ? '+' : ''}` : '');

/**
 * → {text, own}: ciò che è arrivato dall'altra parte, o ''. `own`: l'ha mandato davvero questo browser da questo computer, e non un link scritto da
 * qualcuno. L'indirizzo torna subito pulito.
 */
export function arrival(win = globalThis) {
  const { hash, pathname } = win.location;
  if (!hash.startsWith(MARK)) return { text: '', own: false };
  win.history.replaceState(null, '', pathname);
  done(win, true);
  let text = '';
  try { if (hash.length < MAX) text = unpack(hash.slice(MARK.length)); } catch { /* rovinato: come se non ci fosse */ }
  const own = !!text && win.document.cookie.split('; ').some((c) => c.split(';')[0] === `${seal(win.location)}=${hashCode(text)}`);
  if (own) win.document.cookie = `${seal(win.location)}=; path=/; SameSite=Lax; max-age=0`;
  return { text, own };
}

/** Va dall'altra parte. `text`: da `save.carry`. `to`: {host, port} di un altro computer, invece di questo. `link`: la lobby in cui entrare appena arrivati. */
export function cross(text, secure, { to = null, link = null } = {}, win = globalThis) {
  const { hostname, port } = to ? { hostname: to.host, port: to.port } : win.location;
  done(win, true);
  if (link) link = { ...link, secure: false };
  // Chi torna indietro dall'avviso del browser entra nella stessa lobby da questa pagina.
  if (link && !to) win.history?.replaceState(win.history.state, '', `${win.location.pathname ?? '/'}#${lobbyMark(link)}`);
  if (!to) win.document.cookie = `${seal(win.location)}=${hashCode(text)}; path=/; SameSite=Lax; max-age=${SEAL_S}`;
  win.location.assign(`${secure ? 'https' : 'http'}://${hostname}:${port || (secure ? 80 : 443)}/${MARK}${pack(text)}${link ? `&${lobbyMark(link)}` : ''}`);
}

/** La pagina sicura ricorda che qui si gioca col movimento o col microfono: aprendo di nuovo l'indirizzo normale ci si torna da soli. */
export function remember(on, win = globalThis) {
  if (win.location.protocol === 'https:') win.document.cookie = `${cookie(win.location)}=1; path=/; SameSite=Lax; max-age=${on ? YEAR : 0}`;
}
/** Una volta per scheda: chi torna indietro dall'avviso del browser resta dov'è. */
export const wantsSecure = (win = globalThis) => win.location.protocol === 'http:' && !win.isSecureContext && win.document.cookie.includes(`${cookie(win.location)}=1`) && !done(win, false);
