// Aura di chi ha una rarità alta: un contorno a gradini attorno al pilota, che respira piano. Chi disegna un kart la trova nel campo
// `aura` dello sprite (3 = viola, 4 = oro con un riflesso che sale) e la mette sotto al corpo: non copre mai ciò che si porta addosso.
// L'alone di uno sprite si calcola una volta e contiene solo distanze e posizioni; colori, spessore e riflesso li dà una tavolozza.
import { mix, pack } from './color.js';
import { underLight } from './mood.js';

/** Pixel dell'alone attorno allo sprite. */
export const PAD = 7;
/** Spicchi in cui è diviso, dal basso (0) alla cima (15) sui due lati insieme; mezza larghezza di ciò che è troppo sottile per averlo. */
const SLICES = 16, OPEN = 2, WHITE = pack(255, 255, 255);
/** Dal bordo del pilota verso fuori: luce, colore, orlo scuro. L'orlo la stacca dalla neve, la luce dalla notte. */
export const TONES = { 3: [pack(240, 210, 255), pack(188, 118, 255), pack(116, 48, 208)], 4: [pack(255, 246, 192), pack(255, 210, 62), pack(214, 122, 20)] };
/** Spessore medio e respiro, in pixel dello sprite: in mostra (menu, podio) e in gara, dove l'oro è un filo più largo del viola. */
const SHOW = [5, 1], RACE = { 3: [3.5, 0.5], 4: [4.5, 0.5] }, BREATH_S = 3.4, SWEEP_S = 2.6;
/** Polvere della scia: solo ori chiari, perché l'arancione è il colore delle scintille di derapata. */
const DUST = [pack(255, 250, 214), pack(255, 226, 110), pack(255, 210, 62)];

let still = false, light = '';
/** Meno movimento: l'aura resta ferma, senza respiro né riflesso, e la scia dorata non c'è. */
export function stillAura(on) { still = !!on; }
export const isStill = () => still;
/** La luce della pista (vedi mood.js): l'aura e la scia brillano da sé, quindi la tinta della notte non deve scurirle. */
export function auraLight(name) { light = name || ''; }
const dusts = new Map();
export function dustTones() {
  let d = dusts.get(light);
  if (!d) dusts.set(light, (d = DUST.map((c) => underLight(light, c))));
  return d;
}

/**
 * Toglie (`need` = tutti) o rimette (`need` = 1) OPEN pixel di bordo lungo una direzione: `step` è il passo tra vicini, `line` quello tra una fila
 * e l'altra. Una somma che scorre, quindi costa uguale per ogni OPEN.
 */
function spread(src, step, len, line, lines, need) {
  const out = new Uint8Array(src.length), wide = OPEN * 2 + 1;
  for (let l = 0; l < lines; l++) {
    let n = 0;
    for (let i = 0, o = l * line; i < len; i++, o += step) {
      n += src[o];
      if (i >= wide) n -= src[o - wide * step];
      if (i >= wide - 1 && n >= need) out[o - OPEN * step] = 1;
    }
  }
  return out;
}
/** Tiene solo la macchia più grande: portafortuna, aureole e tutto ciò che sta staccato dal pilota restano senza alone. */
function biggest(on, W) {
  const mark = new Uint8Array(on.length), list = new Int32Array(on.length);
  let from = 0, size = 0, next = 0;
  for (let s = 0; s < on.length; s++) {
    if (!on[s] || mark[s]) continue;
    const start = next;
    mark[s] = 1; list[next++] = s;
    for (let i = start; i < next; i++) for (let d = 0; d < 4; d++) {
      const p = list[i] + (d === 0 ? 1 : d === 1 ? -1 : d === 2 ? W : -W);
      if (on[p] && !mark[p]) { mark[p] = 1; list[next++] = p; }
    }
    if (next - start > size) { size = next - start; from = start; }
  }
  mark.fill(0);
  for (let i = from; i < from + size; i++) mark[list[i]] = 1;
  return mark;
}

const halos = new WeakMap();
/**
 * Alone di uno sprite di kart, più largo di PAD in alto e ai lati e tagliato ai fianchi del pilota: ruote e carrozzeria restano pulite. Ogni pixel vale
 * 0 (niente) oppure 1 + distanza × 16 + spicchio; la distanza 0 sta sotto al bordo del corpo.
 */
export function haloOf(sp) {
  let halo = halos.get(sp);
  if (halo) return halo;
  const { w, h, px, ay, ppu } = sp, low = Math.ceil(ay + PAD - 7 * ppu), high = low - 10 * ppu;
  const W = w + PAD * 2, H = Math.max(1, Math.min(h + PAD * 2, low)), tall = Math.min(h + PAD * 2, H + OPEN * 2 + 1), on = new Uint8Array(W * tall);
  for (let y = PAD; y < Math.min(tall, h + PAD); y++) for (let x = 0; x < w; x++) if (px[(y - PAD) * w + x]) on[y * W + x + PAD] = 1;
  // Via i pezzi sottili (antenna, baffi, stanghe): avrebbero un contorno più grosso di loro.
  const all = OPEN * 2 + 1, core = biggest(spread(spread(on, 1, W, W, tall, all), W, tall, 1, W, all), W), body = spread(spread(core, 1, W, W, tall, 1), W, tall, 1, W, 1);
  const D = new Float32Array(W * tall).fill(99), out = new Uint8Array(W * H);
  let mx = 0, my = 0, n = 0;
  for (let y = 0, o = 0; y < tall; y++) for (let x = 0; x < W; x++, o++) if (body[o]) { D[o] = 0; if (y < H) { mx += x; my += y; n++; } }
  mx /= n || 1; my /= n || 1;
  for (let y = 1; y < tall; y++) for (let x = 1, o = y * W + 1; x < W - 1; x++, o++) if (D[o]) D[o] = Math.min(D[o], D[o - 1] + 1, D[o - W] + 1, D[o - W - 1] + 1.4, D[o - W + 1] + 1.4);
  for (let y = tall - 2; y >= 0; y--) for (let x = W - 2, o = y * W + x; x > 0; x--, o--) if (D[o]) D[o] = Math.min(D[o], D[o + 1] + 1, D[o + W] + 1, D[o + W - 1] + 1.4, D[o + W + 1] + 1.4);
  for (let y = 0, o = 0; y < H; y++) {
    const thick = Math.min(1, 0.25 + (low - y) / (low - high));
    for (let x = 0; x < W; x++, o++) {
      // Sotto al corpo basta un filo: riempie la fessura se il corpo, rimpicciolito, si arrotonda di un pixel.
      const d = D[o], band = d ? Math.ceil(d / thick - 0.2) : 0;
      if (band > PAD || (!d && body[o - 1] && body[o + 1] && body[o - W] && body[o + W] && body[o - 2] && body[o + 2])) continue;
      out[o] = 1 + band * SLICES + Math.min(SLICES - 1, Math.floor(Math.atan2(Math.abs(x - mx), y - my) / Math.PI * SLICES));
    }
  }
  halos.set(sp, (halo = { w: W, h: H, px: out }));
  return halo;
}

const palettes = new Map();
/** Colori dell'alone per ogni suo valore, 0 = niente. `radius`: pixel accesi; `sweep`: spicchio col riflesso, -1 nessuno; `dim`: un filo solo e più spento. */
function palette(rank, radius, sweep, dim, scene) {
  const key = `${rank}|${radius}|${sweep}|${dim}|${scene}`;
  let lut = palettes.get(key);
  if (lut) return lut;
  const [light, color, rim] = TONES[rank];
  lut = new Uint32Array(1 + (PAD + 1) * SLICES);
  for (let band = 0; band <= radius; band++) for (let s = 0; s < SLICES; s++) {
    const c = dim ? (band === radius ? rim : color) : band <= 1 ? light : band === radius ? rim : color;
    lut[1 + band * SLICES + s] = underLight(scene, dim || s !== sweep ? c : mix(c, WHITE, band === radius ? 110 : 200));
  }
  palettes.set(key, lut);
  return lut;
}
/**
 * Tavolozza di questo istante per lo sprite di rango `rank`, oppure null. `glow`: 1 piena, sotto a 0.75 attenuata (parla un effetto di guida),
 * vicino a 0 spenta. `show`: in mostra, più spessa. `menu`: fuori dalla pista, dove la sua luce non conta.
 */
export function auraNow(rank, time, { glow = 1, show = false, menu = false } = {}) {
  if (!TONES[rank] || glow < 0.15) return null;
  if (glow < 0.75) return palette(rank, 2, -1, true, menu ? '' : light);
  const [mid, breath] = show ? SHOW : RACE[rank], radius = Math.round(mid + (still ? 0 : breath * Math.sin(time / BREATH_S * Math.PI * 2)));
  const sweep = rank === 4 && !still ? Math.floor((time / SWEEP_S % 1) * 30) : -1;
  return palette(rank, radius, sweep < SLICES ? sweep : -1, false, menu ? '' : light);
}

/**
 * Quanto si vede l'aura di un kart in gara: 0 niente, 0.5 attenuata, 1 piena. I colori della guida vengono prima: scintille, scatti,
 * scia, tregua e oggetti in corso devono restare leggibili.
 */
export function auraLevel(k) {
  if (k.ghostT > 0 || k.veilT > 0 || k.respawnT > 0 || k.bulletT > 0) return 0;
  const busy = k.drift || k.boostT > 0 || k.slipT > 24 || k.invT > 0 || k.starT > 0 || k.pepperT > 0 || k.shieldT > 0 || k.cloudT > 0 || k.crateN > 0
    || k.shrinkT > 0 || k.spinT > 0 || k.squashT > 0 || k.plantT > 0 || k.trickT > 0 || k.stallT > 0 || k.duel?.cueT > 0;
  return busy ? 0.5 : 1;
}

const canvases = new WeakMap(), STEP = 1 / 12;
/** L'aura come immagine per i menu, o null: stesso posto dello sprite, più larga di PAD in alto e ai lati. */
export function auraCanvas(sp, time) {
  const lut = sp.aura ? auraNow(sp.aura, Math.floor(time / STEP) * STEP, { show: true, menu: true }) : null;
  if (!lut) return null;
  let c = canvases.get(sp);
  if (c?.lut === lut) return c.canvas;
  const { w, h, px } = haloOf(sp);
  if (!c) { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const ctx = canvas.getContext('2d'); canvases.set(sp, (c = { canvas, ctx, img: ctx.createImageData(w, h), lut: null })); }
  const out = new Uint32Array(c.img.data.buffer);
  for (let i = 0; i < out.length; i++) out[i] = lut[px[i]];
  c.ctx.putImageData(c.img, 0, 0); c.lut = lut;
  return c.canvas;
}
