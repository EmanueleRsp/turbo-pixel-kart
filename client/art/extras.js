// Pezzi legati al pilota: aliante, razzo pilota, palloncino, ritratto.
import { mat, Model, bake, render, pose, FRONT_LIGHT } from './solid.js';
import { addHead, addPilot, charOf } from './pilots.js';
import { cropAll } from './karts.js';
import { bmp, blit, hex, shade, mix, trim, set } from './pix.js';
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
export function buildRocket(char) {
  const ch = charOf(char), [, b, c] = ch.colors, m = new Model().group('obj', [0, 0, 0]);
  const P = mat(c, { shiny: 1 }), W = mat('#f4f1ea', { shiny: 1 }), k = mat('#3f4152', { shiny: 1 });
  m.ball(P, 0, 2, 12, 10.4, 21, 10.4, { cut: [[0, -1, 0, 15]], tex: (x, y) => (y > 13.4 ? W : Math.abs(y + 9) < 1.6 ? W : 0) });
  m.cyl(k, 0, -14, 12, 7.6, 4, { axis: 'y', r2: 8.4 }); m.cyl(mat('#ff9a22', { glow: 3 }), 0, -16.2, 12, 5.8, 0.8, { axis: 'y' }); m.cyl(mat('#fff0a0', { glow: 4 }), 0, -16.6, 12, 3.2, 0.8, { axis: 'y' });
  for (let i = 0; i < 4; i++) { const a = 45 + i * 90, r = a * Math.PI / 180; m.hull(mat(shade(hex(c), 0.06), { shiny: 1 }), Math.sin(r) * 9, -9, 12 + Math.cos(r) * 9, [1.2, 9, 8], [[1, 0, 0, 1], [-1, 0, 0, 1], [0, -1, 0, 7], [0, 0, -1, 3], [0, 0, 1, 7], [0, 1, 1, 4.6]], { rot: [0, a, 0] }); }
  m.pair((s) => { m.ball(W, s * 5.4, 15.4, 15.4, 2.6, 2.2, 2.9); m.ball(mat('#23202e', { shiny: 1 }), s * 5.4, 17, 15.2, 1.5, 1.2, 1.9); });
  m.cyl(mat('#2b2a3a'), 0, 0, 21.4, 6.6, 2); m.cyl(mat(b), 0, 0, 22, 7.2, 1.2);
  m.off = [0, 0, 28];
  const h = new Model(); addHead(h, ch.id);
  for (const p of h.prims) { p.c = [p.c[0], p.c[1], p.c[2] + 28]; m.prims.push(p); }
  return spin(bake(m), { w: 124, h: 130, ax: 62, ay: 105, ppu: 2.4, pitch: 20 });
}

export function buildBalloon(color) {
  const m = new Model().group('obj', [0, 0, 0]), c = mat(color || '#e2323c', { shiny: 1 });
  m.chain(mat('#e8e4dc'), [[0, 0, 0, 0.35], [1, 0, 5, 0.35], [-0.6, 0, 10, 0.35]]);
  m.cone(c, 0, 0, 10.4, 1.7, 2.4); m.ball(c, 0, 0, 19, 7, 7, 8.4); m.cone(c, 0, 0, 12.6, 4.4, 5, { rot: [180, 0, 0] });
  m.ball(mat('#ffffff', { glow: 4 }), -2.8, -6, 22.4, 1.1, 0.8, 1.7);
  return trim(render(bake(m), { w: 60, h: 90, ax: 30, ay: 80, ppu: 2.4, pitch: 8, light: FRONT_LIGHT }));
}

/** Ritratto a tre quarti su fondo del colore del pilota, con cornice; sotto i 24 px solo il muso, senza fondo. */
export function portraitBmp(char, size = 32) {
  const ch = charOf(char), [a, , c] = ch.colors, b = bmp(size, size), k = size / 32;
  // Fondo chiaro e lontano dal colore del muso, a raggi larghi.
  const base = mix(shade(hex(c), 0.16), '#cfe6ff', 0.38), alt = shade(base, 0.07), rim = shade(hex(a), -0.3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) b.px[y * size + x] = Math.sin(Math.atan2(y - size * 0.62, x - size / 2) * 7) > 0 ? base : alt;
  if (size < 24) { // minimappa e classifica: solo il muso, di fronte, il più grande possibile
    const h = new Model(), wide = { polpo: 10.6, drago: 8.2, gatto: 8.6, robot: 9.4 }[ch.id] || 8.2, top = { volpe: 11.4, robot: 12.4, pinguino: 11.2, drago: 11.6, gatto: 9.6 }[ch.id] || 9.4, low = 6.8;
    addHead(h, ch.id);
    const ppu = Math.min((size - 1) / (wide * 2), (size - 1) / (top + low) * 1.16);
    const s = render(bake(h), { w: size, h: size, ax: size / 2, ay: size - low * ppu * 0.94, ppu, yaw: 170, pitch: 4, edge: 3.4, light: FRONT_LIGHT });
    return s;
  }
  const m = new Model(); addPilot(m, ch.id, 0, 0, 0);
  const tall = { robot: 1.7, orso: 0.2, pinguino: 1, polpo: 0.4, volpe: 1.4, drago: 1, gatto: 0.4, rana: -0.6 }[ch.id];
  const ppu = 1.5 * k * (ch.id === 'polpo' ? 0.92 : ch.id === 'robot' ? 0.94 : 1);
  const s = render(bake(m, { head: pose([0, 0.6, 12], 0, 0, 0) }), { w: size, h: size, ax: size / 2 + 1.4 * k, ay: size * 0.5 + (13.4 + tall * 0.6) * ppu, ppu, yaw: 158, pitch: 6, edge: 2.2, light: FRONT_LIGHT });
  blit(b, s, 0, 0);
  for (let i = 0; i < size; i++) for (const [x, y] of [[i, 0], [i, size - 1], [0, i], [size - 1, i]]) set(b, x, y, rim);
  for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]]) set(b, x, y, 0);
  return b;
}
