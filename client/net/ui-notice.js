// Sopra ai menu: l'invito che arriva mentre si sta facendo altro, e la proposta di usare il proprio profilo a chi ha aperto il link di un altro.
import { C, W, board, wrapText } from '../ui/kit.js';
import { createFocus } from '../ui/focus.js';
import { drawVeil } from '../ui/scenery.js';
import { drawFace, lobbyGame, lobbyName } from './ui-lobbies.js';

const HOLD = 0.7;       // per un attimo non risponde: chi stava premendo altro non deve accettare o rimandare senza volerlo

/** `act`: {accept(invito), home(porta), stay()}. `where()`: che cosa può comparire adesso → {invites, home, lobby}; `lobby`: si sta entrando in una lobby. */
export function createNotices({ art, input, audio, chrome, net, act, where }) {
  const nav = createFocus({ input, audio }), seen = new Set();
  let now = null, t = 0, asked = false;
  function close() { now = null; input.flush(); }
  return {
    get open() { return !!now; },
    /** C'è ancora da chiedere con quale profilo giocare. */
    due: () => !asked && !!net.lan.home && where().home,
    get kind() { return now?.kind ?? ''; },
    /** → true se tiene lei i comandi. */
    update(dt) {
      const can = where();
      if (now) {
        const gone = now.kind === 'invite' ? !can.invites || !net.lan.invites.some((i) => i.pass === now.invite.pass) : !can.home || !net.lan.home;
        if (gone) { close(); return false; }
        t += dt;
        const ev = nav.update();
        if (t < HOLD || !ev) return true;
        const yes = ev.type === 'ok' && ev.id === 'yes', cur = now;
        if (!yes && ev.type !== 'back' && !(ev.type === 'ok' && ev.id === 'no')) return true;
        close();
        if (cur.kind === 'home') act[yes ? 'home' : 'stay'](net.lan.home); else if (yes) act.accept(cur.invite);
        return true;
      }
      const invite = can.invites && net.lan.invites.find((i) => !seen.has(i.pass));
      if (can.home && net.lan.home && !asked) { asked = true; now = { kind: 'home' }; } else if (invite) { seen.add(invite.pass); now = { kind: 'invite', invite }; } else return false;
      t = 0; nav.sel = now.kind === 'home' ? 'yes' : 'no'; input.flush(); audio.sfx('menuOk');
      return true;
    },
    draw(ctx) {
      if (!now) return;
      const k = Math.min(1, t / 0.18), soon = t < HOLD;
      drawVeil(ctx, 0.35 * k);
      ctx.save(); ctx.translate(0, Math.round((k - 1) * 30));
      nav.begin();
      if (now.kind === 'invite') {
        const { by, lobby } = now.invite, x = 130, w = 220;
        board(ctx, x, 34, w, 92, { accent: C.yellow, alpha: 1 });
        drawFace(ctx, art, by, 32, x + 11, 46);
        art.text(ctx, `Invito da ${by.name}`, x + 52, 46, { color: C.yellow, shadow: null, font: 'big' });
        for (const [i, s] of [lobbyName(lobby), lobbyGame(lobby)].entries()) art.text(ctx, s, x + 52, 61 + i * 11, { color: i ? C.sand : C.cream, shadow: null, font: 'small' });
        chrome.button(ctx, nav, 'yes', 'Accetta', x + 10, 94, 96, 22, { color: soon ? null : C.green });
        chrome.button(ctx, nav, 'no', 'Più tardi', x + 113, 94, 97, 22);
      } else {
        const x = 90, w = 300;
        board(ctx, x, 70, w, 112, { accent: C.teal, alpha: 1 });
        art.text(ctx, 'Hai un profilo su questo computer', W / 2, 82, { color: C.yellow, shadow: null, align: 'center', font: 'big' });
        wrapText(art, `Il gioco è già acceso qui, con il tuo account e i tuoi progressi. ${where().lobby ? 'Vuoi unirti alla lobby con quello?' : 'Vuoi usare quello?'}`, 262, { font: 'small' }).forEach((l, i) => art.text(ctx, l, W / 2, 102 + i * 12, { color: C.cream, shadow: null, align: 'center', font: 'small' }));
        chrome.button(ctx, nav, 'yes', 'Usa il mio profilo', x + 14, 150, 132, 22, { color: soon ? null : C.orange });
        chrome.button(ctx, nav, 'no', 'Continua senza', x + 154, 150, 132, 22);
      }
      nav.end(); ctx.restore();
    },
  };
}
