// La tinta che cambia colore mentre si corre. Il kart si prepara una volta sola: i pixel della vernice nascono con un segno al posto del
// colore, di ognuno si ricorda quale sfumatura è, e a ogni passo si riscrivono solo quelli del fotogramma che si sta per disegnare.
// Il tempo è quello del disegno (`turnHue`, una volta per fotogramma): la simulazione non lo conosce.
import { mat } from './solid.js';
import { fromLch, ramp, shade } from './pix.js';

export const SHIFTY = 'cangiante';
/** Passi del giro dei colori e quanto dura; con «Meno scosse e lampi» è molto più lento. */
export const HUES = 32, LAP_S = 7, SLOW_S = 60;
const TONES = 7;                         // le sei sfumature di un materiale e il suo contorno
const MARK = 0xfe000000;                 // alfa che nessun altro colore ha: chi la porta è un segno
const LOOK = { shiny: 2, contrast: 1.15 };

let turn = 0;
export function turnHue(seconds, calm = false) { turn = (turn + seconds / (calm ? SLOW_S : LAP_S)) % 1; }
const stepNow = () => Math.floor(turn * HUES) % HUES;

/** Colore di un passo. Il giallo sta un po' più in alto e il blu un po' più in basso: a luminosità uguale uno sarebbe fango e l'altro gesso. */
export const hueAt = (step) => { const h = (step / HUES) * Math.PI * 2 + 0.5; return fromLch(0.71 + 0.11 * Math.cos(h - 2.1), 0.2, h); };
/** Il colore di adesso, per il campione nel Garage. */
export const hueNow = () => hueAt(stepNow());

let marks = null, table = null;
/** Vernice e seconda tinta coi segni al posto dei colori. */
export function shiftyPaint() {
  const marked = (from, look) => mat('#ffd23e', look, Uint32Array.from({ length: TONES }, (_, i) => MARK | (from + i)));
  return (marks ||= [marked(0, LOOK), marked(TONES, { shiny: 1 })]);
}
/** I colori di ogni segno, passo per passo. */
function colors() {
  if (table) return table;
  table = new Uint32Array(HUES * TONES * 2);
  for (let s = 0; s < HUES; s++) [[hueAt(s), LOOK.contrast], [shade(hueAt(s), 0.22), 1]].forEach(([c, contrast], n) => { const r = ramp(c, contrast); table.set([...r, shade(r[0], -0.1)], (s * 2 + n) * TONES); });
  return table;
}

/** Trova i segni in uno sprite appena preparato, li ricorda e mette il primo colore. */
export function dyeing(sp) {
  const at = [], tone = [];
  sp.px.forEach((c, o) => { if (c >>> 24 === MARK >>> 24) { at.push(o); tone.push(c & 255); } });
  sp.dye = { at: Uint16Array.from(at), tone: Uint8Array.from(tone), step: -1 };
  dyeNow(sp);
  return sp;
}
/** Porta uno sprite che ha `dye` al colore di adesso. */
export function dyeNow(sp) {
  const { dye, px } = sp, step = stepNow();
  if (dye.step === step) return;
  const { at, tone } = dye, lut = colors(), from = step * TONES * 2;
  for (let i = 0; i < at.length; i++) px[at[i]] = lut[from + tone[i]];
  dye.step = step;
}
