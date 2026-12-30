// Pezzi comuni alle due scelte del pilota (qui e in LAN): griglia e nastro dei piloti, fumetto, verso.
import { CHARACTERS, KARTS } from '/shared/constants.js';
import { kartsOf } from '../game/own.js';
import { C, rect, chip, plate, face, wrapText, drawKart } from './kit.js';

const COLS = CHARACTERS.length > 12 ? 6 : 4, KART_COLS = 4;
export const STATS = [['speed', 'Velocità'], ['accel', 'Scatto'], ['weight', 'Peso'], ['handling', 'Sterzo'], ['traction', 'Tenuta']];
export const pilotOf = (id) => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
export const cycle = (list, id, d) => list[(((list.findIndex((e) => e.id === id) + d) % list.length) + list.length) % list.length].id;

/** Il verso del pilota, quando lo si sceglie. */
export const pilotVoice = (audio, char) => audio.sfx(`verso_${pilotOf(char).id}`);

/** Statistiche in una riga sola: `w` larghezza di ciascuna, `values` da 2 a 10. */
export function statRow(ctx, art, values, x, y, w, color, short = w < 40) {
  STATS.forEach(([id, label], k) => {
    const cx = x + k * w, seg = Math.floor((w - 4) / 10 * 2) / 2;
    art.text(ctx, short ? label.slice(0, 3) : label, cx + seg * 5, y, { color: C.sand, shadow: C.ink, align: 'center', font: 'small' });
    rect(ctx, cx - 1, y + 10, seg * 10 + 1, 6, C.ink);
    for (let n = 0; n < 10; n++) rect(ctx, cx + n * seg, y + 11, Math.ceil(seg) - 1, 4, n < Math.round(values[id]) ? color : C.violet);
  });
}

/** Tutti i piloti in griglia; quello scelto è già vestito. */
export function pilotGrid(ctx, art, nav, who, x0, y0, color, pitch = 36) {
  // Il pilota scelto per ultimo: la sua cornice copre i vicini.
  const cells = CHARACTERS.map((c, i) => ({ c, x: x0 + (i % COLS) * 34, y: y0 + Math.floor(i / COLS) * pitch, on: who.char === c.id }));
  for (const e of cells) e.foc = nav.zone(`c:${e.c.id}`, e.x, e.y, 34, pitch);
  for (const { c, x, y, on, foc } of cells.sort((a, b) => a.foc * 2 + a.on - b.foc * 2 - b.on)) {
    chip(ctx, x - 1, y - 1, 34, 34, C.ink, 2);
    if (on || foc) { chip(ctx, x - 4, y - 4, 40, 40, C.ink, 3); chip(ctx, x - 3, y - 3, 38, 38, foc ? C.yellow : color, 2); }
    ctx.drawImage(on ? face(art, who, 32) : art.portrait(c.id, 32), x, y);
  }
}

/** I kart che un account (null: un ospite) può guidare: quelli di tutti e quelli che ha vinto. */
export const usableKarts = (account) => { const won = kartsOf(account); return KARTS.filter((k) => !k.unlock || won.includes(k.id)); };
/** Che cosa dire di un kart: il nome, come si conquista se manca, di chi è se è in prestito. */
function kartLine(id, account, lent = false) {
  const k = KARTS.find((e) => e.id === id), mine = !k.unlock || kartsOf(account).includes(id);
  if (mine) return k.name;
  if (lent) return `${k.name}, sbloccato in questa lobby`;
  const done = k.unlock.kind === 'lan' && account ? ` (${account.stats.lanRaces} su ${k.unlock.n})` : '';
  return `${k.name}: ${k.hint[0].toLowerCase()}${k.hint.slice(1)}${done}`;
}

/** La stessa riga su una targhetta, centrata in `cx`: sotto c'è il paesaggio. In giallo se il kart manca. */
export function drawKartLine(ctx, art, cx, y, id, account, usable, lent = false) {
  const s = kartLine(id, account, lent), w = Math.ceil(art.measure(s, { font: 'small' })) + 12;
  chip(ctx, Math.round(cx - w / 2), y, w, 14, C.ink, 2);
  art.text(ctx, s, cx, y + 3, { color: usable.some((k) => k.id === id) ? C.cream : C.yellow, shadow: null, align: 'center', font: 'small' });
}

const dark = new WeakMap();
/** La sagoma scura di un kart che non si ha ancora: si vede che c'è, non com'è. */
function shade(art, sp) {
  const img = art.toCanvas(sp);
  if (!dark.has(img)) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = img.width; c.height = img.height;
    x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#4a3b80'; x.fillRect(0, 0, c.width, c.height);
    dark.set(img, c);
  }
  return dark.get(img);
}
function padlock(ctx, x, y) {
  rect(ctx, x + 1, y, 5, 1, C.sand); rect(ctx, x + 1, y, 1, 4, C.sand); rect(ctx, x + 5, y, 1, 4, C.sand);
  rect(ctx, x, y + 4, 7, 5, C.yellow); rect(ctx, x + 3, y + 5, 1, 3, C.ink);
}

/**
 * Tutti i kart, quattro per riga; quelli che non si possono guidare restano in ombra. Ogni riquadro ha un disegno da preparare, quindi quando
 * si cambia pilota se ne rifanno pochi per fotogramma.
 */
export function createKartGrid({ art }) {
  const worn = {};
  /** `side`: id del pulsante a cui si va dall'ultima colonna, per ogni riga. */
  return function kartGrid(ctx, nav, { who, usable, x0, y0, pitch, color, spin, side }) {
    let fresh = 3;
    KARTS.forEach((k, i) => {
      const x = x0 + (i % KART_COLS) * 51, y = y0 + Math.floor(i / KART_COLS) * pitch, on = who.body === k.id, open = usable.includes(k);
      const foc = nav.zone(`k:${k.id}`, x, y, 51, pitch, { to: i % KART_COLS === KART_COLS - 1 ? { right: side[Math.floor(i / KART_COLS)] } : null }), up = foc ? 1 : 0, h = pitch - 7;
      plate(ctx, x, y - up, 49, pitch - 2, { sel: foc, screws: false, ...(on && !foc ? { fill: color, light: C.cream, shade: C.wine } : {}) });
      chip(ctx, x + 2, y + 2 - up, 45, h, on || foc ? C.night : C.ink, 2);
      if (worn[k.id] !== who.char && (fresh-- > 0 || !worn[k.id])) worn[k.id] = who.char;
      const sp = art.kartIcon(worn[k.id], k.id, foc && open ? spin : 14);
      ctx.save(); ctx.beginPath(); ctx.rect(x + 2, y + 2 - up, 45, h); ctx.clip();
      if (open) drawKart(ctx, art, { frames: [sp] }, 0, x + 24, y + pitch - 10 - up, 1);
      else ctx.drawImage(shade(art, sp), Math.round(x + 24 - (sp.ax ?? sp.w / 2)), Math.round(y + pitch - 10 - up - (sp.ay ?? sp.h)));
      ctx.restore();
      if (!open) padlock(ctx, x + 38, y + 5 - up);
    });
  };
}

/** Nastro per chi sceglie con sinistra e destra: il pilota scelto sta al centro. `slide`: scorrimento residuo, in posti. */
export function pilotStrip(ctx, art, who, b, size, { sel, slide = 0 }) {
  const n = CHARACTERS.findIndex((c) => c.id === who.char), mid = b.x + b.w / 2, pitch = size + 3, side = Math.ceil(b.w / pitch / 2) + 1;
  plate(ctx, b.x, b.y, b.w, b.h, { sel, screws: false });
  ctx.save(); ctx.beginPath(); ctx.rect(b.x + 12, b.y + 1, b.w - 24, b.h - 3); ctx.clip();
  rect(ctx, b.x + 12, b.y + 1, b.w - 24, b.h - 3, C.ink);
  chip(ctx, mid - size / 2 - 2, b.y + 1, size + 4, b.h - 3, sel ? C.amber : C.violet, 2);
  for (let k = -side; k <= side; k++) {
    const c = CHARACTERS[(((n + k) % CHARACTERS.length) + CHARACTERS.length) % CHARACTERS.length];
    ctx.globalAlpha = k ? 0.6 : 1;
    ctx.drawImage(k ? art.portrait(c.id, size) : face(art, who, size), Math.round(mid - size / 2 + (k + slide) * pitch), b.y + Math.floor((b.h - 2 - size) / 2), size, size);
  }
  ctx.restore();
  const ty = b.y + Math.floor(b.h / 2) - 5, color = sel ? C.wine : C.lilac;
  art.text(ctx, '←', b.x + 3, ty, { color, shadow: null, font: 'small' });
  art.text(ctx, '→', b.x + b.w - 3, ty, { color, shadow: null, align: 'right', font: 'small' });
}
/** Di quanti posti si sposta il nastro toccandolo in `px`; toccare il pilota al centro non cambia nulla. */
export const stripStep = (b, size, px) => Math.round((px - b.x - b.w / 2) / (size + 3));

/** Fumetto alto quanto serve a partire da `y`; la codina esce dal lato `side` verso chi parla, ad altezza `tail`. Ritorna l'altezza. */
export function bubble(ctx, art, text, x, y, w, { side = 'left', tail = y + 12, minH = 0 } = {}) {
  const lines = wrapText(art, text, w - 12, { font: 'small' }), h = Math.max(minH, lines.length * 10 + 9), left = side === 'left';
  chip(ctx, x - 1, y - 1, w + 2, h + 2, C.ink, 3);
  // La codina si fonde col fumetto: prima il contorno, poi il pieno.
  for (let i = 0; i < 6; i++) rect(ctx, left ? x - 2 - i : x + w + 1 + i, tail - 1, 1, 8 - i, C.ink);
  chip(ctx, x, y, w, h, C.cream, 3);
  for (let i = 0; i < 6; i++) rect(ctx, left ? x - 1 - i : x + w + i, tail, 1, 6 - i, C.cream);
  const y0 = y + ((h - lines.length * 10) >> 1) + 1;
  lines.forEach((l, i) => art.text(ctx, l, x + w / 2, y0 + i * 10, { color: C.ink, shadow: null, align: 'center', font: 'small' }));
  return h;
}
