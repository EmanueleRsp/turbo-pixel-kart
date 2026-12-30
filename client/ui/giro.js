// Il Grande Giro, prima di partire: a che punto si è, che cosa resta, a che cilindrata. E la presentazione della prima volta.
import { FINAL_NAME, FINAL_RIVAL, GEMS, GIRO_CLASSES, LANDS, RIVALS, TRACKS } from '/shared/constants.js';
import { doneOf, relicsAt } from '/shared/giro/rules.js';
import { classText, relicsLeft } from '/shared/giro/words.js';
import { EVENTS } from '/shared/giro/events.js';
import { CLASSES } from '../game/setup.js';
import { rivalPlayer } from '/shared/sim/duel/setup.js';
import { C, W, plate, board, chip, rect, ride, drawKart, shadowBlob, ease, wrapText } from './kit.js';
import { standKart, tallOf } from './kart-stand.js';
import { createFocus } from './focus.js';
import { drawVeil } from './scenery.js';
import { drawStory } from './story.js';
import { drawGrades, GRADE_COLORS, prizeIcon } from './prize-icons.js';
import { landName } from '../game/land-guide.js';
import { goalOf, guideOf, landShare, totals } from '../game/campaign.js';
import { PILOT } from './words-own.js';

const small = { shadow: null, font: 'small' };
const TINTS = { trofeo: C.yellow, gettone: '#5bd67a', cristalli: '#a85cf0' };
const BEATEN = RIVALS.find((r) => r.id === FINAL_RIVAL).she ? 'battuta' : 'battuto';
/** Come si contano le prove che restano, genere per genere: [genere, una, tante]. */
const REST = [['trofeo', 'trofeo', 'trofei'], ['rivale', 'boss', 'boss'], ['reliquia', 'reliquia', 'reliquie'], ['gettone', 'gettone TPK', 'gettoni TPK'], ['cristalli', 'sfida cristalli', 'sfide cristalli'], ['gemma', 'coppa', 'coppe']];
/** Le prove ancora da vincere, raccontate in una frase: la somma è quella che manca al 100%. */
export function leftText(giro) {
  const left = EVENTS.filter((e) => !doneOf(giro, e.id)), rest = REST.map(([kind, one, many]) => [left.filter((e) => e.kind === kind).length, one, many]).filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  return [...rest, ...(left.some((e) => e.kind === 'rivincita') ? [`la rivincita con ${FINAL_NAME}`] : [])].join(', ');
}

export function createGiroScreen(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, guide = null, goal = null, set = null, count = [], fresh = true, left = 0;
  const read = () => { const g = flow.giro.giro, id = goalOf(g); guide = guideOf(g); goal = id && guide.event(id); count = totals(g); fresh = !g.seen.includes('intro'); left = EVENTS.filter((e) => !doneOf(g, e.id)).length; };

  function progress(ctx) {
    const x = 10, y = 34, w = 276, h = 150, g = guide.giro, k = ease.out((t - 0.15) / 0.7), shown = Math.round(guide.percent * k);
    board(ctx, x, y, w, h, { accent: C.yellow, alpha: 0.94 });
    const pw = art.text(ctx, `${shown}%`, x + 12, y + 12, { color: guide.percent > 100 ? '#7fe9ff' : C.yellow, shadow: C.plum, font: 'big', scale: 2 });
    // Una tacca per traguardo: si vede quanto manca senza leggere.
    const bx = x + 22 + pw, bw = x + w - 12 - bx;
    chip(ctx, bx - 1, y + 15, bw + 2, 14, C.ink, 2); rect(ctx, bx + 1, y + 17, bw - 2, 10, C.plum);
    rect(ctx, bx + 1, y + 17, Math.round((bw - 2) * Math.min(1, guide.percent / 100) * k), 10, guide.percent > 100 ? '#7fe9ff' : C.yellow);
    for (let i = 1; i < 10; i++) rect(ctx, Math.round(bx + (bw * i) / 10), y + 17, 1, 10, C.ink);
    LANDS.forEach((l, i) => {
      const ry = y + 43 + i * 19, d = guide.door(l.id), full = landShare(g, l.id) === 1;
      chip(ctx, x + 8, ry, w - 16, 17, C.plum, 2); rect(ctx, x + 8, ry + 2, 3, 13, d.open ? d.color : C.violet);
      art.text(ctx, d.title, x + 15, ry + 5, { ...small, color: full ? C.yellow : d.open ? C.cream : C.lilac });
      let cx = x + 134;
      if (!d.open) { prizeIcon(ctx, 'lucchetto', cx, ry + 4, { color: C.lilac }); art.text(ctx, `Chiave di ${d.key}`, cx + 14, ry + 5, { ...small, color: C.lilac }); return; }
      for (const c of guide.counts(l.id)) {
        prizeIcon(ctx, c.kind, cx, ry + 4, { color: c.kind === 'chiave' ? C.orange : c.grade ? GRADE_COLORS[c.grade] : TINTS[c.kind], on: c.n > 0 });
        if (c.of > 1) art.text(ctx, `${c.n}`, cx + 13, ry + 5, { ...small, color: c.n === c.of ? C.yellow : C.cream });
        cx += c.of > 1 ? 31 : 17;
      }
      prizeIcon(ctx, 'cristalli', cx + 4, ry + 4, { color: TINTS.cristalli, on: !!doneOf(g, `cristalli:${l.id}`) });
    });
    const y1 = y + 106;
    // Le reliquie si contano per grado, e prendono il posto di tre numeri.
    count.forEach((c, i) => {
      const cx = x + 12 + [0, 54, 144, 206][i];
      if (c.grades) { drawGrades(ctx, art, c.grades, cx, y1 + 1); return; }
      prizeIcon(ctx, c.kind, cx, y1 + 1, { color: TINTS[c.kind], on: c.n > 0 });
      art.text(ctx, `${c.n}/${c.of}`, cx + 14, y1 + 2, { ...small, color: c.n === c.of ? C.yellow : C.cream });
    });
    let gx = x + 12;
    for (const e of GEMS) { prizeIcon(ctx, 'gemma', gx, y1 + 22, { color: e.color, on: !!g.gems[e.id] }); gx += 15; }
    prizeIcon(ctx, 'finale', gx + 6, y1 + 22, { color: '#ff9a4a', on: g.final > 0 });
    const state = !g.final ? `Chiavi per il finale: ${guide.keys} su ${LANDS.length}` : !left ? 'Hai vinto tutte le prove!' : `${FINAL_NAME} ${BEATEN}! ${left === 1 ? 'Resta 1 prova' : `Restano ${left} prove`}`;
    art.text(ctx, state, x + w - 12, y1 + 23, { ...small, color: g.final ? C.yellow : C.sand, align: 'right' });
  }

  function rider(ctx) {
    const x = 294, y = 34, w = 176, h = 150;
    board(ctx, x, y, w, h, { accent: goal?.color ?? C.teal, alpha: 0.94 });
    const { by } = standKart(flow.rider(0).body, tallOf(set.frames), { by: y + 92, top: 2, drop: 6, max: 1 });
    shadowBlob(ctx, x + w / 2, by, 60);
    drawKart(ctx, art, set, t * 5, x + w / 2, by, 1);
    // Prima del finale la prossima cosa da fare; dopo, ciò che resta da vincere, e a tutto vinto ciò che manca al 101%.
    const g = guide.giro, next = !g.final && goal, head = next ? 'Prossima prova' : left ? 'Da vincere ancora' : guide.percent <= 100 ? 'Per il 101%' : 'Avventura al 101%';
    const lines = next ? [goal.title, goal.goal, ...(goal.land && goal.land !== g.land ? [landName(goal.land)] : [])] : left ? [leftText(g)] : guide.percent > 100 ? relicsLeft(relicsAt(g, 3)) : [`Reliquie almeno d'oro: ${relicsAt(g, 2)} su ${TRACKS.length}`];
    art.text(ctx, head, x + w / 2, y + 104, { ...small, color: C.lilac, align: 'center' });
    lines.flatMap((l, i) => wrapText(art, l, w - 16, small).map((text) => [text, i ? C.sand : C.white])).slice(0, 3).forEach(([text, color], n) => art.text(ctx, text, x + w / 2, y + 117 + n * 10, { ...small, color, align: 'center' }));
  }

  return {
    get music() { return flow.giro.giro.land; },
    enter() { t = 0; flow.giro.enterHome(); scene.set('alba'); read(); set = ride(art, flow.rider(0)); nav.sel = 'go'; },
    update(dt) {
      t += dt;
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') app.go('main');
      else if (ev.id === 'cc' && ev.type !== 'move') { const list = GIRO_CLASSES.map((c) => c.cc), n = list.length; flow.giro.setCc(list[(list.indexOf(guide.cc) + (ev.type === 'left' ? n - 1 : 1)) % n]); read(); }
      else if (ev.type === 'ok') ({ go: () => flow.giro.begin(), rider: () => flow.giro.begin({ choose: true }), who: () => app.go('accounts', { from: 'giro' }) })[ev.id]?.();
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.15);
      nav.begin();
      progress(ctx); rider(ctx);
      // Dopo il riquadro: un pilota alto sporge, ma non copre il nome.
      chrome.header(ctx, nav, 'Avventura', { help: 'giro', accent: C.yellow, t, sub: save.active.name });
      const many = save.accounts.length > 1;
      chrome.button(ctx, nav, 'go', fresh ? 'Inizia' : 'Continua', 10, 190, 276, 25, { font: 'big', color: C.orange });
      chrome.row(ctx, nav, 'cc', 'Cilindrata', `${guide.cc}cc`, 294, 192, 176, { valueW: 88 });
      const w = many ? 135 : 276, ids = [['rider', `${PILOT} e kart`], ...(many ? [['who', 'Cambia account']] : [])];
      ids.forEach(([id, label], i) => chrome.button(ctx, nav, id, label, 10 + i * (w + 6), 223, w, 20, { to: { up: 'go' } }));
      board(ctx, 294, 214, 176, 28);
      art.text(ctx, classText(guide.cc), 382, 224, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
      chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', 'Menu']]);
      nav.end();
    },
  };
}

/** La prima volta: tre schede corte. L'ultima fa scegliere la cilindrata, le altre si saltano con un tasto. */
export function createGiroIntro(app) {
  const { art, input, audio, chrome, scene, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, page = 0, rivals = [], me = null;
  const turn = (d) => { page += d; t = 0; nav.sel = page === 2 ? `cc:${flow.giro.giro.cc}` : 'next'; input.flush(); };

  const PAGES = [
    (ctx) => {
      const gate = art.toCanvas(art.gate({ kind: 'pista', id: 'prato', theme: 'prato', color: '#8be05a', open: true }, t));
      const k = 164 / gate.height; ctx.drawImage(gate, Math.round(118 - gate.width * k / 2), 50, Math.round(gate.width * k), 164);
      shadowBlob(ctx, 118 + 104, 214, 58); drawKart(ctx, art, me, 2 + Math.sin(t) * 0.6, 118 + 104, 214, 1);
      art.text(ctx, 'Come si gioca', 292, 62, { color: C.yellow, shadow: C.ink, font: 'big' });
      wrapText(art, 'Guida fino a un portale e fermati davanti per entrare: dentro c\'è una gara, un boss o una sfida.', 168, small).forEach((l, i) => art.text(ctx, l, 292, 84 + i * 12, { color: C.white, shadow: C.ink, font: 'small' }));
      wrapText(art, 'In pausa trovi l\'elenco di tutte le prove.', 168, small).forEach((l, i) => art.text(ctx, l, 292, 130 + i * 12, { color: C.sand, shadow: C.ink, font: 'small' }));
    },
    (ctx) => {
      rivals.forEach((set, i) => { const x = 75 + i * 110, y = 150, up = ease.back((t - i * 0.12) / 0.35); if (up <= 0) return; shadowBlob(ctx, x, y, 60); drawKart(ctx, art, set, 14 + Math.sin(t * 1.4 + i) * 2, x, y - Math.abs(Math.sin(t * 3 + i)) * 3 - (1 - up) * 120, 1); });
      board(ctx, 10, 170, W - 20, 50, { accent: C.yellow });
      drawStory(ctx, art, 22, 187, W - 44, Math.floor(t / 0.35));
    },
    (ctx) => {
      art.text(ctx, 'Scegli la cilindrata', W / 2, 46, { color: C.yellow, shadow: C.ink, align: 'center', font: 'big' });
      GIRO_CLASSES.forEach(({ cc }, i) => {
        const id = `cc:${cc}`, c = CLASSES.find((e) => e.id === String(cc)), y = 66 + i * 35, sel = nav.zone(id, 66, y, 348, 33);
        plate(ctx, 66, y, 348, 32, { sel });
        art.text(ctx, c.name, 80, y + 5, { color: sel ? C.ink : C.cream, shadow: null, font: 'big' });
        art.text(ctx, classText(cc).split(': ')[1], 400, y + 7, { ...small, color: sel ? C.wine : C.lilac, align: 'right' });
        art.text(ctx, c.desc, 80, y + 19, { ...small, color: sel ? C.wine : C.sand });
      });
      art.text(ctx, 'La cilindrata si cambia anche dalla pausa. I premi sono gli stessi.', W / 2, 213, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
    },
  ];

  return {
    music: LANDS[0].id,
    enter() { t = 0; page = 0; scene.set('alba'); me = ride(art, flow.rider(0)); rivals = RIVALS.map((r) => ride(art, rivalPlayer(r.id))); turn(0); },
    get page() { return page; },
    update(dt) {
      t += dt;
      const ev = nav.update();
      if (ev?.type === 'back') { if (page) turn(-1); else app.go('driver'); }
      else if (ev?.type === 'ok') { if (page < 2) turn(1); else if (ev.id?.startsWith('cc:')) flow.giro.ready(+ev.id.slice(3)); }
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.35);
      nav.begin();
      chrome.header(ctx, nav, 'Avventura', { accent: C.yellow, t, sub: `${page + 1} di ${PAGES.length}` });
      PAGES[page](ctx);
      if (page < 2) chrome.button(ctx, nav, 'next', 'Avanti', W / 2 - 60, 232, 120, 20, { color: C.orange });
      chrome.footer(ctx, [...(page < 2 ? [] : [['move', 'Scegli']]), ['ok', page < 2 ? 'Avanti' : 'Si parte'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
