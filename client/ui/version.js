// Versione e aggiornamenti: quale c'è, se ne è uscita una nuova, e come si installa. Da un altro dispositivo si guarda e basta.
import { NEWS } from '/shared/news.js';
import { dateWords } from '/shared/version.js';
import { C, W, rect, chip, board, kerb, checker, wrapText, fitText, drawKart, shadowBlob, ride } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { copyText } from '../game/copy.js';

const STEPS = [['check', 'Controllo se si può aggiornare'], ['download', 'Scarico la versione nuova'], ['modules', 'Scarico le librerie necessarie'], ['test', 'Controllo che si avvii'], ['apply', 'La installo'], ['restart', 'Riavvio il gioco']];
const two = (n) => String(n).padStart(2, '0');

/** Quando è stato l'ultimo controllo, detto come si direbbe a voce. */
export function whenWords(ms, now = Date.now()) {
  if (!ms) return 'mai';
  const d = new Date(ms), n = new Date(now), days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  const hour = `${d.getHours()}:${two(d.getMinutes())}`;
  return days <= 0 ? `oggi alle ${hour}` : days === 1 ? `ieri alle ${hour}` : `il ${d.getDate()}/${d.getMonth() + 1}`;
}

export function createVersion(app) {
  const { art, input, audio, chrome, scene, updates } = app;
  const nav = createFocus({ input, audio }), small = { font: 'small', shadow: null };
  let t = 0, sure = 0, choose = false, busy = false;

  const say = (ctx, s, x, y, color = C.cream, align = 'left') => art.text(ctx, s, x, y, { ...small, color, align });
  function lines(ctx, s, x, y, w, color = C.cream, max = 9) { const l = wrapText(art, s, w, small).slice(0, max); l.forEach((r, i) => say(ctx, r, x, y + i * 12, color)); return y + l.length * 12; }

  function act(id) {
    if (id === 'check') updates.check();
    else if (id === 'news') app.go('news', { news: updates.info.news, next: () => app.go('version', { sel: 'news' }) });
    else if (id === 'copy') app.toast(copyText(updates.info.commands.join('\n')) ? 'Comandi copiati: incollali nel terminale' : 'Copia non riuscita: scrivi i comandi nel terminale');
    else if (id === 'update') { if (sure > 0) { sure = 0; updates.update(); } else sure = 4; }
  }

  /** Che cosa dire in grande: [titolo, colore, spiegazione]. */
  function state() {
    const i = updates.info, up = updates.newer;
    if (!i) return updates.status === 'muto' ? ['Nessuna risposta', C.lilac, 'Non riesco a sapere se c\'è una versione nuova. Puoi giocare lo stesso.'] : ['Un attimo…', C.lilac, 'Leggo quale versione è installata.'];
    if (up) return [`È uscita la ${up}`, C.yellow, i.canUpdate ? 'Si installa da qui in un minuto o due. Account, trofei e record restano dove sono.' : i.host || i.code === 'address' ? i.reason : 'Stai usando la versione dell\'host: si aggiorna solo dal suo computer.'];
    if (i.code === 'address') return ['Aperto dall\'indirizzo di rete', C.teal, i.reason];
    if (!i.host) return ['Sei ospite', C.teal, 'Questa è la versione dell\'host: si aggiorna solo dal suo computer.'];
    if (i.checking) return ['Controllo…', C.lilac, 'Guardo se è uscita una versione nuova.'];
    if (i.failed) return ['Controllo non riuscito', C.orange, 'L\'ultimo controllo non ha avuto risposta: forse manca la rete. Puoi giocare lo stesso.'];
    if (!i.latest) return ['Ancora nessun controllo', C.lilac, 'Premi «Controlla adesso» per sapere se è uscita una versione nuova.'];
    return ['Hai l\'ultima versione', C.green, 'Non c\'è niente da fare. Buone gare!'];
  }

  function drawSteps(ctx) {
    const at = Math.max(0, STEPS.findIndex(([id]) => id === updates.step));
    board(ctx, 70, 48, 340, 190, { accent: C.orange, alpha: 1 });
    art.text(ctx, `Aggiorno alla ${updates.newer || 'versione nuova'}`, W / 2, 60, { color: C.yellow, shadow: C.ink, align: 'center', font: 'big' });
    STEPS.forEach(([, name], i) => {
      const y = 86 + i * 17, on = i === at;
      chip(ctx, 104, y, 10, 10, C.ink, 2); chip(ctx, 105, y + 1, 8, 8, i < at ? C.green : on && Math.floor(t * 4) % 2 ? C.yellow : C.violet, 1);
      say(ctx, name, 124, y + 1, i < at ? C.sand : on ? C.yellow : C.lilac);
    });
    chip(ctx, 99, 192, 282, 14, C.ink, 2); kerb(ctx, 101, 194, Math.round((278 * (at + 0.5)) / STEPS.length), 10, t * 40, C.orange, C.yellow);
    say(ctx, 'Non spegnere il computer. La pagina si ricarica da sola.', W / 2, 218, C.sand, 'center');
  }

  function drawPanel(ctx) {
    const i = updates.info, up = updates.newer, [title, color, text] = state(), here = i?.version || NEWS[0].version, now = NEWS.find((n) => n.version === here);
    board(ctx, 10, 36, 180, 196, { accent: C.teal });
    say(ctx, 'Versione installata', 100, 48, C.sand, 'center');
    art.text(ctx, here, 100, 62, { color: C.white, shadow: C.ink, align: 'center', font: 'big', scale: 2 });
    checker(ctx, 40, 94, 120, 8, 4, C.cream, C.ink);
    if (now) { say(ctx, now.title, 100, 110, C.yellow, 'center'); say(ctx, dateWords(now.date), 100, 122, C.cream, 'center'); }
    if (i?.host) {
      rect(ctx, 22, 138, 156, 1, C.violet);
      say(ctx, `Ultimo controllo: ${whenWords(i.checkedAt)}`, 100, 145, C.sand, 'center');
      ['Il controllo legge le novità', 'e non invia dati su di te.'].forEach((l, k) => say(ctx, l, 100, 159 + k * 11, C.lilac, 'center'));
      chrome.button(ctx, nav, 'check', i.checking || updates.status === 'chiedo' ? 'Controllo…' : 'Controlla adesso', 16, 185, 168, 19);
      chrome.row(ctx, nav, 'auto', 'Controllo automatico', i.auto ? 'Sì' : 'No', 16, 208, 166, { valueW: 36, h: 19 });
    } else {
      const p = app.flow.rider(0);
      shadowBlob(ctx, 100, 216, 48); drawKart(ctx, art, ride(art, p), t * 5, 100, 216, 1);
    }

    board(ctx, 198, 36, 272, 196, { accent: color });
    art.text(ctx, fitText(art, title, 250, { font: 'big' }), 210, 46, { color, shadow: C.ink, font: 'big' });
    let y = lines(ctx, text, 210, 66, 250, C.cream, 5) + 6;
    if (updates.error) y = lines(ctx, updates.error, 210, y, 250, C.pink, 4) + 6;
    const commands = i?.host ? i.commands : [];
    if (commands.length) {
      const h = commands.length * 11 + 8;
      chip(ctx, 208, y, 252, h, C.ink, 2);
      commands.forEach((c, k) => say(ctx, `$ ${fitText(art, c, 232, small)}`, 216, y + 5 + k * 11, C.green));
    }
    // Quando non c'è niente da fare si ricorda che cosa c'è di bello in questa versione.
    if (now && i && !up && !updates.error) {
      say(ctx, 'In questa versione', 210, y + 10, C.sand);
      const step = Math.min(14, Math.floor((229 - y - 25) / now.cards.length));   // fino in fondo al riquadro, non oltre
      now.cards.forEach((c, k) => { rect(ctx, 212, y + 27 + k * step, 4, 4, color); say(ctx, c.title, 222, y + 25 + k * step); });
    }
    // I pulsanti stanno in fondo al riquadro, dal basso in alto: quello che conta di più è il primo.
    const list = [];
    if (up && i.canUpdate) list.push(['update', sure > 0 ? 'Premi per confermare' : 'Aggiorna adesso', { color: sure > 0 ? C.red : C.orange }]);
    if (commands.length) list.push(['copy', 'Copia i comandi']);
    if (up && i.news.length) list.push(['news', 'Che cosa c\'è di nuovo']);
    let by = 228;
    for (const [id, label, opts] of list.reverse()) {
      by -= 23;
      chrome.button(ctx, nav, id, label, 206, by, 256, 19, opts);
    }
    if (!list.length && !i?.host) nav.zone('niente', 0, 0, 0, 0);
  }

  return {
    music: 'menu',
    enter({ sel = null } = {}) { t = 0; sure = 0; nav.sel = sel; choose = !sel; updates.error = ''; scene.set('giorno'); if (!updates.step) updates.load(); },
    update(dt) {
      t += dt; sure = Math.max(0, sure - dt);
      if (updates.step) { busy = true; return; }   // si aspetta: tornare indietro non fermerebbe nulla
      if (busy) { busy = false; choose = true; }
      // Finché il gioco non ha risposto non si sa quali pulsanti ci sono: poi si parte da quello che conta.
      if (choose && updates.info && updates.status !== 'chiedo') { choose = false; nav.sel = updates.info.canUpdate ? 'update' : updates.info.commands.length ? 'copy' : 'check'; }
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'move') sure = 0;
      else if (ev.type === 'back') app.go('extra', { sel: 'version' });
      else if (ev.id === 'auto') updates.check(!updates.info.auto);
      else if (ev.type === 'ok') act(ev.id);
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.25);
      nav.begin();
      if (updates.step) { chrome.header(ctx, nav, 'Versione e aggiornamenti', { accent: C.teal, back: false, t, quick: false }); drawSteps(ctx); nav.zone('niente', 0, 0, 0, 0); } else {
        chrome.header(ctx, nav, 'Versione e aggiornamenti', { accent: C.teal, t });
        drawPanel(ctx);
        chrome.footer(ctx, updates.info?.host ? [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', 'Indietro']] : [['back', 'Indietro']]);
      }
      nav.end();
    },
  };
}
