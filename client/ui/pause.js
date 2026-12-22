// Menu di pausa, con i volumi a portata di mano. In rete la gara intanto prosegue.
import { C, W, H, board, checker, ease } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { sliderFromPointer } from './chrome.js';
import { padGlyph } from './pad-art.js';

export function createPauseMenu(app) {
  const { art, input, audio, chrome, save } = app;
  const nav = createFocus({ input, audio });
  let open = false, opts = {}, t = 0, lost = [];
  const X = 140, BW = 200;

  return {
    get open() { return open; },
    /** `by`: chi l'ha aperta; `lost`: giocatori rimasti senza gamepad. */
    show(o) { open = true; lost = o.lost || []; opts = o; t = 0; nav.sel = 'resume'; input.flush(); },
    hide() { open = false; },
    /** Ritorna 'resume' | 'restart' | 'quit' | null. */
    update(dt) {
      t += dt;
      // Chi perde il pad a gioco già fermo si aggiunge all'avviso.
      for (const n of input.missing) if (!lost.includes(n)) lost = [...lost, n].sort();
      const m = input.menu();
      if (m.pause && t > 0.1) return 'resume';
      const ev = nav.update(m);
      if (!ev) return null;
      if (ev.type === 'back') return 'resume';
      if (ev.type === 'ok') return ev.id;
      if ((ev.id === 'music' || ev.id === 'sfx') && ev.type !== 'move') {   // passarci sopra non cambia il volume
        const o = save.options;
        o[ev.id] = ev.px !== undefined ? sliderFromPointer(ev, X + BW - 54) : Math.min(1, Math.max(0, Math.round((o[ev.id] + (ev.type === 'left' ? -0.1 : 0.1)) * 10) / 10));
        app.applyOptions(); save.persist();
      }
      return null;
    },
    draw(ctx) {
      drawVeil(ctx, 0.45);
      nav.begin();
      if (lost.length) drawLost(ctx);
      const rows = 4 + (opts.canRestart ? 1 : 0), h = 38 + rows * 26 + (opts.net ? 12 : 0), y = Math.round((H - h) / 2 + (lost.length ? 16 : -4) - (1 - ease.out(t / 0.18)) * 20);
      board(ctx, X - 16, y, BW + 32, h, { accent: C.yellow, alpha: 1 });
      checker(ctx, X - 8, y + 8, 40, 12, 4, C.cream, C.ink); checker(ctx, X + BW - 32, y + 8, 40, 12, 4, C.cream, C.ink);
      art.text(ctx, opts.net ? 'Menu' : opts.by ? `Pausa di ${opts.by}` : 'Pausa', W / 2, y + 8, { color: C.yellow, shadow: null, align: 'center', font: 'big' });
      let ry = y + 30;
      const next = () => { const v = ry; ry += 26; return v; };
      chrome.button(ctx, nav, 'resume', opts.net ? 'Torna in gara' : 'Riprendi', X, next(), BW, 21);
      if (opts.canRestart) chrome.button(ctx, nav, 'restart', 'Ricomincia', X, next(), BW, 21);
      chrome.row(ctx, nav, 'music', 'Musica', '', X, next(), BW, { slide: save.options.music });
      chrome.row(ctx, nav, 'sfx', 'Effetti', '', X, next(), BW, { slide: save.options.sfx });
      chrome.button(ctx, nav, 'quit', opts.net ? 'Lascia la gara' : 'Esci dalla gara', X, next(), BW, 21);
      if (opts.net) art.text(ctx, 'La gara continua anche mentre leggi', W / 2, y + h - 12, { color: C.lilac, shadow: null, align: 'center', font: 'small' });
      chrome.footer(ctx, [['move', 'Scegli'], ['side', 'Volume'], ['ok', 'Conferma'], ['back', opts.net ? 'Torna in gara' : 'Riprendi']]);
      nav.end();
    },
  };

  /** Chi ha perso il gamepad, e se è già tornato. */
  function drawLost(ctx) {
    const gone = input.missing.filter((n) => lost.includes(n)), names = (list) => list.map((n) => `G${n + 1}`).join(', ').replace(/, (?=[^,]*$)/, ' e ');
    const several = opts.players > 1 && (gone.length || lost.length) > 1;
    const who = opts.players > 1 ? ` di ${names(gone.length ? gone : lost)}` : '';
    const a = gone.length ? `Gamepad${who} ${several ? 'scollegati' : 'scollegato'}` : `Gamepad${who} di nuovo ${several ? 'collegati' : 'collegato'}`;
    const b = !gone.length ? 'Si può riprendere' : opts.players > 1 ? several ? 'Ricollegali: ognuno torna da solo al suo giocatore' : 'Ricollegalo: torna da solo al suo giocatore' : 'Ricollegalo, oppure continua con la tastiera';
    const w = Math.ceil(Math.max(art.measure(a, { font: 'small' }) + 16, art.measure(b, { font: 'small' }))) + 28, x = Math.round((W - w) / 2), color = gone.length ? C.red : C.green;
    board(ctx, x, 6, w, 34, { accent: color, alpha: 1 });
    const aw = Math.ceil(art.measure(a, { font: 'small' })) + 16, ax = Math.round((W - aw) / 2);
    if (!gone.length || Math.floor(t * 3) % 2) padGlyph(ctx, ax, 13, color);
    art.text(ctx, a, ax + 16, 12, { color: C.white, shadow: null, font: 'small' });
    art.text(ctx, b, W / 2, 25, { color: C.sand, shadow: null, align: 'center', font: 'small' });
  }
}
