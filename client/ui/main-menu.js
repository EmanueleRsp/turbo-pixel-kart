// Menu principale su due livelli: prima con chi si gioca, poi la modalità.
import { GIRO_OPEN } from '/shared/constants.js';
import { NIGHT_NAME } from '/shared/night.js';
import { C, W, ride, plate, board, drawKart, shadowBlob, wrapText, ease, kerb, rect } from './kit.js';
import { dressed } from '../game/account.js';
import { kartScale } from './kart-stand.js';
import { createFocus } from './focus.js';
import { newMark } from './extra.js';
import { roadAt } from './scenery.js';
import { createInvite } from './invite.js';
import { GARAGE_SELLS } from './words-own.js';

const MODES = {
  gp: { name: 'Gran Premio', desc: 'Quattro gare di fila: chi fa più punti vince la coppa.', sky: 'tramonto', color: C.orange },
  single: { name: 'Gara singola', desc: 'Una gara sola: scegli pista, avversari, oggetti e giri.', sky: 'giorno', color: C.blue },
  knockout: { name: 'Eliminazione', desc: 'A ogni giro escono gli ultimi due a tagliare il traguardo. Vince chi resta.', sky: 'incendio', color: C.pink },
  trial: { name: 'Prova a tempo', desc: 'Nessun avversario: batti il tuo record e il fantasma del maestro.', sky: 'alba', color: C.teal },
  battle: { name: 'Battaglia', desc: 'Colpisci gli altri con gli oggetti: ogni colpo scoppia un palloncino.', sky: 'incendio', color: C.red },
  teams: { name: 'Battaglia a squadre', desc: 'Due squadre, Sole e Luna, fino a 6 contro 6. I compagni non si colpiscono e i punti si sommano.', sky: 'alba', color: C.blue },
  night: { name: NIGHT_NAME, desc: 'Quattro prove su piste a sorpresa: gara, eliminazione, senza oggetti e squadre. I punti si sommano.', sky: 'notte', color: C.yellow },
};
const modes = (...ids) => ids.map((id) => ({ id, ...MODES[id] }));
/** `minor`: voci di servizio, più piccole e su due colonne, così le partite restano le prime cose che si vedono. */
const PAGES = {
  main: { title: 'Menu principale', items: [
    ...(GIRO_OPEN ? [{ id: 'giro', name: 'Avventura', desc: 'Una storia da giocare da soli: tre mondi con gare, sfide e quattro boss.', sky: 'alba', color: C.yellow }] : []),
    { id: 'solo', name: 'Un giocatore', desc: 'Coppe, gare singole, prove a tempo e battaglie contro la CPU.', sky: 'tramonto', color: C.orange },
    { id: 'local', name: 'Multigiocatore locale', desc: 'Da 2 a 4 giocatori su questo schermo, ognuno col suo gamepad o la sua metà di tastiera.', sky: 'giorno', color: C.teal },
    { id: 'lan', name: 'Partita in LAN', desc: 'Crea una lobby o unisciti a quelle aperte in rete: fino a 12 giocatori, da computer o telefono.', sky: 'notte', color: C.pink },
    ...(GIRO_OPEN ? [{ id: 'garage', minor: true, name: 'Garage', desc: `Compra ${GARAGE_SELLS} con le monete vinte in gara. Puoi provarli prima di pagare.`, sky: 'tramonto', color: C.teal },
      { id: 'passport', minor: true, name: 'Profilo', desc: 'Le tue statistiche, gli obiettivi, le medaglie e i premi che ti mancano.', sky: 'giorno', color: C.amber }] : []),
    { id: 'options', minor: true, name: 'Opzioni', desc: 'Volumi, schermo, tasti e gamepad.', sky: 'giorno', color: C.lilac },
    { id: 'howto', minor: true, name: 'Come si gioca', desc: 'Comandi, tecniche e oggetti. Ci sono anche dieci lezioni in pista per imparare a guidare.', sky: 'giorno', color: C.green },
    { id: 'records', minor: true, name: 'Record', desc: 'I tuoi trofei e i tempi migliori.', sky: 'tramonto', color: C.yellow },
    { id: 'extra', minor: true, name: 'Extra', desc: 'Le novità, la versione del gioco con gli aggiornamenti e i crediti.', sky: 'notte', color: C.orange },
  ] },
  solo: { title: 'Un giocatore', items: modes('gp', 'single', 'knockout', 'trial', 'battle', 'teams', 'night') },
  local: { title: 'Multigiocatore locale', items: modes('gp', 'single', 'knockout', 'battle', 'teams', 'night') },
};
const MINOR = 21;         // altezza di una riga di voci piccole
/** Non sta nell'elenco: è la targhetta di chi gioca, in alto a destra. */
const ACCOUNT = { id: 'accounts', name: 'Account', desc: 'Cambia giocatore, creane uno nuovo o porta il tuo su un altro computer.', sky: 'giorno', color: C.teal };

export function createMainMenu(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  const invite = createInvite(app);
  let t = 0, page = 'main', slide = [], sets = [];
  nav.sel = PAGES.main.items[0].id;

  const items = () => PAGES[page].items;
  const current = () => items().find((i) => i.id === nav.sel) || (page === 'main' && nav.sel === ACCOUNT.id ? ACCOUNT : items()[0]);
  function open(to, sel) { page = to; nav.sel = sel ?? items()[0].id; slide = items().map(() => 0); t = 0; }

  return {
    music: 'menu',
    /** L'invito alle lezioni, se è aperto. */
    get invite() { return invite; },
    /** `page`: 'solo' o 'local' per tornare all'elenco delle modalità, con `sel` già scelta. */
    enter({ page: to = 'main', sel } = {}) {
      input.seated = false;
      app.updates.load();
      sets = save.profile.picks.slice(0, 2).map((p) => ride(art, dressed(save.active, p)));
      const { code } = save.active, back = save.arrears[code];
      if (back) { delete save.arrears[code]; if (GIRO_OPEN) app.toast(`Per le coppe già vinte ricevi ${back} monete: spendile nel Garage`); }
      if (to === 'main' && !app.linked) invite.offer();      // chi arriva dal link di una lobby va prima lì
      open(to, sel ?? (to === 'main' && [ACCOUNT, ...PAGES.main.items].some((i) => i.id === nav.sel) ? nav.sel : to === 'main' ? 'solo' : undefined));
    },
    update(dt) {
      t += dt;
      const cur = current();
      scene.set(cur.sky);
      items().forEach((it, i) => { slide[i] += ((it === cur ? 1 : 0) - slide[i]) * Math.min(1, dt * 18); });
      if (invite.open) { invite.update(dt); return; }
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { if (page === 'main') app.go('title'); else open('main', page); }
      else if (ev.type === 'ok') {
        if (page !== 'main') flow.start(ev.id, { local: page === 'local' });
        else if (PAGES[ev.id]) open(ev.id);
        else app.go(ev.id === 'lan' ? 'lobby' : ev.id, ev.id === ACCOUNT.id || ev.id === 'garage' ? { from: 'main' } : undefined);
      }
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      const cur = current(), r = roadAt(222, scene.t), bob = Math.floor(t * 9) % 2;
      const pair = page === 'local' || cur.id === 'local', x = Math.round(r.x + 104 + Math.sin(scene.t * 0.8) * 10);
      // In compagnia i kart sono due, uno in scia all'altro.
      for (const [set, dx, by] of pair ? [[sets[1], 60, 204], [sets[0], -34, 230]] : [[sets[0], 0, 226]]) {
        // Uguale per tutti i piloti: solo la punta dei cappelli più alti passa dietro alla descrizione.
        const scale = kartScale(save.profile.picks[sets.indexOf(set)].body, by - 56);
        shadowBlob(ctx, x + dx, by, 42 * scale);
        drawKart(ctx, art, set, Math.sin(scene.t * 0.8 + dx) * -1.2, x + dx, by - bob, scale);
      }
      chrome.header(ctx, nav, PAGES[page].title, { accent: page === 'main' ? cur.color : PAGES.main.items.find((i) => i.id === page).color, t, quick: false });
      const list = items(), major = list.filter((i) => !i.minor), minor = list.filter((i) => i.minor), rows = Math.ceil(minor.length / 2);
      // Con più voci le targhe si stringono, così l'ultima non finisce sotto ai tasti.
      const step = Math.min(33, Math.floor((212 - rows * MINOR) / major.length)), high = Math.min(25, step - 1);
      list.forEach((it, i) => {
        const n = it.minor ? minor.indexOf(it) : i, right = it.minor && n % 2, row = n >> 1, w = !it.minor ? 184 : 95, h = it.minor ? MINOR - 3 : high;
        const inn = ease.out((t - i * 0.03) / 0.25), y = it.minor ? 44 + major.length * step + row * MINOR : 40 + i * step;
        const bx = Math.round(-204 + 220 * inn + (right ? 101 : 0) + slide[i] * (it.minor ? 3 : 10));
        // Dalle voci grandi si scende sulla prima delle piccole, e dalla prima si risale all'ultima.
        const to = minor.length && { ...(it === major.at(-1) && { down: minor[0].id }), ...(i === 0 && { up: list.at(-1).id }) };
        const sel = nav.zone(it.id, 16 + (right ? 101 : 0), y, it.minor ? w : 196, h + 1, { to });
        plate(ctx, bx, y, w, h, { sel, screws: !sel && !it.minor });
        // Il cordolo colorato fa da linguetta della voce anche quando la targa è spenta.
        if (it.minor) rect(ctx, bx + 4, y + 4, 3, h - 9, it.color);
        else kerb(ctx, bx + 4, y + 4, 7, h - 10, sel ? t * 30 : 0, it.color, sel ? C.cream : C.night);
        art.text(ctx, it.name, bx + (it.minor ? 12 : 18), y + (it.minor ? 5 : (h >> 1) - 7), { color: sel ? C.ink : C.cream, shadow: null, font: it.minor ? 'small' : 'big' });
        if (it.id === 'extra' && app.updates.newer) newMark(ctx, bx + w - 16, y + (h >> 1) - 5, t);
      });
      if (page === 'main') {
        const { active } = save, w = 34 + Math.ceil(art.measure(active.name, { font: 'small' })), x0 = W - 12 - w, on = nav.zone(ACCOUNT.id, x0, 9, w, 21);
        plate(ctx, x0, 9, w, 19, { sel: on, screws: false });
        ctx.drawImage(art.portrait(active.char, 16), x0 + 5, 10, 16, 16);
        art.text(ctx, active.name, x0 + 26, 13, { color: on ? C.ink : C.cream, shadow: null, font: 'small' });
      }
      const lines = wrapText(art, cur.desc, 196, { font: 'small' });
      board(ctx, W - 224, 36, 212, 20 + lines.length * 11, { accent: cur.color });
      art.text(ctx, cur.name, W - 216, 43, { color: cur.color, shadow: C.ink, font: 'small' });
      lines.forEach((l, i) => art.text(ctx, l, W - 216, 54 + i * 11, { color: C.cream, shadow: null, font: 'small' }));
      chrome.footer(ctx, [[page === 'main' ? 'arrows' : 'move', 'Scegli'], ['ok', 'Conferma'], ['back', page === 'main' ? 'Titolo' : 'Indietro'], ['full', 'Schermo intero']]);
      nav.end();
      if (invite.open) invite.draw(ctx);
    },
  };
}
