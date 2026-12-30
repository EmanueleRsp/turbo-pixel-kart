// «Prima volta?»: l'invito alle lezioni, nel menu, a chi non ha mai corso. Compare una volta per account, qualunque sia la risposta.
import { INVITED, SEEN_MAX, toInvite } from '../game/account.js';
import { SCHOOL_NAME } from './school-text.js';
import { C, W, H, board, ease } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';

export function createInvite(app) {
  const { art, input, audio, chrome, save } = app;
  const nav = createFocus({ input, audio });
  let open = false, t = 0;

  function close() {
    open = false; input.flush();
    save.update(save.active.code, (a) => (a.seen.includes(INVITED) ? {} : { seen: [...a.seen, INVITED].slice(-SEEN_MAX) }));
  }

  return {
    get open() { return open; },
    /** Il menu è comparso: si apre solo se chi gioca va invitato. */
    offer() { open = toInvite(save.active); t = 0; nav.sel = 'yes'; },
    skip() { if (open) close(); },
    update(dt) {
      t += dt;
      const ev = nav.update();
      if (!ev || ev.type === 'move' || t < 0.25) return;
      if (ev.type !== 'back' && ev.type !== 'ok') return;
      const yes = ev.type === 'ok' && ev.id === 'yes';
      close();
      if (yes) app.go('school');
    },
    draw(ctx) {
      drawVeil(ctx, 0.5);
      nav.begin();
      const w = 256, h = 108, x = (W - w) / 2, y = Math.round((H - h) / 2 - 6 - (1 - ease.out(t / 0.2)) * 20);
      board(ctx, x, y, w, h, { accent: C.teal, alpha: 1 });
      art.text(ctx, 'Prima volta?', W / 2, y + 13, { color: C.teal, shadow: C.ink, align: 'center', font: 'big' });
      art.text(ctx, 'Dieci lezioni brevi. Le ritrovi in Come si gioca.', W / 2, y + 34, { color: C.cream, shadow: null, align: 'center', font: 'small' });
      chrome.button(ctx, nav, 'yes', SCHOOL_NAME, x + 28, y + 51, 200, 23, { color: C.teal, font: 'big' });
      chrome.button(ctx, nav, 'no', 'Non ora', x + 78, y + 81, 100, 19);
      nav.end();
    },
  };
}
