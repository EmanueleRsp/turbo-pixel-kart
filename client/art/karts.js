// I kart di partenza e il montaggio di tutti: cassa, pilota, vestito, pose della sterzata, fogli di sprite.
// Ogni costruttore aggiunge i solidi e dice dove si siede il pilota; i kart da vincere stanno in karts-prize.js.
import { mat, Model, bake, render, pose, topOf } from './solid.js';
import { addPilot, charOf } from './pilots.js';
import { dressOf } from './looks.js';
import { addCape, addCharm, bodyPaint, isShifty, paintOver } from './dress.js';
import { dyeing } from './cangiante.js';
import { PRIZE_KARTS } from './karts-prize.js';
import { GOLD, tyre, steel, dark, wheel, steering, exhaust, lamp } from './kart-parts.js';
import { shade, hex } from './pix.js';
import { KART_ANGLES } from '/shared/constants.js';

const KART = {
  classico(m, P, Q) {
    m.box(dark(), 0, 0, 3, 13, 26, 2, { b: 0.6 });
    m.box(P, 0, 10.6, 5, 11, 9, 4.6, { b: 1.3, tx: 0.8, ty: 0.62, sy: -1.2, tex: (x, y, z, f) => (Math.abs(x) < 1.6 && f !== 1 ? Q : 0) });
    m.box(P, 0, 15, 3.4, 17, 3, 2.6, { b: 1 });
    m.pair((s) => {
      m.box(P, s * 7.6, 0, 4.4, 4.6, 12, 4.4, { b: 1.4, tex: (x, y, z) => (Math.abs(z + 0.3) < 0.7 ? Q : 0) });
      m.box(P, s * 5.4, -7.4, 7, 2.6, 8, 4.6, { b: 1.1, ty: 0.7 });
      exhaust(m, s * 5, -14, 6.2, 1.6, 4.4);
      lamp(m, s * 4.4, 14.4, 5.6, 1.4, '#fff3b0');
      lamp(m, s * 7, -13.4, 3.6, 1.1, '#ff5548', true);
    });
    m.box(dark(), 0, -10.4, 5.6, 8, 6, 5, { b: 0.8, tex: (x, y, z, f) => (f === 5 && Math.abs((z + 9) % 1.6) < 0.7 ? -2 : 0) });
    m.box(P, 0, -13.6, 3.2, 17, 2, 2.4, { b: 0.8, tex: (x) => (Math.abs(x) < 2.6 ? Q : 0) });
    m.box(mat('#3b3a4c'), 0, -5.8, 8.6, 8.4, 2.4, 8, { b: 1.1 });
    steering(m, 7.2, 10.4);
    const h = mat(GOLD, { shiny: 1 });
    m.pair((s) => { wheel(m, 'wr', s * 11, -9, 4.6, 4.8, h); wheel(m, s < 0 ? 'wfl' : 'wfr', s * 10.6, 9.4, 3.9, 4, h); });
    return [0, -1.6, 5.4];
  },
  freccia(m, P, Q) {
    m.box(P, 0, 9.5, 3.7, 8.4, 17, 4.2, { b: 1.1, tx: 0.7, ty: 0.4, sy: -4.6, tex: (x, y, z, f) => (Math.abs(x) < 1.1 && f !== 1 ? Q : 0) });
    m.box(P, 0, -4, 4, 11, 16, 4.6, { b: 1.4 });
    m.box(P, 0, 17, 2.4, 18, 3.4, 1.4, { b: 0.5, tex: (x) => (Math.abs(x) > 7.4 ? Q : 0) });
    m.pair((s) => {
      m.box(P, s * 6.8, -1, 4, 4.4, 13, 4.6, { b: 1.2, ty: 0.6, tex: (x, y, z, f) => (f === 4 ? mat('#23202e') : 0) });
      m.box(dark(), s * 5.4, -13, 9.4, 1, 3, 7);
      m.box(P, s * 10, -13.4, 13, 1, 5.6, 4.6, { b: 0.3 });
      lamp(m, s * 4.4, -13.6, 4.6, 1.2, '#ff5548', true);
    });
    m.box(P, 0, -13.4, 13.2, 20, 4.6, 1.3, { rot: [-12, 0, 0], b: 0.3, tex: (x) => (Math.abs(x) < 3 ? Q : 0) });
    m.box(dark(), 0, -11.4, 5, 9, 4, 4, { b: 0.8 });
    exhaust(m, 0, -14, 5.2, 2.1, 4.4, 6);
    m.ball(P, 0, -6.4, 7.6, 4, 5, 4);
    steering(m, 6.4, 9);
    const h = mat('#e8edf4', { shiny: 2 });
    m.pair((s) => { wheel(m, 'wr', s * 11, -9.6, 4.8, 5.2, h); wheel(m, s < 0 ? 'wfl' : 'wfr', s * 10.4, 10.6, 3.8, 3.8, h); });
    return [0, -1.6, 4];
  },
  bolla(m, P, Q) {
    // Scafo a vasca: una sfera tagliata, bordo chiaro e interno scuro.
    m.ball(P, 0, 0, 7, 12, 14, 7.6, { cut: [[0, 0, 1, 2.4]], tex: (x, y, z, f) => (f === 0 && (x / 10) ** 2 + (y / 12) ** 2 < 0.8 ? mat('#38344a') : z < -2.6 ? Q : 0) });
    m.cyl(Q, 0, 0, 9.2, 11.4, 1.6, { flat: 1.17, tex: (x, y, z, f) => (f === 0 && (x / 9.6) ** 2 + (y / 11.4) ** 2 < 0.96 ? mat('#38344a') : 0) });
    m.pair((s) => {
      lamp(m, s * 5.4, 11.6, 7, 2, '#fff3b0');
      lamp(m, s * 6.4, -11.4, 7, 1.7, '#ff5548', true);
      m.ball(P, s * 10.4, 8, 5, 3, 4.6, 3.8); m.ball(P, s * 10.8, -8, 5.2, 3, 4.8, 4);
    });
    exhaust(m, 0, -14, 5.4, 2.3, 4, 10);
    m.chain(steel(), [[-8.6, -7, 10, 0.4], [-9.6, -9, 19, 0.3]]); m.ball(mat(GOLD, { shiny: 1 }), -9.7, -9.1, 20, 1.6);
    steering(m, 6.6, 11.4);
    const h = mat('#fdfdf6', { shiny: 1 });
    m.pair((s) => { wheel(m, 'wr', s * 10.8, -8, 3.6, 4.2, h); wheel(m, s < 0 ? 'wfl' : 'wfr', s * 10.4, 8, 3.4, 3.8, h); });
    return [0, -1.4, 6.6];
  },
  carro(m, P, Q) {
    m.box(P, 0, 0, 6.4, 14, 27, 5.6, { b: 1.2, ty: 0.86, tex: (x, y, z, f) => (f === 5 && Math.abs(x) < 4 ? -1 : 0) });
    m.box(P, 0, 11.4, 7.4, 13, 6, 3.6, { b: 1, ty: 0.4, sy: -1 });
    m.cyl(dark(), 0, 14.4, 8.6, 1.7, 7, { axis: 'y' }); m.cyl(steel(), 0, 18, 8.6, 2.2, 1.8, { axis: 'y', tex: (a, b, c, f) => (f === 0 && a * a + b * b < 2 ? mat('#1d1822') : 0) });
    const link = (x, y, z, f) => (f >= 0 && Math.abs((y * 1 + 40) % 2.6) < 0.8 ? -2 : 0);
    m.pair((s) => {
      // Cingoli: scatola a losanga con le ruote dentro.
      const h = 4.3, l = 13.6;
      m.hull(tyre(), s * 10.2, 0, h, [2.9, l, h], [[1, 0, 0, 2.9], [-1, 0, 0, 2.9], [0, 0, 1, h], [0, 0, -1, h], [0, 1, 0, l], [0, -1, 0, l],
        [0, 1, 1, l + h - 3.4], [0, -1, 1, l + h - 3.4], [0, 1, -1, l + h - 3.4], [0, -1, -1, l + h - 3.4]], { tex: link });
      for (const y of [-9, -3, 3, 9]) { m.cyl(mat(GOLD, { shiny: 1 }), s * 13, y, 4, 2.5, 0.9, { axis: 'x' }); m.cyl(dark(), s * 13.4, y, 4, 0.9, 0.9, { axis: 'x' }); }
      m.box(P, s * 10.2, 0, 9.2, 6.4, 25, 1.6, { b: 0.6, tex: (x, y, z, f) => (Math.abs(y) > 9 && Math.abs(((x + y) % 3 + 3) % 3) < 1.4 ? mat('#2b2a38') : Math.abs(y) > 9 ? mat(GOLD) : 0) });
      m.cyl(steel(), s * 7, -10.4, 13.4, 1.4, 8); m.cyl(dark(), s * 7, -10.4, 17.6, 1.9, 1.6, { tex: (a, b, c, f) => (f === 0 && a * a + b * b < 1.9 ? mat('#120f18') : 0) });
      lamp(m, s * 4.8, -13.2, 7, 1.2, '#ff5548', true); lamp(m, s * 5, 13.8, 8.6, 1.3, '#fff3b0');
    });
    m.box(mat('#3b3a4c'), 0, -6.4, 11, 9.4, 2.6, 6, { b: 1 });
    m.box(Q, 0, -13.4, 5.6, 6, 1, 2.6, { b: 0.3 });
    steering(m, 6.8, 12);
    return [0, -1.8, 7.6];
  },
  moto(m, P, Q) {
    // Scooter: due ruote in fila, scudo davanti, sella lunga e codone tondo.
    m.ball(P, 0, -8, 7.6, 5.2, 7.6, 4.8, { tex: (x, y, z) => (Math.abs(z + 1) < 0.8 ? Q : 0) });
    m.box(P, 0, 1.4, 4, 9, 10, 1.8, { b: 0.6 });
    m.box(mat('#3b3a4c'), 0, -6.4, 12, 6.4, 11, 2, { b: 0.8 });
    m.box(P, 0, 7.8, 8.6, 10.6, 2, 11, { b: 0.8, tx: 0.72, rot: [12, 0, 0], tex: (x, y, z) => (Math.abs(x) < 1.1 ? Q : 0) });
    m.pair((s) => {
      m.ball(P, s * 4.8, -8.6, 6.4, 2, 5, 3.4);
      lamp(m, s * 2.6, -15, 8.4, 1.1, '#ff5548', true);
      m.group('wfl'); m.cyl(dark(), s * 3.6, 9.2, 15.4, 0.7, 6.4, { axis: 'x' }); m.cyl(mat('#33313f'), s * 6.8, 9.2, 15.4, 1.1, 3, { axis: 'x' });
      m.cyl(steel(), s * 6.6, 10, 18, 0.35, 4.6, { rot: [0, s * 22, 0] }); m.ball(steel(), s * 7.8, 10, 20.6, 1.6, 0.7, 1.4);
      m.group('body');
    });
    m.group('wfl'); lamp(m, 0, 11.2, 14.6, 2.3, '#fff3b0'); m.box(P, 0, 10, 14.8, 5.6, 3, 4.6, { b: 1 });
    m.ball(P, 0, 12.4, 6.6, 2.9, 5, 3.6, { cut: [[0, 0, -1, 0]] }); m.cyl(steel(), 0, 11, 8.4, 1, 8, { rot: [14, 0, 0] });
    m.group('body');
    exhaust(m, 5.4, -13, 4, 1.7, 7, 6);
    const h = mat(GOLD, { shiny: 1 });
    wheel(m, 'wr', 0.01, -9.4, 5, 4.2, h); wheel(m, 'wfl', 0.01, 12.4, 4.8, 3.6, h);
    return [0, -3.6, 11.4];
  },
  fuoristrada(m, P, Q) {
    const bar = mat('#e6e9ef', { shiny: 2 });
    m.box(P, 0, 0, 8, 13, 24, 4.6, { b: 1 });
    m.box(P, 0, 9.6, 10, 12, 7, 3.4, { b: 1, ty: 0.7, tex: (x, y, z, f) => (f === 0 && Math.abs(x) > 1.6 && Math.abs(x) < 3 ? Q : 0) });
    m.box(dark(), 0, 0, 5.4, 8, 24, 1.6);
    m.pair((s) => {
      m.box(P, s * 9.6, -9, 11.2, 6.4, 9, 1.5, { b: 0.6 }); m.box(P, s * 9.4, 9.4, 11, 6, 8.4, 1.5, { b: 0.6 });
      // Gabbia: montanti dietro il sedile e barre verso il cofano.
      m.chain(bar, [[s * 5.8, -10.6, 9, 0.85], [s * 5.8, -9.4, 19, 0.85]]);
      m.chain(bar, [[s * 5.8, -9.4, 19, 0.85], [s * 6.4, 6.4, 11, 0.7]]);
      m.cyl(dark(), s * 7.6, -9, 7, 1, 6, { axis: 'x' }); m.cyl(dark(), s * 7.6, 9, 7, 1, 6, { axis: 'x' });
      lamp(m, s * 4, 13.2, 9.6, 1.7, '#fff3b0'); lamp(m, s * 5.4, -12, 8.4, 1.1, '#ff5548', true);
      exhaust(m, s * 3, -13.6, 5.6, 1.4, 4, 4);
      lamp(m, s * 3.4, -8.6, 20.4, 1.5, '#fff3b0');
    });
    m.cyl(bar, 0, -9.4, 19, 0.85, 12, { axis: 'x' });
    m.box(dark(), 0, 14, 7.4, 12, 1.6, 2.4, { b: 0.5 });
    // Ruota di scorta sul retro.
    m.cyl(tyre(), 0, -13.4, 10.6, 4, 2.6, { axis: 'y' }); m.cyl(mat(GOLD, { shiny: 1 }), 0, -14.6, 10.6, 2.2, 0.8, { axis: 'y' });
    steering(m, 6.6, 13.6);
    const h = mat(GOLD, { shiny: 1 });
    m.pair((s) => { wheel(m, 'wr', s * 10.8, -9, 5.8, 5.4, h, 1); wheel(m, s < 0 ? 'wfl' : 'wfr', s * 10.6, 9.4, 5.4, 5, h, 1); });
    return [0, -1.6, 8.6];
  },
};
Object.assign(KART, PRIZE_KARTS);

// Alto quanto serve al pilota più lungo sul kart più alto, col cappello.
export const KART_FRAME = { w: 122, h: 158, ax: 61, ay: 138, ppu: 2.4, pitch: 20, sort: true };
/**
 * Ciò che ogni kart offre a chi ci sta sopra. steer = [x, y] del perno delle ruote davanti (assente: non sterzano);
 * antenna = [x, y, z] della base; cape = dove arriva l'orlo del mantello ([y, z]), sopra o davanti a ciò che c'è dietro (vedi addCape).
 */
export const MOUNT = {
  classico: { steer: [10.5, 9.4], antenna: [-7.6, -12.4, 5], cape: { hem: [-14.6, 9.6] } },
  freccia: { steer: [10.5, 10.6], antenna: [-3.6, -13, 7], cape: { hem: [-11.4, 9.4] } },
  bolla: { steer: [10.5, 8], antenna: [-8.6, -7, 10], cape: { hem: [-14.6, 11.8] } },
  carro: { antenna: [9.6, -11.6, 9.6], cape: { hem: [-14.2, 11] } },
  moto: { steer: [0, 11], antenna: [-4.6, -10.6, 9], cape: { hem: [-14, 13.8] } },
  fuoristrada: { steer: [10.5, 9.4], antenna: [-9.8, -12, 11.6], cape: { hem: [-11.8, 11] } },
  tinozza: { steer: [10.2, 8.8], antenna: [-7.6, -11.4, 11.6], cape: { hem: [-15.4, 13.6] } },
  fornace: { steer: [11, 9.4], antenna: [-10.6, -1, 8.6], cape: { hem: [-13, 17] } },
  gommone: { steer: [10.2, 8.4], antenna: [-9, -13, 11.4], cape: { hem: [-12, 10.8] } },
  rullo: { antenna: [-8, -13, 12], cape: { hem: [-10.4, 13], wide: 12.4 } },
  carrello: { steer: [7.6, 10], antenna: [-7.4, -13.6, 15], cape: { hem: [-13, 15.6] } },
  girevole: { steer: [0, 11], antenna: [7.6, -8, 12], cape: { hem: [-11.4, 13.4], over: [-10.4, 19.4] } },
};

/** Modello completo. `look` (facoltativo): hat, eyes, paint, livery, charm, rarity, shiny; ciò che manca o non si conosce vale «niente». */
export function kartModel(char, body, color, look) {
  const m = new Model(), c = charOf(char), id = KART[body] ? body : 'classico', d = dressOf(look), mount = MOUNT[id];
  const [paint, second] = bodyPaint(c, id, color, d);
  const rider = addPilot(new Model(), c.id, 0, 0, 0, d);
  const seat = KART[id](m, paint, second, topOf(rider.prims));
  paintOver(m.prims, paint, d);
  const { hem, over, wide } = mount.cape, sit = (p) => p && [p[0] - seat[1], p[1] - seat[2]];
  addCape(rider, c.id, d.rarity, { hem: sit(hem), over: sit(over), wide });
  addCharm(m, d.charm, mount.antenna);
  for (const p of rider.prims) m.prims.push({ ...p, c: p.c.map((v, i) => v + seat[i]) });
  return { m, id, seat };
}
/** Pose della sterzata: s = -1 sinistra, 1 destra, 0 dritto. */
export function kartPoses(id, seat, s) {
  if (!s) return {};
  const bike = id === 'moto', roll = pose([0, 0, bike ? 0 : 3], 0, s * (bike ? 15 : 6), 0), pin = MOUNT[id].steer;
  const steer = (k) => (pin ? [pose([k * pin[0], pin[1], 4], 0, 0, -s * 24), ...(bike ? [roll] : [])] : []);
  const lean = pose(seat, 0, s * 9, 0), look = pose([seat[0], seat[1], seat[2] + 8], 0, s * 5, -s * 20);
  return { body: roll, wfl: steer(-1), wfr: steer(1), wr: bike ? roll : [], pilot: [lean, roll], head: [look, lean, roll] };
}

/** Epica e Leggendaria: chi disegna lo sprite gli mette dietro l'aura (client/render/aura.js). */
const glowing = (list, look) => { const { rarity } = dressOf(look); if (rarity >= 3) for (const s of list) s.aura = rarity; return list; };
/** La tinta che cambia: ogni fotogramma ricorda dov'è la sua vernice (campo `dye`), e chi lo disegna chiama prima `dyeNow`. */
const shifting = (list, look) => (isShifty(dressOf(look)) ? list.map(dyeing) : list);
/** Kart completo: 24 angoli × (dritto, sinistra, destra). */
export function buildKart(char, body, color, look) {
  const { m, id, seat } = kartModel(char, body, color, look);
  const set = (s) => {
    const prims = bake(m, kartPoses(id, seat, s));
    return Array.from({ length: KART_ANGLES }, (_, i) => render(prims, { ...KART_FRAME, yaw: i * 360 / KART_ANGLES }));
  };
  const all = glowing(shifting(cropAll([...set(0), ...set(-1), ...set(1)]), look), look), n = KART_ANGLES;
  return { angles: n, frames: all.slice(0, n), lean: { l: all.slice(n, 2 * n), r: all.slice(2 * n) } };
}
/** Una posa per volta, dritta e con la livrea del pilota: per le caselle dei menu, dove il kart intero costerebbe troppo. */
export function kartTurn(char, body, look) {
  const { m, id, seat } = kartModel(char, body, null, look), prims = bake(m, kartPoses(id, seat, 0));
  return (i) => glowing(shifting(cropAll([render(prims, { ...KART_FRAME, yaw: i * 360 / KART_ANGLES })]), look), look)[0];
}
const ICON = { w: 74, h: 60, ax: 37, ay: 48, ppu: 1.14, pitch: 20, sort: true };
/** Il kart da solo e in piccolo, col colore del pilota: nelle caselle strette il pilota lo coprirebbe. */
export function kartIcon(char, body) {
  const c = charOf(char), id = KART[body] ? body : 'classico', d = dressOf(null), m = new Model(), [paint, second] = bodyPaint(c, id, null, d);
  KART[id](m, paint, second, topOf(addPilot(new Model(), c.id, 0, 0, 0, d).prims));
  const prims = bake(m, kartPoses(id, [0, 0, 0], 0));
  return (i) => cropAll([render(prims, { ...ICON, yaw: i * 360 / KART_ANGLES })])[0];
}
/** Stesso ritaglio per tutti i fotogrammi, così l'animazione non balla e si disegnano meno pixel vuoti. */
export function cropAll(list) {
  const { w, h } = list[0];
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (const { px } of list) for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) if (px[o]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const W = x1 - x0 + 1, H = y1 - y0 + 1;
  return list.map((s) => {
    const px = new Uint32Array(W * H);
    for (let y = 0; y < H; y++) px.set(s.px.subarray((y + y0) * w + x0, (y + y0) * w + x0 + W), y * W);
    return { ...s, w: W, h: H, px, ax: s.ax - x0, ay: s.ay - y0 };
  });
}
