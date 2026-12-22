// Menu principale su due livelli: prima con chi si gioca, poi la modalità.
import { C, W, plate, board, drawKart, shadowBlob, wrapText, ease, kerb } from './kit.js';
import { createFocus } from './focus.js';
import { roadAt } from './scenery.js';

const MODES = {
  gp: { name: 'Gran Premio', desc: 'Quattro piste, una coppa. Vince chi fa più punti.', sky: 'tramonto', color: C.orange },
  single: { name: 'Gara singola', desc: 'Una pista, le tue regole: rivali, oggetti e giri.', sky: 'giorno', color: C.blue },
  trial: { name: 'Prova a tempo', desc: 'Solo tu contro il cronometro e il tuo fantasma.', sky: 'alba', color: C.teal },
  battle: { name: 'Battaglia', desc: 'Scoppia i palloncini degli altri, difendi i tuoi.', sky: 'incendio', color: C.red },
};
const modes = (...ids) => ids.map((id) => ({ id, ...MODES[id] }));
const PAGES = {
  main: { title: 'Menu principale', items: [
    { id: 'solo', name: 'Un giocatore', desc: 'Coppe, gare singole, prove a tempo e battaglie contro il computer.', sky: 'tramonto', color: C.orange },
    { id: 'local', name: 'Multigiocatore locale', desc: 'Da 2 a 4 giocatori su questo schermo, ognuno col suo gamepad o la sua metà di tastiera.', sky: 'giorno', color: C.teal },
    { id: 'lan', name: 'Partita in LAN', desc: 'Fino a 12 giocatori sulla stessa rete di casa, uno per computer.', sky: 'notte', color: C.pink },
    { id: 'options', name: 'Opzioni', desc: 'Volumi, schermo, tasti e gamepad.', sky: 'giorno', color: C.lilac },
    { id: 'howto', name: 'Come si gioca', desc: 'Comandi, derapate, scie e tutti gli oggetti.', sky: 'giorno', color: C.green },
    { id: 'records', name: 'Record', desc: 'I tuoi trofei e i tempi migliori.', sky: 'tramonto', color: C.yellow },
  ] },
  solo: { title: 'Un giocatore', items: modes('gp', 'single', 'trial', 'battle') },
  local: { title: 'Multigiocatore locale', items: modes('gp', 'single', 'battle') },
};

export function createMainMenu(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, page = 'main', slide = [], sets = [];
  nav.sel = 'solo';

  const items = () => PAGES[page].items;
  const current = () => items().find((i) => i.id === nav.sel) || items()[0];
  function open(to, sel) { page = to; nav.sel = sel ?? items()[0].id; slide = items().map(() => 0); t = 0; }

  return {
    music: 'menu',
    /** `page`: 'solo' o 'local' per tornare all'elenco delle modalità, con `sel` già scelta. */
    enter({ page: to = 'main', sel } = {}) {
      input.seated = false;
      sets = save.profile.picks.slice(0, 2).map((p) => art.kart(p.char, p.body));
      open(to, sel ?? (to === 'main' && PAGES.main.items.some((i) => i.id === nav.sel) ? nav.sel : undefined));
    },
    update(dt) {
      t += dt;
      const cur = current();
      scene.set(cur.sky);
      items().forEach((it, i) => { slide[i] += ((it === cur ? 1 : 0) - slide[i]) * Math.min(1, dt * 18); });
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { if (page === 'main') app.go('title'); else open('main', page); }
      else if (ev.type === 'ok') {
        if (page !== 'main') flow.start(ev.id, { local: page === 'local' });
        else if (PAGES[ev.id]) open(ev.id);
        else app.go(ev.id === 'lan' ? 'lobby' : ev.id);
      }
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      const cur = current(), r = roadAt(222, scene.t), bob = Math.floor(t * 9) % 2;
      const pair = page === 'local' || cur.id === 'local', x = Math.round(r.x + 104 + Math.sin(scene.t * 0.8) * 10);
      // In compagnia i kart sono due, uno in scia all'altro.
      for (const [set, dx, by] of pair ? [[sets[1], 60, 204], [sets[0], -34, 230]] : [[sets[0], 0, 226]]) {
        shadowBlob(ctx, x + dx, by, 84);
        drawKart(ctx, art, set, Math.sin(scene.t * 0.8 + dx) * -1.2, x + dx, by - bob, 2);
      }
      chrome.header(ctx, nav, PAGES[page].title, { accent: page === 'main' ? cur.color : PAGES.main.items.find((i) => i.id === page).color, t });
      items().forEach((it, i) => {
        const inn = ease.out((t - i * 0.03) / 0.25), y = 40 + i * 33, bx = Math.round(-204 + 220 * inn + slide[i] * 10);
        const sel = nav.zone(it.id, 16, y, 196, 27);
        plate(ctx, bx, y, 184, 25, { sel, screws: !sel });
        // Il cordolo colorato fa da linguetta della voce anche quando la targa è spenta.
        kerb(ctx, bx + 4, y + 4, 7, 15, sel ? t * 30 : 0, it.color, sel ? C.cream : C.night);
        art.text(ctx, it.name, bx + 18, y + 5, { color: sel ? C.ink : C.cream, shadow: null, font: 'big' });
      });
      const lines = wrapText(art, cur.desc, 196, { font: 'small' });
      board(ctx, W - 224, 36, 212, 20 + lines.length * 11, { accent: cur.color });
      art.text(ctx, cur.name, W - 216, 43, { color: cur.color, shadow: C.ink, font: 'small' });
      lines.forEach((l, i) => art.text(ctx, l, W - 216, 54 + i * 11, { color: C.cream, shadow: null, font: 'small' }));
      chrome.footer(ctx, [['move', 'Scegli'], ['ok', 'Conferma'], ['back', page === 'main' ? 'Titolo' : 'Indietro'], ['full', 'Schermo intero']]);
      nav.end();
    },
  };
}
