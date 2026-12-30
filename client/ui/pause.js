// Menu di pausa, con i volumi e il manuale a portata di mano. In rete la gara intanto prosegue.
import { C, W, H, board, checker, ease } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { VOLUMES, turnVolume } from './quick.js';
import { padGlyph } from './pad-art.js';
import { createHowto } from './howto.js';
import { createTouchPanel } from './touch-panel.js';

export function createPauseMenu(app) {
  const { art, input, audio, chrome, save } = app;
  const nav = createFocus({ input, audio });
  let open = false, opts = {}, t = 0, lost = [], reading = false;
  const manual = createHowto(app, { leave: () => { reading = false; input.flush(); } });
  /** In LAN la gara non si ferma: il manuale lo apre solo chi guarda, chi guida lo legge dal menu. */
  const canRead = () => !opts.net || !!opts.watch;
  let tuning = false;     // si stanno regolando i comandi del telefono
  const panel = createTouchPanel(app, { leave: () => { tuning = false; input.flush(); } });
  const X = 140, BW = 200, back = () => (!opts.net ? 'Riprendi' : opts.watch ? 'Torna a guardare' : 'Torna in gara');

  return {
    get open() { return open; }, get manual() { return reading ? manual : null; },
    /** `by`: chi l'ha aperta; `watch`: qui si guarda e basta; `lost`: giocatori rimasti senza gamepad; `screens`: si può scegliere se usare tutti gli schermi; `item`: l'oggetto in mano, da cui si apre il manuale; `skip`: scritta della voce che salta avanti, se c'è; `leave`: scritta per uscire, se non è una gara. */
    show(o) { open = true; reading = tuning = false; lost = o.lost || []; opts = o; t = 0; nav.sel = 'resume'; input.flush(); },
    hide() { open = false; reading = tuning = false; },
    /** Ritorna 'resume' | 'restart' | 'skip' | 'quit' | null. */
    update(dt) {
      t += dt;
      // Chi perde il pad a gioco già fermo si aggiunge all'avviso.
      for (const n of input.missing) if (!lost.includes(n)) lost = [...lost, n].sort();
      if (reading) { manual.update(dt); return null; }
      if (tuning) { panel.update(); return null; }
      const m = input.menu();
      if (m.pause && t > 0.1) return 'resume';
      const ev = nav.update(m);
      if (!ev) return null;
      if (ev.type === 'back') return 'resume';
      if (ev.type === 'ok' && ev.id === 'howto') { reading = true; manual.enter(opts.item ? { page: 'items', entry: opts.item } : {}); input.flush(); return null; }
      if (ev.type === 'ok' && ev.id === 'tasti') { tuning = true; panel.enter(); input.flush(); return null; }
      if (ev.type === 'ok' && ev.id === 'mic') { app.toggleMic(); return null; }
      if (ev.type === 'ok') return ev.id;
      if (ev.id === 'screens' && ev.type !== 'move') { save.options.screens = !app.screens.on; save.persist(); app.useScreens(save.options.screens); }
      turnVolume(app, ev, X + BW - 54);
      return null;
    },
    draw(ctx) {
      if (reading) { manual.draw(ctx); return; }
      drawVeil(ctx, 0.45);
      if (tuning) { panel.draw(ctx); return; }
      nav.begin();
      if (lost.length) drawLost(ctx);
      const touch = input.device === 'touch';
      const hasMic = opts.net && app.voice?.on;
      const rows = 4 + (canRead() ? 1 : 0) + (opts.canRestart ? 1 : 0) + (opts.skip ? 1 : 0) + (opts.screens ? 1 : 0) + (touch ? 1 : 0) + (hasMic ? 2 : 0);
      const step = touch ? Math.min(29, Math.floor((H - 46 - (opts.net ? 12 : 0)) / rows)) : 26, rh = step - (touch ? 3 : 5);   // col tocco più alte che si può
      const h = 38 + rows * step + (opts.net ? 12 : 0), y = Math.round((H - h) / 2 + (lost.length ? 16 : -4) - (1 - ease.out(t / 0.18)) * 20);
      board(ctx, X - 16, y, BW + 32, h, { accent: C.yellow, alpha: 1 });
      checker(ctx, X - 8, y + 8, 40, 12, 4, C.cream, C.ink); checker(ctx, X + BW - 32, y + 8, 40, 12, 4, C.cream, C.ink);
      art.text(ctx, opts.net ? 'Menu' : opts.by ? `Pausa di ${opts.by}` : 'Pausa', W / 2, y + 8, { color: C.yellow, shadow: null, align: 'center', font: 'big' });
      let ry = y + 30;
      const next = () => { const v = ry; ry += step; return v; };
      chrome.button(ctx, nav, 'resume', back(), X, next(), BW, rh);
      if (opts.canRestart) chrome.button(ctx, nav, 'restart', 'Ricomincia', X, next(), BW, rh);
      if (opts.skip) chrome.button(ctx, nav, 'skip', opts.skip, X, next(), BW, rh);
      if (canRead()) chrome.button(ctx, nav, 'howto', 'Come si gioca', X, next(), BW, rh);
      chrome.row(ctx, nav, 'music', VOLUMES.music, '', X, next(), BW, { h: rh, slide: save.options.music });
      chrome.row(ctx, nav, 'sfx', VOLUMES.sfx, '', X, next(), BW, { h: rh, slide: save.options.sfx });
      if (hasMic) chrome.row(ctx, nav, 'voice', VOLUMES.voice, '', X, next(), BW, { h: rh, slide: save.options.voice });
      if (hasMic) chrome.row(ctx, nav, 'mic', 'Microfono', app.voice.mic === 'acceso' ? 'Acceso' : 'Spento', X, next(), BW, { h: rh, valueW: 60 });
      if (opts.screens) chrome.row(ctx, nav, 'screens', 'Tutti gli schermi', app.screens.on ? 'Sì' : 'No', X, next(), BW, { h: rh, valueW: 60 });
      if (touch) chrome.button(ctx, nav, 'tasti', 'Comandi del telefono', X, next(), BW, rh);
      chrome.button(ctx, nav, 'quit', opts.leave ?? (opts.net ? (opts.watch ? 'Esci da spettatore' : 'Abbandona gara') : 'Esci dalla gara'), X, next(), BW, rh);
      if (opts.net) art.text(ctx, 'La gara continua anche col menu aperto', W / 2, y + h - 12, { color: C.lilac, shadow: null, align: 'center', font: 'small' });
      chrome.footer(ctx, [['move', 'Scegli'], ['side', 'Volume'], ['ok', 'Conferma'], ['back', back()]]);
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
