// Il Passaporto: chi sei, che cosa hai fatto, che cosa ti manca. Cinque pagine, la prima con pochi numeri grandi.
// Legge solo l'account; l'unica cosa che ci si cambia è il titolo. Contratto: docs/CONTRATTI.md, sezione 25.
import { CHARACTERS, CUPS, GEMS, KARTS, MEDAL_CC, RIVALS, TICK, TRACKS } from '/shared/constants.js';
import { FEATS, REAL_RACE, featOf, featsDone, titleName, titlesOf } from '/shared/progress/feats.js';
import { favorite, rivalries, tracksByPlace } from '/shared/progress/stats.js';
import { shinyOf } from '/shared/garage.js';
import { C, W, RANK_COLORS, board, chip, drawKart, ease, face, fitText, plate, rect, ride, shadowBlob, star, wrapText } from './kit.js';
import { standKart, tallOf } from './kart-stand.js';
import { createFocus } from './focus.js';
import { drawVeil } from './scenery.js';
import { drawMedal, drawMedals } from './medal-art.js';
import { prizeIcon } from './prize-icons.js';
import { CLASSES } from '../game/setup.js';
import { dressed } from '../game/account.js';
import { giroFor } from '../game/own.js';
import { fmtTime, others } from '../game/format.js';
import { PILOT, PILOTS } from './words-own.js';

const TABS = [['io', 'Riepilogo'], ['numeri', 'Statistiche'], ['imprese', 'Obiettivi'], ['medaglie', 'Medaglie'], ['bacheca', 'Bacheca']];
const TAB = { x: 8, y: 34, w: 93, h: 18 }, TOP = 58, SMALL = { shadow: null, font: 'small' };
// La fila dello shiny in bacheca: un posto a pilota, centrata.
const shinyStep = Math.min(25, Math.floor(450 / CHARACTERS.length)), shinyX = 12 + Math.floor((450 - CHARACTERS.length * shinyStep) / 2);
const pilot = PILOT.toLowerCase();
const nameIn = (list, id) => list.find((e) => e.id === id)?.name || '';
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
const one = (n, s, p) => `${thousands(n)} ${n === 1 ? s : p}`;
const span = (ticks) => { const m = Math.floor(ticks / TICK / 60); return m < 60 ? `${m} min` : `${thousands(Math.floor(m / 60))} h ${m % 60} min`; };

export function createPassport(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio }), shades = new Map();
  let t = 0, page = 'io', a = null, giro = null, set = null, sets = null, look = null;

  /** La sagoma scura di ciò che ancora manca. */
  function shade(key, img) {
    if (!shades.has(key)) {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#3d2f70'; g.fillRect(0, 0, c.width, c.height);
      shades.set(key, c);
    }
    return shades.get(key);
  }
  const tab = () => `t:${page}`;
  function wearTitle(id) { save.update(a.code, () => ({ title: id })); a = save.active; }
  function turnTitle(d) {
    const list = ['', ...titlesOf(a).map((f) => f.id)];
    wearTitle(list[(Math.max(0, list.indexOf(a.title)) + d + list.length) % list.length]);
  }

  // --- in breve ------------------------------------------------------------------------------------------------------
  function drawMe(ctx) {
    const { stats } = a, done = featsDone(a).length, medals = TRACKS.filter((k) => a.medals[k.id]).length;
    board(ctx, 8, TOP, 174, 190, { accent: C.teal, alpha: 0.95 });
    const { scale, by } = standKart(a.profile.picks[0].body, tallOf(set.frames), { by: TOP + 148, top: TOP - 2, drop: 7, max: 1.5 });
    shadowBlob(ctx, 95, by, 46 * scale);
    drawKart(ctx, art, set, t * 5, 95, by, scale);
    // Il nome dopo il kart, e su una targhetta quando un cappello alto arriva fin lì.
    const nw = Math.ceil(art.measure(a.name, { font: 'big' })) + 12;
    if (by - tallOf(set.frames) * scale < TOP + 26) chip(ctx, Math.round(95 - nw / 2), TOP + 8, nw, 18, C.ink, 2);
    art.text(ctx, a.name, 95, TOP + 11, { color: C.yellow, shadow: C.ink, align: 'center', font: 'big' });
    if (titlesOf(a).length) chrome.row(ctx, nav, 'title', 'Titolo', titleName(a.title) || 'Nessuno', 14, TOP + 163, 162, { h: 19, valueW: 92, to: { up: tab(), down: tab() } });
    else art.text(ctx, 'Ogni obiettivo ti dà un titolo', 95, TOP + 168, { ...SMALL, color: C.lilac, align: 'center' });
    const cell = (i, big, label, small, color) => {
      const x = 190 + (i % 2) * 142, y = TOP + (i >> 1) * 70, inn = ease.out((t - i * 0.05) / 0.25);
      board(ctx, x, y + Math.round((1 - inn) * 20), 138, 66, { accent: color, alpha: 0.95 });
      if (inn < 1) return;
      const w = art.text(ctx, big, x + 11, y + 11, { color: C.white, shadow: C.plum, font: 'big', scale: 2 });
      // Accanto al numero grande, o sotto se il numero è lunghissimo.
      const under = art.text(ctx, label, x + 11, y + 46, { ...SMALL, color }), beside = 17 + w + art.measure(small, { font: 'small' }) <= 130;
      if (small) art.text(ctx, small, x + (beside ? 17 + w : 15 + under), y + (beside ? 25 : 46), { ...SMALL, color: C.lilac });
    };
    cell(0, thousands(stats.wins), stats.wins === 1 ? 'Vittoria' : 'Vittorie', `su ${thousands(stats.races)}`, C.yellow);
    cell(1, `${giro.giro}%`, 'Avventura', '', C.orange);
    cell(2, String(done), done === 1 ? 'Obiettivo' : 'Obiettivi', `su ${FEATS.length}`, C.pink);
    cell(3, String(medals), 'Piste con medaglia', `su ${TRACKS.length}`, C.teal);
    board(ctx, 190, TOP + 140, 280, 50, { alpha: 0.95 });
    const best = tracksByPlace(stats)[0], fav = favorite(stats.byChar), c = stats.comeback;
    const lines = [
      fav ? [`Il tuo ${pilot}`, `${nameIn(CHARACTERS, fav)}, ${one(stats.byChar[fav].n, 'gara', 'gare')}`] : [`Il tuo ${pilot}`, 'nessuno, per ora'],
      best ? ['La tua pista', nameIn(TRACKS, best.id)] : ['La tua pista', 'nessuna, per ora'],
      c ? ['Rimonta migliore', `da ${c.from}° a 1°, ${nameIn(TRACKS, c.trackId)}`] : ['Rimonta migliore', 'nessuna, per ora'],
    ];
    lines.forEach(([l, v], i) => { const y = TOP + 146 + i * 14; art.text(ctx, l, 199, y, { ...SMALL, color: C.lilac }); art.text(ctx, v, 288, y, { ...SMALL, color: C.cream }); });
  }

  // --- numeri --------------------------------------------------------------------------------------------------------
  function drawStats(ctx) {
    const { stats } = a, tracks = tracksByPlace(stats), best = tracks[0], worst = tracks.length > 1 ? tracks.at(-1) : null, fav = favorite(stats.byChar), kart = favorite(stats.byBody);
    const mean = (e) => `${nameIn(TRACKS, e.id)}, in media ${e.place.toFixed(1).replace('.', ',')}°`, of = (e) => (e.n ? `${one(e.w, 'vinta', 'vinte')} su ${thousands(e.n)}` : 'nessuna');
    const rows = [
      ['Gare', stats.races ? `${thousands(stats.races)}, ${one(stats.wins, 'vinta', 'vinte')}, ${one(stats.podiums, 'podio', 'podi')}` : 'nessuna'], ['Gare in LAN', of({ n: stats.lanRaces, w: stats.lanWins })], ['Battaglie', of(stats.battles)], ['Eliminazioni', of(stats.knockouts)],
      ['Tempo in pista', span(stats.ticks)], ['Monete guadagnate', thousands(a.wallet.earned)],
      [`${PILOT} preferito`, fav ? `${nameIn(CHARACTERS, fav)}, ${of(stats.byChar[fav])}` : 'nessuno'], ['Kart preferito', kart ? `${nameIn(KARTS, kart)}, ${of(stats.byBody[kart])}` : 'nessuno'],
      ['Pista migliore', best ? mean(best) : 'nessuna'], ['Pista peggiore', worst ? mean(worst) : best ? 'corri su un\'altra pista' : 'nessuna'],
      ['Rimonta migliore', stats.comeback ? `da ${stats.comeback.from}° a 1°, ${nameIn(TRACKS, stats.comeback.trackId)}` : 'nessuna'],
    ];
    board(ctx, 8, TOP, 306, 190, { accent: C.blue, alpha: 0.95 });
    rows.forEach(([label, value], i) => {
      const y = TOP + 11 + i * 16;
      if (i % 2 === 0) rect(ctx, 12, y - 4, 298, 16, '#2a1f52');
      art.text(ctx, label, 18, y, { ...SMALL, color: C.sand }); art.text(ctx, fitText(art, value, 186, { font: 'small' }), 122, y, { ...SMALL, color: C.white });
    });
    board(ctx, 320, TOP, 152, 190, { accent: C.pink, alpha: 0.95 });
    art.text(ctx, 'Scontri diretti', 330, TOP + 9, { ...SMALL, color: C.pink });
    const list = rivalries(stats);
    if (!list.length) wrapText(art, 'Qui vedi quante volte hai battuto ogni altro giocatore e quante hai perso. Contano le gare in LAN e sullo stesso schermo.', 134, { font: 'small' }).forEach((l, i) => art.text(ctx, l, 330, TOP + 30 + i * 12, { ...SMALL, color: C.cream }));
    list.slice(0, 9).forEach((d, i) => {
      const y = TOP + 25 + i * 17, w = 132, mine = Math.round((d.w / (d.w + d.l)) * w);
      art.text(ctx, d.name || 'Senza nome', 330, y, { ...SMALL, color: C.cream }); art.text(ctx, `${d.w} a ${d.l}`, 462, y, { ...SMALL, color: d.w > d.l ? C.green : d.w < d.l ? C.pink : C.yellow, align: 'right' });
      rect(ctx, 330, y + 10, w, 3, C.wine); rect(ctx, 330, y + 10, mine, 3, C.green);
    });
    if (list.length > 9) art.text(ctx, `e ${others(list.length - 9)}`, 396, TOP + 178, { ...SMALL, color: C.lilac, align: 'center' });
  }

  // --- imprese -------------------------------------------------------------------------------------------------------
  function drawFeats(ctx) {
    FEATS.forEach((f, i) => {
      const x = 8 + (i % 2) * 233, y = TOP + (i >> 1) * 19, on = !!a.feats[f.id], worn = a.title === f.id;
      const sel = nav.zone(`f:${f.id}`, x, y, 231, 19, { to: { ...(i < 2 ? { up: tab() } : {}), ...(i > FEATS.length - 3 ? { down: tab() } : {}) } });
      plate(ctx, x, y, 229, 16, { sel, screws: false, ...(sel ? {} : on ? { fill: C.violet, light: C.lilac } : { fill: C.night, light: C.plum }) });
      star(ctx, x + 7, y + 4, on, sel ? C.wine : C.yellow);
      art.text(ctx, f.name, x + 21, y + 3, { ...SMALL, color: sel ? C.ink : on ? C.white : C.lilac });
      if (worn) art.text(ctx, 'il tuo titolo', x + 221, y + 3, { ...SMALL, color: sel ? C.wine : C.yellow, align: 'right' });
    });
    board(ctx, 8, TOP + 118, 464, 73, { accent: C.pink, alpha: 0.95 });
    const f = nav.sel?.startsWith('f:') && featOf(nav.sel.slice(2)), y = TOP + 126;
    if (f) {
      art.text(ctx, f.name, 18, y, { color: C.yellow, shadow: C.ink, font: 'big' });
      art.text(ctx, a.feats[f.id] ? 'Raggiunto' : f.lan ? 'Da raggiungere, anche in LAN' : 'Da raggiungere', 462, y + 2, { ...SMALL, color: a.feats[f.id] ? C.green : C.sand, align: 'right' });
      wrapText(art, f.text, 440, { font: 'small' }).forEach((l, i) => art.text(ctx, l, 18, y + 18 + i * 11, { ...SMALL, color: C.cream }));
    } else {
      art.text(ctx, `${featsDone(a).length} su ${FEATS.length}`, 18, y, { color: C.yellow, shadow: C.ink, font: 'big' });
      art.text(ctx, 'Ogni obiettivo raggiunto ti dà un titolo da mostrare accanto al nome.', 18, y + 18, { ...SMALL, color: C.cream });
    }
    wrapText(art, REAL_RACE, 440, { font: 'small' }).forEach((l, i) => art.text(ctx, l, 18, y + 37 + i * 11, { ...SMALL, color: C.lilac }));
  }

  // --- medaglie ------------------------------------------------------------------------------------------------------
  function drawMedalPage(ctx) {
    const w = Math.floor(464 / CUPS.length);
    CUPS.forEach((cup, c) => {
      art.text(ctx, cup.name, 8 + c * w + w / 2 - 2, TOP, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
      cup.tracks.forEach((id, i) => {
        const x = 8 + c * w, y = TOP + 13 + i * 27, grade = a.medals[id] || 0;
        const sel = nav.zone(`m:${id}`, x, y, w, 27, { to: { ...(i ? {} : { up: tab() }), ...(i === cup.tracks.length - 1 ? { down: tab() } : {}) } });
        plate(ctx, x, y, w - 4, 23, { sel, screws: false, ...(sel ? {} : grade ? { fill: C.violet, light: C.lilac } : { fill: C.night, light: C.plum }) });
        drawMedal(ctx, x + 7, y + 4, grade || 1, grade > 0);
        art.text(ctx, nameIn(TRACKS, id), x + 24, y + 6, { ...SMALL, color: sel ? C.ink : grade ? C.white : C.lilac });
      });
    });
    board(ctx, 8, TOP + 124, 464, 67, { accent: C.teal, alpha: 0.95 });
    const id = nav.sel?.startsWith('m:') && nav.sel.slice(2), y = TOP + 132;
    if (!id) {
      art.text(ctx, 'Prova a tempo, tre giri', 18, y, { color: C.yellow, shadow: C.ink, font: 'big' });
      wrapText(art, `A ${MEDAL_CC}cc ogni pista ha quattro medaglie. Per l'ultima devi battere il maestro: puoi correre contro il suo fantasma.`, 440, { font: 'small' }).forEach((l, i) => art.text(ctx, l, 18, y + 19 + i * 12, { ...SMALL, color: C.cream }));
      return;
    }
    const rec = save.record(id, String(MEDAL_CC)).total;
    art.text(ctx, nameIn(TRACKS, id), 18, y, { color: C.yellow, shadow: C.ink, font: 'big' });
    drawMedals(ctx, art, id, a.medals[id] || 0, 18, y + 19, 330);
    const who = rec && (rec.by?.code === a.code ? '' : `, di ${save.timeBy(rec)}`);
    art.text(ctx, rec ? `Record su questo computer: ${fmtTime(rec.ticks)}${who}` : 'Nessun tempo su questo computer', 18, y + 41, { ...SMALL, color: C.lilac });
  }

  // --- bacheca -------------------------------------------------------------------------------------------------------
  /** Chiave e gemma, piccole: il colore dice quale, la sagoma scura che manca. */
  function drawKey(ctx, x, y, color) { chip(ctx, x, y, 12, 12, C.ink, 3); chip(ctx, x + 1, y + 1, 10, 10, color, 3); rect(ctx, x + 4, y + 4, 4, 4, C.ink); rect(ctx, x + 4, y + 11, 5, 14, C.ink); rect(ctx, x + 5, y + 11, 3, 13, color); rect(ctx, x + 8, y + 17, 4, 3, color); rect(ctx, x + 8, y + 21, 3, 3, color); }
  function drawGem(ctx, x, y, color, on) {
    const rows = [[4, 12], [2, 16], [0, 20], [0, 20], [1, 18], [2, 16], [3, 14], [4, 12], [5, 10], [6, 8], [7, 6], [8, 4], [9, 2]];
    rows.forEach(([dx, w], i) => { rect(ctx, x + dx - 1, y + i * 2 - 1, w + 2, 4, C.ink); });
    rows.forEach(([dx, w], i) => { rect(ctx, x + dx, y + i * 2, w, 2, color); if (on && i > 1) rect(ctx, x + dx + 2, y + i * 2, Math.max(1, w >> 2), 2, 'rgba(255,255,255,.45)'); });
    if (on) rect(ctx, x + 5, y + 1, 8, 2, '#ffffff');
  }
  const DARK = '#3d2f70';
  function drawShelf(ctx) {
    const g = a.giro, plank = (y) => { rect(ctx, 8, y, 464, 4, C.ink); rect(ctx, 9, y, 462, 2, '#8a5a3a'); rect(ctx, 9, y + 2, 462, 1, '#5e3a2a'); };
    board(ctx, 8, TOP - 2, 464, 148, { alpha: 0.95 });
    look = null;
    const spot = (id, x, y, w, h, name, text, to) => {
      const sel = nav.zone(`b:${id}`, x, y, w, h, to ? { to } : {});
      if (sel) { chip(ctx, x, y, w, h, C.violet, 3); look = [name, text]; }
      return sel;
    };
    // Da una fila all'altra si passa a ciò che sta sotto, non a ciò che è più vicino: le file hanno passi diversi.
    const prizes = KARTS.filter((k) => k.unlock), wide = Math.floor(456 / prizes.length), at = (list, x, x0, step) => list[Math.max(0, Math.min(list.length - 1, Math.floor((x - x0) / step)))].id;
    const top = (x) => ({ up: tab(), down: `b:v:${at(prizes, x, 12, wide)}` });
    // Coppe: la migliore sullo scaffale, una tacca per cilindrata.
    CUPS.forEach((cup, i) => {
      const x = 14 + i * 58, won = CLASSES.map((c) => a.trophies[`${cup.id}:${c.id}`]), best = Math.min(...won.map((w) => w?.rank ?? 9)), img = art.cup(cup.id, best < 9 ? best : 1);
      const missing = CLASSES.filter((_, k) => won[k]?.rank !== 1).map((c) => c.name);
      spot(`c:${cup.id}`, x, TOP + 1, 56, 68, cup.name, missing.length ? `L'oro manca a: ${missing.join(', ')}.` : 'Oro a tutte le cilindrate.', top(x + 28));
      const s = 48 / img.height; ctx.imageSmoothingEnabled = false;
      ctx.drawImage(best < 9 ? img : shade(`c:${cup.id}`, img), Math.round(x + 28 - (img.width * s) / 2), TOP + 5, Math.round(img.width * s), 48);
      won.forEach((w, k) => { chip(ctx, x + 6 + k * 9, TOP + 59, 8, 8, C.ink, 1); rect(ctx, x + 7 + k * 9, TOP + 60, 6, 6, w ? RANK_COLORS[w.rank - 1] : DARK); });
    });
    // Chiavi dei rivali.
    RIVALS.filter((r) => r.land).forEach((r, i) => {
      const x = 206 + i * 40, on = !!g?.rivals?.[r.id], name = nameIn(CHARACTERS, r.char);
      spot(`k:${r.id}`, x, TOP + 20, 28, 49, `Chiave: ${name}`, on ? 'Il boss è battuto.' : `La vinci battendo ${name} nell\'Avventura.`, top(x + 14)); drawKey(ctx, x + 8, TOP + 34, on ? CHARACTERS.find((c) => c.id === r.char).colors[2] : DARK);
    });
    GEMS.forEach((e, i) => { const x = 330 + i * 34, on = !!g?.gems?.[e.id]; spot(`g:${e.id}`, x, TOP + 20, 32, 49, e.name, on ? 'Vinta nell\'Avventura.' : 'Vinci la sua coppa nell\'Avventura.', top(x + 16)); drawGem(ctx, x + 6, TOP + 36, on ? e.color : DARK, on); });
    plank(TOP + 70);
    // Kart da vincere.
    prizes.forEach((k, i) => {
      const w = wide, x = 12 + i * w, on = giro.karts.includes(k.id), sp = sets.get(k.id).frames[on ? Math.round(t * 5) % 24 : 14], img = art.toCanvas(sp);
      const left = k.unlock.kind === 'lan' && !on ? ` Sei a ${Math.min(a.stats.lanRaces, k.unlock.n)}.` : '';
      spot(`v:${k.id}`, x, TOP + 76, w - 2, 46, k.name, on ? 'È tuo.' : `${k.hint}.${left}`, { down: `b:s:${at(CHARACTERS, x + w / 2, shinyX, shinyStep)}` });
      // Modellini: la metà esatta, sfumata, così si vedono interi.
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(on ? img : shade(`v:${k.id}`, img), Math.round(x + w / 2 - sp.ax / 2), Math.round(TOP + 120 - sp.ay / 2), sp.w / 2, sp.h / 2);
      ctx.imageSmoothingEnabled = false;
    });
    plank(TOP + 123);
    CHARACTERS.forEach((c, i) => {
      const x = shinyX + i * shinyStep, s = shinyOf(a, c.id);
      spot(`s:${c.id}`, x, TOP + 127, shinyStep - 1, 18, `${c.name} shiny`, s.ready ? 'Già vinto: attivalo nel Garage.' : `Caselle vinte: ${s.done.length} su ${s.total}.`, { up: `b:v:${at(prizes, x + 12, 12, wide)}`, down: tab() });
      const img = s.ready ? face(art, { char: c.id, shiny: true }, 16) : art.portrait(c.id, 16);
      ctx.drawImage(s.ready ? img : shade(`s:${c.id}`, img), x + 4, TOP + 128);
      if (!s.ready && s.done.length) { rect(ctx, x + 4, TOP + 143, 16, 1, C.ink); rect(ctx, x + 4, TOP + 143, Math.round((16 * s.done.length) / s.total), 1, '#7fe9ff'); }
    });
    board(ctx, 8, TOP + 150, 464, 41, { accent: C.yellow, alpha: 0.95 });
    const [name, text] = look || ['La tua bacheca', `Coppe, chiavi, gemme, kart e ${PILOTS} shiny. Le sagome scure sono quelle che ti mancano.`];
    art.text(ctx, name, 18, TOP + 157, { color: C.yellow, shadow: C.ink, font: 'big' }); art.text(ctx, fitText(art, text, 444, { font: 'small' }), 18, TOP + 175, { ...SMALL, color: C.cream });
  }

  /** Dove si entra in una pagina scendendo dalle linguette. */
  const DOOR = { io: () => (titlesOf(a).length ? 'title' : null), numeri: () => null, imprese: () => `f:${FEATS[0].id}`, medaglie: () => `m:${TRACKS[0].id}`, bacheca: () => `b:c:${CUPS[0].id}` };
  const FLOOR = { io: DOOR.io, numeri: () => null, imprese: () => `f:${FEATS.at(-2).id}`, medaglie: () => `m:${CUPS[0].tracks.at(-1)}`, bacheca: () => `b:s:${CHARACTERS[0].id}` };
  const DRAW = { io: drawMe, numeri: drawStats, imprese: drawFeats, medaglie: drawMedalPage, bacheca: drawShelf };

  return {
    music: 'menu',
    enter({ page: first = 'io' } = {}) {
      t = 0; page = first; a = save.active; giro = giroFor(a); set = ride(art, dressed(a)); nav.sel = tab(); scene.set('tramonto');
      sets ||= new Map(KARTS.filter((k) => k.unlock).map((k) => [k.id, art.kart(RIVALS.find((r) => r.body === k.id)?.char || CHARACTERS[0].id, k.id)]));
    },
    /** Apre una pagina: io, numeri, imprese, medaglie, bacheca. */
    show(id) { page = id; t = 0; nav.sel = tab(); },
    update(dt) {
      t += dt;
      const ev = nav.update();
      if (nav.sel?.startsWith('t:') && nav.sel !== tab()) { page = nav.sel.slice(2); t = 0; }
      if (!ev) return;
      if (ev.type === 'back') { if (nav.sel === tab() || !nav.sel) app.go('main'); else nav.sel = tab(); return; }
      if (ev.id === 'title' && (ev.type === 'left' || ev.type === 'right')) { turnTitle(ev.type === 'left' ? -1 : 1); return; }
      if (ev.type !== 'ok') return;
      const [what, id] = ev.id.split(':');
      if (what === 't') nav.sel = DOOR[page]() || nav.sel;
      else if (what === 'f') { if (a.feats[id]) wearTitle(a.title === id ? '' : id); else audio.sfx('errore'); }
      else if (what === 'm') flow.trialOn(id);
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.25);
      nav.begin();
      chrome.header(ctx, nav, 'Profilo', { help: 'passport', accent: C.yellow, t, sub: a.name });
      TABS.forEach(([id, label], i) => {
        const x = TAB.x + i * TAB.w, on = page === id, foc = nav.zone(`t:${id}`, x, TAB.y, TAB.w, TAB.h + 2, { to: { left: `t:${TABS[(i + TABS.length - 1) % TABS.length][0]}`, right: `t:${TABS[(i + 1) % TABS.length][0]}`, ...(on ? { down: DOOR[id]() || `t:${id}`, up: FLOOR[id]() || `t:${id}` } : {}) } });
        plate(ctx, x, TAB.y, TAB.w - 5, TAB.h - 2, { sel: foc, screws: false, ...(on && !foc ? { fill: C.orange, light: C.cream, shade: C.wine } : {}) });
        art.text(ctx, label, x + (TAB.w - 5) / 2, TAB.y + 3, { ...SMALL, color: on || foc ? C.ink : C.cream, align: 'center' });
      });
      DRAW[page](ctx);
      const [what, id] = (nav.sel || '').split(':'), act = what === 'm' ? 'Corri' : what === 'f' && a.feats[id] ? (a.title === id ? 'Rimuovi titolo' : 'Usa titolo') : what === 't' && DOOR[page]() ? 'Entra' : '';
      chrome.footer(ctx, what === 'title' ? [['side', 'Cambia titolo'], ['back', 'Alle pagine']] : [what === 't' ? ['side', 'Pagina'] : ['arrows', 'Scegli'], ...(act ? [['ok', act]] : []), ['back', what === 't' ? 'Menu' : 'Alle pagine']]);
      nav.end();
    },
  };
}
