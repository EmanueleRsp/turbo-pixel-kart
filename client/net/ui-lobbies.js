// «Partita in LAN»: le lobby aperte in rete, gli inviti ricevuti, e come aprirne una propria.
import { MAX_KARTS } from '/shared/constants.js';
import { C, W, rect, chip, board, plate, face, wrapText, fitText } from '../ui/kit.js';
import { createFocus } from '../ui/focus.js';
import { eventName, placeName } from './ui-race.js';

const ROWS = 4, LIST = { x: 8, y: 32, w: 314, h: 180 }, SIDE = { x: 330, w: 142 };
const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });
export const lobbyName = (l) => l.label || `Lobby di ${l.name}`;
export const clockText = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** Che cosa si corre, in una riga. */
export const lobbyGame = (l) => (l.total ? `${eventName(l.set)}, gara ${l.round} di ${l.total}` : `${placeName(l.set)}, ${l.set.cc}cc`);
export const secondsText = (s) => `${s} ${s === 1 ? 'secondo' : 'secondi'}`;
/** Per un attimo dopo che i pulsanti sono cambiati da soli, una pressione era per quelli di prima. */
export const STILL = 0.5;
export function drawLock(ctx, x, y, c) { rect(ctx, x + 2, y, 4, 1, c); rect(ctx, x + 1, y + 1, 1, 3, c); rect(ctx, x + 6, y + 1, 1, 3, c); rect(ctx, x, y + 4, 8, 6, c); }
export function drawFace(ctx, art, who, size, x, y) { chip(ctx, x - 1, y - 1, size + 2, size + 2, C.ink, 2); ctx.drawImage(face(art, who, size), x, y); }
/** → [scritta del pulsante, colore, perché non si può] */
function wayIn(l) {
  if (l.old) return ['', null, l.old === 'loro' ? 'Versione precedente' : 'Versione più recente'];
  if (l.full) return ['', null, 'Al completo'];
  return l.access === 'richiesta' ? ['Richiedi', C.amber, ''] : ['Unisciti', C.green, ''];
}

/** `net`: la rete (presence.js). `act`: {join(lobby), accept(invito), refuse(invito), create(), address(), visible(v), exit()} */
export function createLobbiesView({ art, input, audio, chrome, net, act, visible }) {
  const nav = createFocus({ input, audio });
  let t = 0, still = 0, page = 0, lobbies = [], shown = [], shownInvite = '';

  function row(ctx, l, y) {
    const x = LIST.x + 6, w = LIST.w - 12, [word, color, no] = wayIn(l), sel = nav.zone(`l:${l.id}`, x, y, w, 32, { off: !!no, to: { right: net.lan.invites.length ? 'yes' : 'create' } }), ink = no ? C.grey : sel ? C.ink : C.cream, dim = no ? C.grey : sel ? C.wine : C.sand;
    plate(ctx, x, y, w, 32, { sel, off: !!no, screws: false });
    if (l.name) drawFace(ctx, art, l, 24, x + 5, y + 3); else { chip(ctx, x + 4, y + 2, 26, 26, C.ink, 2); for (let i = 0; i < 3; i++) rect(ctx, x + 11 + i * 5, y + 14, 2, 2, C.lilac); }
    const right = x + w - 70;
    art.text(ctx, fitText(art, lobbyName(l), 128, { font: 'small' }), x + 36, y + 5, small(ink));
    art.text(ctx, fitText(art, l.name ? lobbyGame(l) : 'Sempre aperta', 128, { font: 'small' }), x + 36, y + 17, small(dim));
    art.text(ctx, `${l.players}/${MAX_KARTS}`, right, y + 5, small(ink, 'right'));
    art.text(ctx, l.busy ? 'In gara' : l.name ? 'In lobby' : 'Vuota', right, y + 17, small(no ? C.grey : sel ? C.wine : l.busy ? C.orange : C.lilac, 'right'));
    if (no) wrapText(art, no, 60, { font: 'small' }).forEach((s, i, all) => art.text(ctx, s, x + w - 34, y + (all.length > 1 ? 5 : 11) + i * 11, small(C.sand, 'center')));
    else { chip(ctx, x + w - 60, y + 8, 52, 15, color, 2); if (l.access === 'richiesta') { drawLock(ctx, x + w - 57, y + 10, C.ink); art.text(ctx, word, x + w - 47, y + 11, small(C.ink)); } else art.text(ctx, word, x + w - 34, y + 11, small(C.ink, 'center')); }
  }
  function invitePanel(ctx, list) {
    const [i] = list, { x, w } = SIDE;
    board(ctx, x, 32, w, 88, { accent: C.yellow });
    art.text(ctx, list.length > 1 ? `Inviti ricevuti: ${list.length}` : 'Invito ricevuto', x + 8, 38, small(C.yellow));
    drawFace(ctx, art, i.by, 24, x + 8, 53);
    art.text(ctx, i.by.name, x + 38, 53, small(C.cream));
    art.text(ctx, `Scade tra ${clockText(net.left(i))}`, x + 38, 65, small(C.sand));
    chrome.button(ctx, nav, 'yes', 'Accetta', x + 8, 84, 64, 20, { color: C.green });
    chrome.button(ctx, nav, 'no', 'Rifiuta', x + 76, 84, 58, 20);
  }
  const first = () => (net.lan.invites.length ? 'yes' : shown.some((l) => !wayIn(l)[2]) ? `l:${shown.find((l) => !wayIn(l)[2]).id}` : 'create');

  return {
    nav,
    enter() { t = 0; still = 0; page = 0; nav.sel = null; shownInvite = net.lan.invites[0]?.pass ?? ''; },
    update(dt) {
      t += dt;
      lobbies = [...net.lan.lobbies].sort((a, b) => !!a.old - !!b.old || b.players - a.players || lobbyName(a).localeCompare(lobbyName(b)));
      const pages = Math.max(1, Math.ceil(lobbies.length / ROWS));
      page = Math.min(page, pages - 1); shown = lobbies.slice(page * ROWS, (page + 1) * ROWS);
      // Ciò che si era scelto può sparire da un momento all'altro: si torna alla prima cosa utile.
      const [kind, id] = [nav.sel?.slice(0, 2), nav.sel?.slice(2)];
      if (!nav.sel || (kind === 'l:' && !shown.some((l) => l.id === id && !wayIn(l)[2])) || (['yes', 'no'].includes(nav.sel) && !net.lan.invites.length)) { if (nav.sel) still = t + STILL; nav.sel = first(); }
      const [head] = net.lan.invites, now = head?.pass ?? '';
      if (now !== shownInvite) { shownInvite = now; still = t + STILL; }
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { act.exit(); return; }
      if ((ev.type === 'left' || ev.type === 'right' || ev.type === 'ok') && ev.id === 'state') { act.visible(!visible()); return; }
      if (ev.type !== 'ok' || t < still) return;
      if (ev.id.startsWith('l:')) { const l = shown.find((e) => e.id === ev.id.slice(2)); if (l && !wayIn(l)[2]) act.join(l); }
      else if (ev.id === 'more') { page = (page + 1) % pages; nav.sel = 'more'; }
      else if (ev.id === 'yes' || ev.id === 'no') { const [i] = net.lan.invites; if (i) act[ev.id === 'yes' ? 'accept' : 'refuse'](i); }
      else act[ev.id]?.();
    },
    draw(ctx, me) {
      nav.begin();
      chrome.header(ctx, nav, 'Partita in LAN', { accent: C.pink, t, sub: me, help: 'room' });
      const { x, y, w, h } = LIST, { invites } = net.lan, pages = Math.ceil(lobbies.length / ROWS);
      board(ctx, x, y, w, h, { accent: C.pink });
      art.text(ctx, 'Lobby in rete', x + 8, y + 6, small(C.pink));
      if (pages > 1) chrome.button(ctx, nav, 'more', `Pagina ${page + 1} di ${pages}  →`, x + w - 112, y + 3, 104, 15);
      if (shown.length) shown.forEach((l, i) => row(ctx, l, y + 20 + i * 39 - (i ? i * 3 : 0)));
      else {
        const [title, text] = net.lan.on ? ['Nessuna lobby aperta', 'Quando qualcuno ne apre una in questa rete la trovi qui. Se una lobby non compare, la rete non permette la ricerca automatica: fatti dare il link e usa «Unisciti con il link».']
          : net.linked ? ['Ricerca non disponibile', 'Da qui le altre lobby in rete non si vedono. Fatti dare il link dall\'host e usa «Unisciti con il link».'] : ['Server non raggiungibile', 'Il gioco sul computer da cui hai aperto questa pagina non risponde. Riavvialo con «npm start».'];
        art.text(ctx, title, x + w / 2, y + 50, { color: C.cream, shadow: null, align: 'center', font: 'big' });
        wrapText(art, text, 250, { font: 'small' }).forEach((l, i) => art.text(ctx, l, x + w / 2, y + 74 + i * 12, small(C.sand, 'center')));
      }
      if (invites.length) invitePanel(ctx, invites);
      const top = invites.length ? 128 : 32, down = !net.linked && (net.met || net.misses > 1);     // senza il gioco di questo computer non si va da nessuna parte
      chrome.button(ctx, nav, 'create', 'Crea lobby', SIDE.x, top, SIDE.w, invites.length ? 28 : 40, { color: down ? null : C.orange, font: 'big', off: down });
      chrome.button(ctx, nav, 'address', 'Unisciti con il link', SIDE.x, top + (invites.length ? 33 : 48), SIDE.w, invites.length ? 21 : 22, { off: down });
      const on = visible(), sel = nav.zone('state', SIDE.x, 190, SIDE.w, 22, { adjust: SIDE.x + SIDE.w / 2, reach: 80 });
      plate(ctx, SIDE.x, 190, SIDE.w, 22, { sel, screws: false });
      chip(ctx, SIDE.x + 9, 197, 7, 7, on ? C.green : C.grey, 3);
      art.text(ctx, on ? 'Online' : 'Appari offline', SIDE.x + 22, 196, small(sel ? C.ink : C.cream));
      art.text(ctx, 'Cambia', SIDE.x + SIDE.w - 9, 196, small(sel ? C.wine : C.lilac, 'right'));
      const hint = nav.sel === 'state' ? on ? 'Gli altri giocatori in rete ti vedono e possono invitarti.' : 'Gli altri giocatori in rete non ti vedono e non possono invitarti.' : '';
      if (hint) { const lw = Math.ceil(art.measure(hint, { font: 'small' })) + 14; chip(ctx, (W - lw) / 2, 221, lw, 15, C.ink, 2); art.text(ctx, hint, W / 2, 224, small(C.cream, 'center')); }
      chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', 'Menu']]);
      nav.end();
    },
  };
}
