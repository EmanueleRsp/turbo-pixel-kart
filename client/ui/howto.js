// Come si gioca: comandi (con i tasti scelti davvero), tecniche, oggetti, battaglia e rete.
import { C, W, board, chip, rect, plate, ease, wrapText, drawKart } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { keycap, capWidth } from './chrome.js';
import { drawPad, padAt, padCap, padWord, padInk, PAD_W } from './pad-art.js';
import { keyName, ACTIONS } from '../game/keymap.js';
import { ITEMS, ITEM_IDS, DRIFT_LEVELS } from '/shared/constants.js';

const ITEM_TEXT = {
  buccia: 'Chi ci passa sopra va in testacoda.', buccia3: 'Tre bucce che ti girano attorno.',
  disco: 'Va dritto e rimbalza sui bordi.', disco3: 'Tre dischetti pronti a partire.',
  cacciatore: 'Insegue il kart davanti a te.', cacciatore3: 'Tre cercatori, uno per volta.',
  corona: 'Punta il primo e travolge chi incontra.', peperone: 'Uno scatto: taglia anche sull\'erba.',
  peperone3: 'Tre scatti da usare quando vuoi.', peperoneoro: 'Scatti a ripetizione per pochi secondi.',
  stella: 'Più veloce e invulnerabile.', fulmine: 'Rimpicciolisce tutti gli altri.',
  razzo: 'Guida da solo e recupera posizioni.', inchiostro: 'Macchia lo schermo di chi è davanti.',
  bomba: 'Esplode dopo un attimo o all\'urto.', fantasma: 'Intoccabile, e ruba un oggetto.',
  megafono: 'Respinge tutto, anche la corona.', fuoco: 'Raffica di palle che rimbalzano.',
  boomerang: 'Tre lanci: colpisce anche al ritorno.', pianta: 'Morde chi è vicino e ti spinge.',
  moneta: 'Un po\' di velocità in più.', molla: 'Un gran salto sopra i guai.', otto: 'Otto oggetti in un colpo solo.',
};
const TECH = [
  ['Derapata', 'Tieni premuto il salto mentre curvi. Quando rilasci parte il turbo: azzurro, arancio o viola, sempre più forte.', C.blue],
  ['Partenza razzo', 'Premi l\'acceleratore mentre il conto passa dal due all\'uno. Troppo presto e il motore si ingolfa.', C.red],
  ['Scia', 'Resta dietro a un kart per poco più di un secondo e verrai lanciato in avanti.', C.teal],
  ['Acrobazie', 'Premi il salto appena stacchi da una rampa: atterri con un turbo. In planata scegli tu quanto scendere.', C.pink],
  ['Monete e scudi', 'Dieci monete ti danno la velocità massima. Tieni premuto il tasto oggetto per proteggerti le spalle.', C.yellow],
];
const PAD = { accel: 'A', brake: 'B', left: 'Stick ←', right: 'Stick →', drift: 'RB', item: 'LB', fwd: 'Stick dx ↑', back: 'Stick dx ↓', look: 'Y' };
/** Richiami dello schema: pezzo, lato, riga, testi (in gara; nei menu). */
const CALLS = [
  ['LT', 'l', 0, 'Freno e retro'], ['LB', 'l', 1, 'Oggetto', 'tenuto: scudo'], ['LS', 'l', 2, 'Sterzo', 'su e giù: mira'], ['CROSS', 'l', 3, 'Come lo stick', 'e nei menu'],
  ['RT', 'r', 0, 'Accelera'], ['RB', 'r', 1, 'Salto e derapata'], ['Y', 'r', 2, 'Guarda dietro'], ['B', 'r', 3, 'Freno', 'menu: indietro'], ['A', 'r', 4, 'Accelera', 'menu: conferma'],
];
/** Dal centro del pezzo al suo bordo, dove si attacca la linea. */
const REACH = { LT: 14, LB: 18, RT: 14, RB: 18, LS: 12, CROSS: 12, Y: 8, B: 8, A: 8 };
const PAGES = [['keys', 'Tastiera'], ['pad', 'Gamepad'], ['tech', 'Tecniche'], ['items1', 'Oggetti 1'], ['items2', 'Oggetti 2'], ['modes', 'Modalità']];
const PER_PAGE = 12;

export function createHowto(app) {
  const { art, input, audio, chrome, scene, save } = app;
  const nav = createFocus({ input, audio });
  let t = 0, page = 0, set = null, from = 'main';
  const small = (ctx, s, x, y, color = C.cream, align = 'left') => art.text(ctx, s, x, y, { color, shadow: null, align, font: 'small' });

  function commands(ctx) {
    board(ctx, 10, 62, 460, 188, { accent: C.green });
    [['Azione', 22, 'left'], ['WASD', 214, 'center'], ['Frecce', 318, 'center'], ['Gamepad', 420, 'center']].forEach(([s, x, a], i) => small(ctx, s, x, 68, [C.lilac, C.orange, C.teal, C.yellow][i], a));
    ACTIONS.forEach((a, i) => {
      const y = 80 + i * 15;
      if (i % 2) rect(ctx, 14, y - 1, 452, 15, C.plum);
      small(ctx, a.name, 22, y + 3);
      for (let p = 0; p < 2; p++) {
        const names = input.keys[p][a.id].map(keyName), ws = names.map((n) => Math.max(11, Math.ceil(art.measure(n, { font: 'small' })) + 6));
        let x = Math.round(214 + p * 104 - (ws.reduce((s, v) => s + v + 3, -3)) / 2);
        names.forEach((n, k) => { keycap(ctx, art, n, x, y + 1); x += ws[k] + 3; });
      }
      const cap = padCap(PAD[a.id], input.padKind), w = capWidth(art, cap);
      keycap(ctx, art, cap, Math.round(420 - w / 2), y + 1, { color: C.yellow });
    });
    small(ctx, 'Da soli valgono entrambe le colonne. P: pausa, F: schermo intero.', W / 2, 224, C.sand, 'center');
    small(ctx, 'Sul telefono si accelera da soli: a sinistra lo sterzo, a destra i tasti.', W / 2, 237, C.sand, 'center');
  }

  /** Il gamepad al centro coi richiami ai lati; i pezzi si accendono mentre li si preme, così ci si può provare. */
  function gamepad(ctx) {
    const px = Math.round((W - PAD_W) / 2), py = 104, on = input.padState, line = C.lilac, kind = input.padKind, spots = padAt(kind);
    board(ctx, 10, 62, 460, 188, { accent: C.yellow });
    small(ctx, on ? on.name || 'Gamepad collegato' : 'Collega un gamepad e premi un pulsante', W / 2, 70, on ? C.green : C.lilac, 'center');
    // Le linee vanno sopra al guscio: devono toccare il pulsante di cui parlano.
    drawPad(ctx, art, px, py, on, kind);
    for (const [part, side, line0, a, b] of CALLS) {
      // I richiami seguono l'altezza dei pezzi: sul pad PlayStation la croce sta sopra allo stick.
      const row = kind === 'ps' && (part === 'LS' || part === 'CROSS') ? 5 - line0 : line0;
      const left = side === 'l', [ax, ay] = spots[part], x0 = px + ax + (left ? -1 : 1) * REACH[part], y0 = py + ay, ty = 84 + row * (left ? 28 : 25), edge = left ? 124 : W - 124, y1 = ty + 5;
      // Linea a gomito: dal testo in orizzontale, poi giù fino al pezzo.
      const knee = left ? Math.min(x0, edge + 10 + row * 4) : Math.max(x0, W - 134 - row * 4);
      rect(ctx, Math.min(edge, knee), y1, Math.abs(knee - edge) + 1, 1, line);
      rect(ctx, knee, Math.min(y1, y0), 1, Math.abs(y1 - y0) + 1, line);
      rect(ctx, Math.min(knee, x0), y0, Math.abs(x0 - knee) + 1, 1, line);
      const lit = on && (part === 'LS' ? Math.abs(on.x) + Math.abs(on.y) > 0.3 : part === 'CROSS' ? on.UP || on.DOWN || on.LEFT || on.RIGHT : on[part]);
      small(ctx, a, left ? edge - 5 : edge + 6, ty, lit ? C.yellow : padInk(part, kind) || C.cream, left ? 'right' : 'left');
      if (b) small(ctx, b, left ? edge - 5 : edge + 6, ty + 10, C.lilac, left ? 'right' : 'left');
    }
    [['Stick destro su e giù', 'lancia avanti o indietro'], ['Stick destro premuto', 'guarda dietro'], [padWord('X', kind), `come ${padCap('RB', kind)}, salto e derapata`], [padCap('Start', kind), 'pausa']].forEach(([a, b], i) => {
      const x = i % 2 ? 268 : 24, y = 216 + (i >> 1) * 14;
      small(ctx, b, x + art.text(ctx, `${a}:`, x, y, { color: C.yellow, shadow: null, font: 'small' }) + 5, y);
    });
  }

  function techniques(ctx) {
    TECH.forEach(([name, text, color], i) => {
      const y = 62 + i * 38, inn = Math.round((1 - ease.out((t - i * 0.05) / 0.2)) * 60);
      board(ctx, 10 + inn, y, 340, 36);
      rect(ctx, 14 + inn, y + 4, 3, 28, color);
      small(ctx, name, 24 + inn, y + 4, color);
      wrapText(art, text, 318, { font: 'small' }).slice(0, 2).forEach((l, k) => small(ctx, l, 24 + inn, y + 15 + k * 10));
    });
    // Il kart in derapata mostra i tre colori delle scintille, uno dopo l'altro.
    board(ctx, 358, 62, 112, 188, { accent: C.blue });
    const lv = Math.floor(t / 1.1) % 3, d = DRIFT_LEVELS[lv];
    drawKart(ctx, art, set, 21, 414, 150);
    for (let i = 0; i < 16; i++) {
      const p = (t * 3 + i * 0.37) % 1, s = i % 2 ? 1 : -1;
      rect(ctx, 414 + s * 22 + s * p * (10 + (i % 5) * 4), 152 - Math.sin(p * 3) * (8 + (i % 3) * 5), 2 + (i % 2), 2, p < 0.35 ? C.white : d.color);
    }
    small(ctx, 'Mini-turbo', 414, 176, C.cream, 'center');
    DRIFT_LEVELS.forEach((l, i) => { chip(ctx, 384 + i * 22, 192, 16, 10, i <= lv ? l.color : C.violet, 2); });
    small(ctx, `Livello ${lv + 1}`, 414, 212, d.color, 'center');
  }

  function items(ctx, from) {
    ITEM_IDS.slice(from, from + PER_PAGE).forEach((id, i) => {
      const x = 10 + (i % 2) * 232, y = 62 + Math.floor(i / 2) * 32, inn = Math.round((1 - ease.out((t - i * 0.02) / 0.2)) * 30);
      board(ctx, x, y + inn, 228, 30);
      ctx.drawImage(art.icon(id, 24), x + 5, y + 3 + inn, 24, 24);
      small(ctx, ITEMS[id].name, x + 36, y + 5 + inn, C.yellow);
      small(ctx, ITEM_TEXT[id], x + 36, y + 17 + inn);
    });
  }

  function battle(ctx) {
    const cards = [
      ['Battaglia', C.red, ['Hai cinque palloncini e tre minuti.', 'Ogni colpo ne scoppia uno e vale un punto per chi l\'ha tirato.', 'Con la stella o il peperoncino li rubi, andando addosso agli altri.', 'Chi li perde tutti è fuori: vince chi ha più punti.']],
      ['In compagnia', C.pink, ['Su questo schermo si gioca in 2, 3 o 4: ognuno preme un pulsante sul suo dispositivo.', 'In LAN un computer avvia il gioco e mostra il suo indirizzo.', 'Gli altri lo aprono nel browser, anche dal telefono, uno per dispositivo.', 'Se qualcuno si scollega, il suo kart lo guida il computer.']],
    ];
    cards.forEach(([name, color, lines], i) => {
      const x = 10 + i * 232, y = 62 + Math.round((1 - ease.out((t - i * 0.08) / 0.25)) * 40);
      board(ctx, x, y, 228, 186, { accent: color });
      art.text(ctx, name, x + 114, y + 10, { color, shadow: C.ink, align: 'center', font: 'big' });
      let ly = y + 36;
      for (const l of lines) {
        rect(ctx, x + 12, ly + 2, 4, 4, color);
        for (const s of wrapText(art, l, 194, { font: 'small' })) { small(ctx, s, x + 22, ly); ly += 11; }
        ly += 9;
      }
    });
  }

  return {
    music: 'menu',
    /** `page`: scheda da aprire; `from`: schermata a cui tornare. */
    enter({ page: want = 'keys', from: back = 'main' } = {}) { t = 0; from = back; page = PAGES.findIndex(([id]) => id === want); nav.sel = `p:${page}`; const p = save.profile.picks[0]; set = art.kart(p.char, p.body); scene.set('giorno'); },
    update(dt) {
      t += dt;
      const ev = nav.update();
      const n = +(nav.sel?.slice(2) ?? 0);
      if (n !== page) { page = n; t = 0; }
      if (ev?.type === 'back') app.go(from, from === 'options' ? { sel: 'pad' } : undefined);
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.25);
      nav.begin();
      chrome.header(ctx, nav, 'Come si gioca', { accent: C.green, t });
      PAGES.forEach(([, name], i) => {
        const x = 10 + i * 77, foc = nav.zone(`p:${i}`, x, 36, 74, 20);
        plate(ctx, x, 36, 74, 18, { sel: foc, screws: false });
        small(ctx, name, x + 37, 40, foc ? C.ink : C.cream, 'center');
      });
      [() => commands(ctx), () => gamepad(ctx), () => techniques(ctx), () => items(ctx, 0), () => items(ctx, PER_PAGE), () => battle(ctx)][page]();
      chrome.footer(ctx, [['side', 'Pagina'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
