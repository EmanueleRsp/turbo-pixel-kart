// Pezzi legati al pilota: aliante, razzo pilota, palloncino, ritratto.
import { mat, Model, bake, render, FRONT_LIGHT } from './solid.js';
import { addHead, addPilot, charOf, headZ } from './pilots.js';
import { cropAll } from './karts.js';
import { dressOf } from './looks.js';
import { addCape, shinyTone } from './dress.js';
import { PILOTS } from './pilots-own.js';
import { bmp, blit, hex, shade, mix, trim, set } from './pix.js';
import { TONES } from '../render/aura.js';
import { KART_ANGLES } from '/shared/constants.js';

const spin = (prims, view) => cropAll(Array.from({ length: KART_ANGLES }, (_, i) => render(prims, { ...view, yaw: i * 360 / KART_ANGLES })));

/** Aliante a delta coi colori del pilota. Stesso punto d'appoggio del kart: si disegna sopra, alla stessa posizione. */
export function buildGlider(char) {
  const [a, b, c] = charOf(char).colors, m = new Model().group('obj', [0, 0, 0]);
  const A = mat(c, { shiny: 1 }), B = mat(b), D = mat(a, { shiny: 1 }), st = mat('#aab4c4', { shiny: 2 });
  m.pair((s) => {
    // Semiala: lastra triangolare inclinata; le fasce seguono il bordo d'attacco.
    const tex = (x, y) => { const u = Math.abs(x), lead = 13 - u * 0.78 - y; return lead < 3.4 ? D : lead > 9 && lead < 13 ? B : u < 2 ? -1 : 0; };
    m.hull(A, 0, -1, 37, [25, 20, 1], [[0, 0, 1, 0.7], [0, 0, -1, 0.7], [-s, 0, 0, 0], [s * 0.78, 1, 0, 13], [s * -0.34, -1, 0, 9.5], [s, 0, 0, 23.5]], { rot: [6, s * 13, 0], tex });
    m.chain(st, [[s * 3.4, -5, 20, 0.5], [s * 9, -4, 34.6, 0.5]]); m.chain(st, [[s * 3.4, 6, 17, 0.5], [s * 8, 3, 35, 0.5]]);
  });
  m.chain(st, [[0, 12.6, 38.4, 0.9], [0, -9, 36, 0.9]]); m.ball(D, 0, 12.6, 38.4, 2);
  m.prism(B, 0, -8, 40, [[-4.4, -3.4], [4, -3.4], [-4.4, 4.4]], 1, { rot: [0, 0, 90] });
  return spin(bake(m), { w: 176, h: 160, ax: 88, ay: 130, ppu: 2.4, pitch: 20 });
}

/** Razzo pilota: siluro lucido con la testa del pilota che spunta dall'abitacolo. */
export function buildRocket(char, look) {
  const ch = charOf(char), [, b, c] = ch.colors, m = new Model().group('obj', [0, 0, 0]);
  const P = mat(c, { shiny: 1 }), W = mat('#f4f1ea', { shiny: 1 }), k = mat('#3f4152', { shiny: 1 });
  m.ball(P, 0, 2, 12, 10.4, 21, 10.4, { cut: [[0, -1, 0, 15]], tex: (x, y) => (y > 13.4 ? W : Math.abs(y + 9) < 1.6 ? W : 0) });
  m.cyl(k, 0, -14, 12, 7.6, 4, { axis: 'y', r2: 8.4 }); m.cyl(mat('#ff9a22', { glow: 3 }), 0, -16.2, 12, 5.8, 0.8, { axis: 'y' }); m.cyl(mat('#fff0a0', { glow: 4 }), 0, -16.6, 12, 3.2, 0.8, { axis: 'y' });
  for (let i = 0; i < 4; i++) { const a = 45 + i * 90, r = a * Math.PI / 180; m.hull(mat(shade(hex(c), 0.06), { shiny: 1 }), Math.sin(r) * 9, -9, 12 + Math.cos(r) * 9, [1.2, 9, 8], [[1, 0, 0, 1], [-1, 0, 0, 1], [0, -1, 0, 7], [0, 0, -1, 3], [0, 0, 1, 7], [0, 1, 1, 4.6]], { rot: [0, a, 0] }); }
  m.pair((s) => { m.ball(W, s * 5.4, 15.4, 15.4, 2.6, 2.2, 2.9); m.ball(mat('#23202e', { shiny: 1 }), s * 5.4, 17, 15.2, 1.5, 1.2, 1.9); });
  m.cyl(mat('#2b2a3a'), 0, 0, 21.4, 6.6, 2); m.cyl(mat(b), 0, 0, 22, 7.2, 1.2);
  addHead(m, ch.id, look, 28);
  return spin(bake(m), { w: 124, h: 160, ax: 62, ay: 135, ppu: 2.4, pitch: 20 });
}

/** Palloncino. `rhomb`: a rombo invece che tondo, per una delle due squadre: si riconosce anche senza guardare il colore. */
export function buildBalloon(color, rhomb = false) {
  const m = new Model().group('obj', [0, 0, 0]), c = mat(color || '#e2323c', { shiny: 1 });
  m.chain(mat('#e8e4dc'), [[0, 0, 0, 0.35], [1, 0, 5, 0.35], [-0.6, 0, 10, 0.35]]);
  m.cone(c, 0, 0, 10.4, 1.7, 2.4);
  if (rhomb) m.hull(c, 0, 0, 19.6, [9, 9, 10], [[1, 0.8, 0.9, 6.6], [-1, 0.8, 0.9, 6.6], [1, -0.8, 0.9, 6.6], [-1, -0.8, 0.9, 6.6], [1, 0.8, -0.9, 6.6], [-1, 0.8, -0.9, 6.6], [1, -0.8, -0.9, 6.6], [-1, -0.8, -0.9, 6.6]].map(([a, b, d]) => [a, b, d, 8.8]));
  else { m.ball(c, 0, 0, 19, 7, 7, 8.4); m.cone(c, 0, 0, 12.6, 4.4, 5, { rot: [180, 0, 0] }); }
  m.ball(mat('#ffffff', { glow: 4 }), -2.8, -6, 22.4, 1.1, 0.8, 1.7);
  return trim(render(bake(m), { w: 60, h: 90, ax: 30, ay: 80, ppu: 2.4, pitch: 8, light: FRONT_LIGHT }));
}

/** Di chi ha `portraitBody` conta anche il busto: con la sola testa, da piccolo, non si riconosce. */
const headModel = (id, d) => (PILOTS[id].portraitBody ? addPilot(new Model(), id, 0, 0, -headZ(id), d, HALO) : addHead(new Model(), id, d, 0, HALO));
/** Di faccia l'aureola orizzontale è una barretta: nei ritratti s'inclina verso chi guarda e si vede il foro, bassa attorno a orecchie e corna. */
const HALO = { tilt: [-38, 0], halo: 0.6 };
/** Ingombro della testa (col cappello) da un dato punto di vista, in unità attorno al suo centro; il collo non conta. */
function headBox(char, d, view) {
  const h = headModel(char, d), ppu = 2, b = render(bake(h), { w: 72, h: 100, ax: 36, ay: 70, ppu, floor: -7, line: false, ...view });
  let x0 = 72, x1 = 0, y0 = 100, y1 = 0;
  for (let y = 0; y < 100; y++) for (let x = 0; x < 72; x++) if (b.px[y * 72 + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { h, x: ((x0 + x1 + 1) / 2 - 36) / ppu, w: (x1 - x0 + 1) / ppu, top: (70 - y0) / ppu, low: (69 - y1) / ppu };
}

/** L'aura di Epica e Leggendaria attorno a una testa: un filo del suo colore; con `wide` anche la luce dentro e l'orlo scuro fuori. */
function haloed(s, rarity, wide) {
  const { w, h, px } = s, tones = TONES[rarity], out = new Uint32Array(px);
  if (!tones) return s;
  const near = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1 && x + i >= 0 && y + j >= 0 && x + i < w && y + j < h && px[(y + j) * w + x + i]) return true; return false; };
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) if (!px[o]) out[o] = near(x, y, 1) ? tones[wide ? 0 : 1] : wide && near(x, y, 2) ? tones[1] : wide && near(x, y, 3) ? tones[2] : 0;
  return { ...s, px: out };
}

/**
 * Ritratto a tre quarti su fondo del colore del pilota, con cornice; sotto i 24 px solo il muso, senza fondo. Il cappello ci sta sempre
 * tutto; branchie e braccia larghissime escono dai lati, o il muso resterebbe minuscolo. */
export function portraitBmp(char, size = 32, look) {
  const ch = charOf(char), d = dressOf(look), [a, , c] = d.shiny ? ch.colors.map(shinyTone(ch.id)) : ch.colors, k = size / 32;
  if (size < 24) { // minimappa e classifica: solo il muso, di fronte, il più grande possibile
    const view = { yaw: 170, pitch: 4 }, q = headBox(ch.id, d, view), tall = q.top - q.low, aura = size >= 14 && TONES[d.rarity], room = size - (aura ? 3 : 1);
    const ppu = Math.min(room / Math.min(q.w, 18), room / tall);
    return haloed(render(bake(q.h), { w: size, h: size, ax: size / 2 - q.x * ppu, ay: size / 2 + (q.top + q.low) / 2 * ppu, ppu, edge: 3.4, light: FRONT_LIGHT, ...view }), aura && d.rarity);
  }
  const b = bmp(size, size);
  // Fondo chiaro e lontano dal colore del muso, a raggi larghi.
  const base = mix(shade(hex(c), 0.16), '#cfe6ff', 0.38), alt = shade(base, 0.07), rim = shade(hex(a), -0.3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) b.px[y * size + x] = Math.sin(Math.atan2(y - size * 0.62, x - size / 2) * 7) > 0 ? base : alt;
  const view = { yaw: 158, pitch: 6 }, q = headBox(ch.id, d, view), tall = q.top - q.low;
  const ppu = Math.min(1.62 * k, (size - 4) / Math.min(q.w, 19), (size - (d.rarity >= 3 ? 8 : 4)) / tall), room = size - tall * ppu;
  const m = addPilot(new Model(), ch.id, 0, 0, 0, d, HALO);
  addCape(m, ch.id, d.rarity);
  for (const p of m.prims) p.c = [p.c[0], p.c[1], p.c[2] - headZ(ch.id)]; // origine al centro della testa
  blit(b, haloed(render(bake(m), { w: size, h: size, ax: size / 2 - q.x * ppu, ay: Math.max(2, room * 0.36) + q.top * ppu, ppu, edge: 2.2, light: FRONT_LIGHT, ...view }), d.rarity, true), 0, 0);
  for (let i = 0; i < size; i++) for (const [x, y] of [[i, 0], [i, size - 1], [0, i], [size - 1, i]]) set(b, x, y, rim);
  for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]]) set(b, x, y, 0);
  return b;
}
