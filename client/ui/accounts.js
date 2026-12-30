// «Scegli l'account»: si sceglie il proprio account, se ne crea uno nuovo, lo si modifica, lo si cancella o lo si porta su un altro
// computer con un file.
import { CHARACTERS, KARTS, MAX_ACCOUNTS } from '/shared/constants.js';
import { C, W, plate, board, chip, rect, ride, face, drawKart, shadowBlob, ease, wrapText } from './kit.js';
import { standKart, tallOf } from './kart-stand.js';
import { createFocus } from './focus.js';
import { drawVeil } from './scenery.js';
import { createProfileView } from '../net/ui-profile.js';
import { createDialog, drawTick } from '../net/ui-parts.js';
import { fileName, isNamed, dressed } from '../game/account.js';
import { giroFor, lookFor } from '../game/own.js';
import { saveFile, openFile } from '../game/files.js';

const LIST = { x: 10, y: 35, w: 200, h: 21 }, CARD = { x: 222, y: 35, w: 248, h: 163 };

/** Le righe che dicono in breve quanto c'è in un account. */
export function accountLines(a) {
  const n = Object.keys(a.trophies).length, one = (k, s, p) => `${k} ${k === 1 ? s : p}`;
  return [one(a.stats.races, 'gara', 'gare'), one(a.stats.wins, 'vittoria', 'vittorie'), one(n, 'trofeo di coppa', 'trofei di coppa'), `Avventura al ${giroFor(a).giro}%`];
}

export function createAccounts(app) {
  const { art, input, audio, chrome, scene, save } = app;
  const nav = createFocus({ input, audio }), dialog = createDialog({ art, input, audio, chrome });
  const me = {};                                     // la scheda aperta in creazione o modifica
  let t = 0, view = 'list', from = 'main', cur = null, clash = null, form = null, sets = new Map();

  const chosen = () => save.account(cur) || save.active;
  const exit = () => app.go(from);
  /** Il kart di un account, preparato una volta per aspetto. */
  function kartOf(a) {
    const me = dressed(a), key = JSON.stringify(me);
    if (!sets.has(key)) sets.set(key, ride(art, me));
    return sets.get(key);
  }
  function toList(code = cur) { form?.leave(); form = null; view = 'list'; cur = code; nav.sel = `a:${code}`; }

  // --- creare e modificare: la stessa scheda del pilota della LAN -----------------------------------------------------
  function openForm(kind, start, words, done) {
    for (const k of Object.keys(me)) delete me[k];
    Object.assign(me, start);
    view = kind;
    form = createForm(kind, words, done);
    form.enter();
  }
  const forms = {};
  const createForm = (kind, words, done) => (forms[kind] ||= createProfileView({ art, input, audio, chrome, me, changed() {}, done, dress: (char) => lookFor(view === 'edit' ? chosen() : null, char), account: () => (view === 'edit' ? chosen() : null), back: () => toList(), backLabel: 'Annulla', ...words }));
  const pickOf = () => { const { name, ...pick } = me; return pick; };

  function create() {
    const used = save.accounts.map((a) => a.char), free = CHARACTERS.find((c) => !used.includes(c.id)) || CHARACTERS[0];
    openForm('new', { name: '', char: free.id, body: KARTS[0].id }, { title: 'Nuovo account', go: 'Crea' }, () => {
      const code = save.create({ name: me.name, char: me.char });
      if (!code) { toList(); return; }
      save.update(code, (a) => { Object.assign(a.profile.picks[0], pickOf()); });
      toList(code);
    });
  }
  function edit() {
    const a = chosen();
    openForm('edit', { ...a.profile.picks[0], name: isNamed(a) ? a.name : '', char: a.char }, { title: 'Modifica account' }, () => {
      save.update(cur, (acc) => { Object.assign(acc.profile.picks[0], pickOf()); acc.char = me.char; });
      save.rename(cur, me.name);
      toList();
    });
  }

  function remove() {
    const { name, code } = chosen();
    dialog.ask({
      title: `Cancellare ${name}?`, text: 'Si perdono trofei, statistiche, premi e progressi. I suoi tempi restano nei record.', yes: 'Cancella', danger: true,
      onYes: () => { if (save.remove(code)) { app.toast(`Account cancellato: ${name}`); toList(save.active.code); } },
    });
  }

  // --- «Porta con te» ------------------------------------------------------------------------------------------------
  function carry() {
    const a = chosen();
    saveFile(fileName(a), save.exportAccount(a.code));
    app.toast(`Salvato ${fileName(a)}: importalo sull'altro computer`);
  }
  function load() {
    const fail = () => app.toast('Impossibile leggere il file');
    if (!openFile(take, fail)) app.toast('Per scegliere il file usa la tastiera o il mouse');
  }
  /** Il testo di un file scelto. Se l'account c'è già si chiede quale tenere: non si sommano. */
  function take(text) {
    input.flush();
    const got = save.readAccount(text);
    if (got.error) { app.toast(got.error); return; }
    if (got.clash) { clash = got; view = 'clash'; nav.sel = 'here'; return; }
    const code = save.putAccount(got.account);
    if (!code) { app.toast(`Ci sono già ${MAX_ACCOUNTS} account: cancellane uno per fargli posto`); return; }
    app.toast(`Account importato: ${save.account(code).name}`);
    toList(code);
  }
  function settle(fromFile) {
    const { account } = clash;
    clash = null;
    if (fromFile) save.putAccount(account);
    app.toast(fromFile ? `Account sostituito con quello del file` : 'Nessuna modifica: resta l\'account che avevi');
    toList(account.code);
  }

  // --- disegno -------------------------------------------------------------------------------------------------------
  function card(ctx, a, x, y, w, h, color) {
    board(ctx, x, y, w, h, { accent: color, alpha: 0.95 });
    const set = kartOf(a), tall = tallOf(set.frames), { by } = standKart(a.profile.picks[0].body, tall, { by: y + 108, top: y + 28, drop: 6, max: 1 });
    shadowBlob(ctx, x + 60, by, 54);
    drawKart(ctx, art, set, t * 5, x + 60, by, 1);
    // Il nome dopo il kart, e su una targhetta quando un pilota alto arriva fin lì.
    if (by - tall < y + 26) chip(ctx, x + 7, y + 8, Math.ceil(art.measure(a.name, { font: 'big' })) + 10, 18, C.ink, 2);
    art.text(ctx, a.name, x + 12, y + 11, { color: C.yellow, shadow: C.ink, font: 'big' });
    accountLines(a).forEach((l, i) => art.text(ctx, l, x + 122, y + 46 + i * 17, { color: i ? C.sand : C.cream, shadow: null, font: 'small' }));
  }

  function drawList(ctx) {
    chrome.header(ctx, nav, 'Scegli l\'account', { accent: C.teal, t });
    const list = save.accounts, full = list.length >= MAX_ACCOUNTS, a = chosen(), home = { left: `a:${a.code}` };
    list.forEach((e, i) => {
      const y = LIST.y + i * LIST.h, slide = Math.round((1 - ease.out((t - i * 0.03) / 0.22)) * -220), code = `a:${e.code}`;
      const sel = nav.zone(code, LIST.x, y, LIST.w, LIST.h - 1, { to: { right: 'play' } }), here = e.code === a.code;
      plate(ctx, LIST.x + slide, y, LIST.w, LIST.h - 3, { sel, screws: false, ...(here && !sel ? { fill: C.violet, light: C.lilac } : {}) });
      ctx.drawImage(face(art, dressed(e, { char: e.char }), 16), LIST.x + slide + 6, y, 16, 16);
      art.text(ctx, e.name, LIST.x + slide + 28, y + 4, { color: sel ? C.ink : C.cream, shadow: null, font: 'small' });
      if (e === save.active) drawTick(ctx, LIST.x + slide + LIST.w - 18, y + 6, sel ? C.wine : C.green);
    });
    if (full) art.text(ctx, `Ci sono già ${MAX_ACCOUNTS} account, il massimo`, LIST.x + LIST.w / 2, 214, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
    else chrome.button(ctx, nav, 'new', 'Nuovo', LIST.x, 209, 98, 21);
    if (!full) chrome.button(ctx, nav, 'load', 'Importa', LIST.x + 102, 209, 98, 21, { to: { right: 'play' } });

    card(ctx, a, CARD.x, CARD.y, CARD.w, CARD.h, C.teal);
    const alone = list.length < 2, bw = alone ? 114 : 74;
    [['edit', 'Modifica'], ['carry', 'Esporta'], ...(alone ? [] : [['remove', 'Cancella']])]
      .forEach(([id, label], i) => chrome.button(ctx, nav, id, label, CARD.x + 8 + i * (bw + 4), CARD.y + 134, bw, 20, { to: { down: 'play', ...(i ? {} : home) } }));
    chrome.button(ctx, nav, 'play', 'Gioca', CARD.x + 49, 207, 150, 24, { font: 'big', color: C.orange, to: home });
    chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', from === 'title' ? 'Titolo' : 'Indietro']]);
  }

  function drawClash(ctx) {
    chrome.header(ctx, nav, 'Account già presente', { accent: C.pink, t });
    wrapText(art, `${clash.clash.name} c'è già su questo computer. Scegli quale tenere: l'altro si perde.`, 440, { font: 'small' })
      .forEach((l, i) => art.text(ctx, l, W / 2, 36 + i * 11, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' }));
    [['here', clash.clash, 'Su questo computer', C.teal], ['file', clash.account, 'Nel file', C.orange]].forEach(([id, a, label, color], i) => {
      const x = 12 + i * 232;
      card(ctx, a, x, 78, 224, 128, color);
      const w = Math.ceil(art.measure(label, { font: 'small' })) + 14;
      chip(ctx, x + 8, 62, w, 15, C.ink, 2); rect(ctx, x + 11, 64, 2, 10, color);
      art.text(ctx, label, x + 17, 65, { color: C.cream, shadow: null, font: 'small' });
      chrome.button(ctx, nav, id, 'Conserva questo', x + 32, 214, 160, 23, { color });
    });
    chrome.footer(ctx, [['side', 'Scegli'], ['ok', 'Conferma'], ['back', 'Non importare']]);
  }

  return {
    music: 'menu',
    /** `from`: 'title', 'main' o 'giro', dove riporta Esc. */
    enter({ from: back = 'main' } = {}) { t = 0; from = back; sets = new Map(); clash = null; scene.set('giorno'); toList(save.active.code); },
    leave() { form?.leave(); form = null; dialog.close(); },
    /** Il testo di un file, come se lo si fosse scelto: per le prove. */
    take,
    update(dt) {
      t += dt;
      if (form) { form.update(dt); return; }
      if (dialog.open) { dialog.update(); return; }
      const ev = nav.update();
      if (view === 'list' && nav.sel?.startsWith('a:')) cur = nav.sel.slice(2);
      if (!ev) return;
      if (ev.type === 'back') { if (view === 'clash') settle(false); else exit(); return; }
      if (ev.type !== 'ok') return;
      if (ev.id === 'here' || ev.id === 'file') settle(ev.id === 'file');
      else if (ev.id === 'play' || ev.id.startsWith('a:')) { save.use(cur); app.go(from === 'giro' ? 'giro' : 'main'); }
      else ({ new: create, load, edit, carry, remove })[ev.id]?.();
    },
    draw(ctx) {
      scene.draw(ctx);
      if (form) { form.draw(ctx); return; }
      drawVeil(ctx, 0.2);
      nav.begin();
      if (view === 'clash') drawClash(ctx); else drawList(ctx);
      nav.end();
      if (dialog.open) dialog.draw(ctx, t);
    },
  };
}
