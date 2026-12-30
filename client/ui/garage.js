// Il Garage: si sceglie un pilota, si prova addosso qualunque cosa e solo dopo si paga. Conti e regole stanno in shared/garage.js.
import { CHARACTERS, RARITIES, SHINY, TRACKS } from '/shared/constants.js';
import { KINDS, articleFor, stateOf, canBuy, buy, wear, wonHow, lookFor, shinyOf } from '/shared/garage.js';
import { SHINY_TRACKS } from '/shared/progress/shiny.js';
import { C, W, plate, board, chip, rect, face, drawKart, shadowBlob, wrapText, ease } from './kit.js';
import { pilotOf, cycle, pilotVoice } from './pilots.js';
import { standKart, tallOf } from './kart-stand.js';
import { createFocus } from './focus.js';
import { hornSound } from '../audio/sfx-defs.js';
import { isStill } from '../render/aura.js';
import { SHIFTY, hueNow } from '../art/cangiante.js';
import { css } from '../art/pix.js';
import { drawVeil } from './scenery.js';
import { createDialog, drawTick } from '../net/ui-parts.js';
import { GIVES, HINT_OWN, PILOT } from './words-own.js';

const VIEW = { x: 8, y: 34, w: 182, h: 216 }, TAB = { x: 198, y: 36, w: 76, h: 19 }, CELL = { x: 282, y: 36, w: 94, h: 17, rows: 9 }, INFO = { x: 198, y: 194, w: 272, h: 56 };
/** Le schede, nell'ordine in cui si scendono. Lo shiny sta tra le rarità: è il gradino che non si compra. */
const TABS = [['rarity', 'Rarità'], ...['hat', 'eyes', 'paint', 'livery', 'charm', 'horn', 'party'].filter((k) => KINDS[k]?.list.length).map((k) => [k, KINDS[k].name])];
/** Attorno a che angolo dondola l'anteprima: le rarità si vedono da dietro, gli occhi davanti. Il resto gira. */
const FACING = { rarity: 0, eyes: 12 };
/** Angoli che bastano a sapere quanto è alto un kart col suo pilota, qualunque sia la posa. */
const TURN = [0, 4, 8, 12, 16, 20];
const HINT = {
  ...HINT_OWN, paint: 'Il colore della carrozzeria.', livery: 'Un disegno sopra la tinta.',
  charm: 'Dondola in cima all\'antenna.', horn: 'Suona col tasto degli oggetti, quando non ne hai.', party: 'Che cosa vola quando tagli il traguardo.',
};
const pilot = PILOT.toLowerCase();
const DUST = ['#fffad6', '#ffe26e', '#ffd23e'];
/** Il nome corto di una pista: la prima parola basta a riconoscerla. */
const trackName = (id) => TRACKS.find((t) => t.id === id).name.split(' ')[0];
const coins = (n) => `${n} ${n === 1 ? 'moneta' : 'monete'}`;

export function createGarage(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio }), dialog = createDialog({ art, input, audio, chrome });
  let t = 0, from = 'main', char = '', kind = 'rarity', tried = null, glow = 0;

  const me = () => save.active, worn = () => lookFor(me(), char), body = () => me().profile.picks[0].body;
  /** Il vestito in mostra: quello di adesso con sopra ciò che si sta provando. */
  const shownLook = () => ({ ...worn(), ...(tried ? { [tried.key]: tried.value } : {}) });

  /** Le caselle di una scheda: {id, key, value, name, article}. Ciò che hanno tutti non ha articolo. */
  function cells(k = kind) {
    if (k !== 'rarity') return KINDS[k].list.map((e) => ({ id: `i:${e.id}`, key: k, value: e.id, name: e.name, article: articleFor(char, k, e.id)?.id }));
    return [...RARITIES.map((r, i) => ({ id: `i:${i}`, key: 'rarity', value: i, name: r.name, color: r.color, article: articleFor(char, 'rarity', i)?.id })),
      { id: 'i:shiny', key: 'shiny', value: true, name: 'Shiny', color: '#7fe9ff' }];
  }
  const cellNow = () => cells().find((c) => c.id === nav.sel) || null;
  const wornCell = () => { const look = worn(); return cells().find((c) => c.value === look[c.key]) || cells()[0]; };
  /** 'mio' | 'vendita' | 'premio' di una casella. */
  const stateOfCell = (c) => (c.key === 'shiny' ? (shinyOf(me(), char).ready ? 'mio' : 'premio') : c.article ? stateOf(me(), c.article) : 'mio');

  function dress(fn) { save.update(me().code, fn); }
  function look(c) {
    if (tried && tried.key === c.key && tried.value === c.value) return;
    tried = c;
    if (c.key === 'horn') audio.sfx(hornSound(c.value, char));
  }
  function choose(c) {
    const state = stateOfCell(c);
    if (state === 'mio') {
      // Lo shiny si accende e si spegne; il resto si toglie scegliendo la prima casella.
      dress((a) => wear(a, char, c.key, c.key === 'shiny' ? !worn().shiny : c.value));
      if (c.key === 'shiny' && !worn().shiny) tried = null;
      return;
    }
    const can = c.article ? canBuy(me(), c.article) : { ok: false };
    if (!can.ok) { audio.sfx('errore'); return; }
    const left = me().wallet.coins - can.price;
    dialog.ask({
      title: `${KINDS[c.key]?.name || 'Rarità'}: ${c.name}`, text: `Costa ${coins(can.price)}: ${left ? `te ne ${left === 1 ? 'resta' : 'restano'} ${left}` : 'finisci le monete'}.`, yes: 'Compra',
      onYes() { dress((a) => buy(a, c.article, char)); audio.sfx('acquisto'); glow = 1; },
    });
  }
  function turnPilot(d) { char = cycle(CHARACTERS, char, d); tried = null; pilotVoice(audio, char); }
  const exit = () => ({ driver: () => app.go('driver', { sel: 'garage' }), lobby: () => app.go('lobby', { profile: true }) }[from] || (() => app.go('main')))();

  // --- disegno -------------------------------------------------------------------------------------------------------
  function drawView(ctx) {
    const { x, y, w, h } = VIEW, cx = x + w / 2, dress = shownLook(), rarity = RARITIES[dress.rarity];
    board(ctx, x, y, w, h, { accent: C.teal, alpha: 0.95 });
    chrome.row(ctx, nav, 'pilot', PILOT, pilotOf(char).name, x + 6, y + 7, w - 12, { h: 18, valueW: 108 });
    const mid = FACING[kind], turn = mid === undefined ? t * 6 : mid + Math.sin(t * 1.3) * 4, sp = art.kartAt(char, body(), turn, dress);
    // Quanto è alto si guarda sul giro intero: posa per posa, girando il kart salirebbe e scenderebbe. Un cappello che si prova si vede sempre fino in punta.
    const { scale, by } = standKart(body(), tallOf(TURN.map((i) => art.kartAt(char, body(), i, dress))), { by: 190, top: y + 27, drop: 11 });
    for (let r = 0; r < 12; r++) { const hw = Math.round(74 * Math.sqrt(1 - ((r - 5.5) / 6.5) ** 2)); rect(ctx, cx - hw, by - 7 + r, hw * 2, 1, r % 2 ? C.violet : C.plum); }
    if (glow > 0) { ctx.globalAlpha = glow * 0.5; for (let i = 0; i < 5; i++) rect(ctx, cx - 66 + i * 8, y + 30, 132 - i * 16, by - y - 30, C.yellow); ctx.globalAlpha = 1; }
    shadowBlob(ctx, cx, by - 1, 34 * scale);
    ctx.save(); ctx.beginPath(); ctx.rect(x + 2, y + 27, w - 4, h - 29); ctx.clip();
    const gold = kind === 'rarity' && dress.rarity === 4;
    if (gold) drawThreads(ctx, cx, by, false);
    drawKart(ctx, art, { frames: [sp] }, 0, cx, by, scale);
    if (gold) { drawThreads(ctx, cx, by, true); drawGold(ctx, cx, by, scale); }
    if (kind === 'party') drawParty(ctx, dress.party, x, y + 27, w, by - y - 12);
    ctx.restore();
    const label = dress.shiny ? `${rarity.name}, shiny` : rarity.name, lw = Math.ceil(art.measure(label, { font: 'small' })) + 14;
    chip(ctx, cx - lw / 2, y + 171, lw, 13, C.ink, 2);
    art.text(ctx, label, cx, y + 173, { color: rarity.color, shadow: null, align: 'center', font: 'small' });
    chrome.button(ctx, nav, 'try', 'Prova in pista', x + 26, y + 189, w - 52, 19, { color: C.teal, to: { right: `t:${kind}` } });
  }
  /** Le scintille che la Leggendaria ha in gara attorno al pilota. */
  function drawGold(ctx, cx, by, scale) {
    const list = art.fx('luccichio');
    for (let j = 0; j < 2; j++) {
      const p = t / 0.8 + j * 0.5, n = Math.floor(p), f = (p - n) / 0.6;
      if (f >= 1) continue;
      const sp = list[Math.floor(f * list.length)], a = n * 2.4 + j * 2;
      ctx.drawImage(art.toCanvas(sp), Math.round(cx + Math.cos(a) * 32 * scale - sp.ax * scale), Math.round(by - (28 + (n * 17 + j * 29) % 52) * scale - sp.ay * scale), sp.w * scale, sp.h * scale);
    }
  }
  /** I due fili d'oro della scia: qui il kart sta fermo e gli girano attorno, metà dietro e metà davanti. */
  function drawThreads(ctx, cx, by, front) {
    if (isStill()) return;
    for (let i = 0; i < 90; i++) {
      const a = t * 2.4 - i * 0.026, y = Math.sin(a);
      if (y > 0 !== front) continue;
      const wave = Math.sin(i * 0.2 + t * 5) * 3, size = i < 60 ? 2 : 1;
      for (const s of [1, -1]) rect(ctx, cx + Math.cos(a) * 78, by + 1 + y * 9 + wave * s, size, size, DUST[(i + (s > 0 ? 1 : 0)) % 3]);
    }
  }
  /** I pezzi della festa scendono davanti al kart, come all'arrivo. */
  function drawParty(ctx, id, x, y, w, h) {
    const bits = art.party(id);
    for (let i = 0; i < 18; i++) {
      const list = bits[i % bits.length], p = (t * (0.24 + (i % 5) * 0.03) + i * 0.377) % 1, img = art.toCanvas(list[Math.floor(t * 9 + i) % list.length]);
      ctx.drawImage(img, Math.round(x + ((i * 61) % (w - 14)) + Math.sin(t * 2 + i) * 6), Math.round(y - 20 + p * (h + 20)));
    }
  }

  function drawTabs(ctx) {
    TABS.forEach(([id, name], i) => {
      const y = TAB.y + i * TAB.h, sel = nav.zone(`t:${id}`, TAB.x, y, TAB.w, TAB.h, {
        to: { left: 'try', right: kind === id ? wornCell().id : null, ...(i ? {} : { up: `t:${TABS.at(-1)[0]}` }), ...(i === TABS.length - 1 ? { down: `t:${TABS[0][0]}` } : {}) },
      }), on = kind === id;
      plate(ctx, TAB.x, y, TAB.w, TAB.h - 3, { sel, screws: false, ...(on && !sel ? { fill: C.violet, light: C.lilac } : {}) });
      art.text(ctx, name, TAB.x + 6, y + 3, { color: sel ? C.ink : on ? C.white : C.sand, shadow: null, font: 'small' });
    });
  }

  function drawCells(ctx) {
    const list = cells(), now = worn(), n = list.length, h = Math.floor((CELL.rows * CELL.h + 1) / Math.max(CELL.rows, Math.ceil(n / 2))), ty = h > 14 ? 3 : 2;   // le tinte sono tante: le righe si stringono
    board(ctx, CELL.x - 4, CELL.y - 3, CELL.w * 2 + 5, CELL.rows * CELL.h + 3, { alpha: 0.85 });
    list.forEach((c, i) => {
      const x = CELL.x + (i % 2) * CELL.w, y = CELL.y + (i >> 1) * h, last = i + 2 >= n, w = CELL.w - 3;
      const sel = nav.zone(c.id, x, y, CELL.w, h, { to: { ...(i % 2 ? {} : { left: `t:${kind}` }), ...(i < 2 ? { up: list[Math.min(n - 1, i + ((n - 1 - i) >> 1) * 2)].id } : {}), ...(last ? { down: list[i % 2].id } : {}) } });
      const state = stateOfCell(c), on = now[c.key] === c.value, ink = sel ? C.ink : state === 'mio' ? C.cream : C.sand;
      plate(ctx, x, y, w, h - 3, { sel, screws: false, ...(on && !sel ? { fill: C.violet, light: C.lilac } : {}), ...(state === 'premio' && !sel ? { fill: C.night, light: C.plum } : {}) });
      let tx = x + 5;
      const swatch = KINDS[c.key]?.list.find((e) => e.id === c.value)?.color;
      if (swatch) { chip(ctx, tx, y + ty, 8, 8, C.ink, 1); rect(ctx, tx + 1, y + ty + 1, 6, 6, c.value === SHIFTY ? css(hueNow()) : swatch); tx += 11; }
      art.text(ctx, c.name, tx, y + ty, { color: !sel && c.color ? c.color : state === 'premio' && !sel ? C.lilac : ink, shadow: null, font: 'small' });
      if (on) drawTick(ctx, x + w - 13, y + ty + 1, sel ? C.wine : C.green);
      else if (state === 'vendita') art.text(ctx, String(canBuy(me(), c.article).price), x + w - 4, y + ty, { color: sel ? C.wine : C.yellow, shadow: null, align: 'right', font: 'small' });
      else if (state === 'premio') drawLock(ctx, x + w - 12, y + Math.ceil((h - 12) / 2), sel ? C.wine : C.lilac);
    });
    if (kind === 'rarity') drawTiles(ctx, CELL.y + 3 * CELL.h + 4);
  }
  function drawLock(ctx, x, y, color) { rect(ctx, x + 1, y, 5, 1, color); rect(ctx, x, y + 1, 1, 3, color); rect(ctx, x + 6, y + 1, 1, 3, color); rect(ctx, x - 1, y + 4, 9, 5, color); }

  /** Le caselle dello shiny: quali piste mancano a questo pilota. */
  function drawTiles(ctx, y) {
    const { done, total } = shinyOf(me(), char);
    art.text(ctx, `Caselle shiny: ${done.length} su ${total}`, CELL.x + 3, y, { color: '#7fe9ff', shadow: C.ink, font: 'small' });
    const rows = Math.ceil(total / 2);
    SHINY_TRACKS.forEach((id, i) => {
      const x = CELL.x + 3 + Math.floor(i / rows) * CELL.w, ty = y + 15 + (i % rows) * 13, on = done.includes(id);
      chip(ctx, x, ty, 9, 9, C.ink, 1); rect(ctx, x + 1, ty + 1, 7, 7, on ? '#7fe9ff' : C.plum);
      art.text(ctx, trackName(id), x + 13, ty, { color: on ? C.white : C.lilac, shadow: C.ink, font: 'small' });
    });
  }

  /** Che cos'è ciò che si sta provando, e che cosa serve per averlo. */
  function drawInfo(ctx) {
    const { x, y, w, h } = INFO, small = { shadow: null, font: 'small' };
    board(ctx, x, y, w, h, { accent: C.yellow, alpha: 0.95 });
    ctx.drawImage(face(art, { char, ...shownLook() }, 32), x + w - 40, y + 13, 32, 32);
    const c = tried;
    if (!c) { art.text(ctx, KINDS[kind]?.name || 'Rarità', x + 10, y + 9, { color: C.yellow, shadow: C.ink, font: 'big' }); wrapText(art, HINT[kind], w - 62, { font: 'small' }).forEach((l, i) => art.text(ctx, l, x + 10, y + 27 + i * 10, { ...small, color: C.cream })); return; }
    art.text(ctx, c.name, x + 10, y + 9, { color: C.yellow, shadow: C.ink, font: 'big' });
    const gives = c.key === 'rarity' && c.value ? ` ${GIVES[c.value]}` : '';
    const state = stateOfCell(c), say = (text, color = C.cream, dx = 0) => wrapText(art, text, w - 62 - dx, { font: 'small' }).slice(0, 3).forEach((l, i) => art.text(ctx, l, x + 10 + dx, y + 26 + i * 10, { ...small, color }));
    if (c.key === 'shiny') {
      if (state === 'mio') say(worn().shiny ? 'Attivo: selezionalo di nuovo per disattivarlo.' : `Già vinto con questo ${pilot}: selezionalo per attivarlo.`);
      else say(`Vinci con questo ${pilot} su tutte e ${SHINY_TRACKS.length} le piste: ${SHINY.cc}cc o più, almeno ${SHINY.laps} giri e ${SHINY.foes} avversari difficili.`);
    } else if (worn()[c.key] === c.value) say(`Equipaggiato.${gives}`);
    else if (state === 'mio') say((c.article ? 'Già sbloccato.' : 'È gratis.') + gives);
    else if (state === 'premio') say(`${wonHow(me(), c.article)}.`);
    else {
      const can = canBuy(me(), c.article);
      ctx.drawImage(art.icon('moneta', 12), x + 10, y + 26, 12, 12);
      const px = x + 26 + art.text(ctx, String(can.price), x + 25, y + 28, { ...small, color: C.yellow });
      art.text(ctx, can.ok ? `Dopo te ne restano ${me().wallet.coins - can.price}` : can.why, px + 8, y + 28, { ...small, color: can.ok ? C.cream : C.pink });
      if (gives) art.text(ctx, gives.trim(), x + 10, y + 41, { ...small, color: C.lilac });
    }
  }

  return {
    music: 'garage',
    /** Il valore che si sta provando, per le prove nel browser. */
    get trying() { return tried?.value; },
    /** `from`: 'main', 'driver' o 'lobby', dove si torna. Senza parametri riprende da dov'era (dopo il giro di prova). */
    enter({ from: back, char: who } = {}) {
      t = 0; glow = 0; dialog.close(); scene.set('tramonto');
      if (!back) return;
      from = back; char = pilotOf(who || me().profile.picks[0].char).id; kind = 'rarity'; tried = null; nav.sel = 't:rarity';
    },
    leave() { dialog.close(); },
    update(dt) {
      t += dt; glow = Math.max(0, glow - dt * 1.6);
      if (dialog.open) { dialog.update(); return; }
      const ev = nav.update(), [what, id] = (nav.sel || '').split(':');
      // La scheda segue il fuoco, e la casella su cui ci si ferma è già addosso.
      if (what === 't' && id !== kind) { kind = id; tried = null; }
      const c = what === 'i' ? cellNow() : null;
      if (c) look(c);
      if (!ev) return;
      if (ev.type === 'back') exit();
      else if (ev.id === 'pilot' && (ev.type === 'left' || ev.type === 'right')) turnPilot(ev.type === 'left' ? -1 : 1);
      else if (ev.type !== 'ok') return;
      else if (ev.id === 'try') flow.tryOut({ char, body: body(), ...shownLook() });
      else if (what === 't') nav.sel = wornCell().id;
      else if (c) choose(c);
    },
    draw(ctx) {
      scene.draw(ctx);
      drawVeil(ctx, 0.2);
      nav.begin();
      const { coins: n } = me().wallet, sw = Math.ceil(art.measure(coins(n), { font: 'small' })) + 26, c = nav.sel?.startsWith('i:') ? cellNow() : null;
      const right = chrome.header(ctx, nav, 'Garage', { help: 'garage', accent: C.teal, t });
      chip(ctx, right - sw - 1, 9, sw + 2, 17, C.yellow, 3); chip(ctx, right - sw, 10, sw, 15, C.ink, 2);
      ctx.drawImage(art.icon('moneta', 12), right - sw + 5, 11, 12, 12);
      art.text(ctx, coins(n), right - 6, 14, { color: C.yellow, shadow: null, align: 'right', font: 'small' });
      ctx.save(); ctx.translate(0, Math.round((1 - ease.out(t / 0.25)) * 12));
      drawView(ctx); drawTabs(ctx); drawCells(ctx); drawInfo(ctx);
      ctx.restore();
      // Il tasto di conferma si promette solo quando fa qualcosa.
      const state = c && stateOfCell(c), on = c && c.key !== 'shiny' && worn()[c.key] === c.value, deal = !c ? 'Conferma' : state === 'vendita' ? canBuy(me(), c.article).ok && 'Compra' : state === 'mio' && !on && (c.key === 'shiny' && worn().shiny ? 'Disattiva' : 'Indossa');
      chrome.footer(ctx, [['arrows', 'Scegli'], ...(deal ? [['ok', deal]] : []), ['back', from === 'lobby' ? 'Alla scheda' : 'Indietro']]);
      nav.end();
      if (dialog.open) { app.help.clear(); app.quick.clear(); dialog.draw(ctx, t); }     // sotto a una finestra i pulsanti della testata non rispondono
    },
  };
}
