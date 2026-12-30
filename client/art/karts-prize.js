// I sei kart da vincere. Come gli altri: aggiungono i solidi e restituiscono il posto del pilota.
// P = carrozzeria, Q = seconda tinta, top = quanto il pilota (cappello compreso) sporge sopra la seduta.
import { mat } from './solid.js';
import { GOLD, tyre, steel, dark, wheel, steering, exhaust, lamp } from './kart-parts.js';

const HEAD = '#fff3b0', TAIL = '#ff5548';
const four = (m, hub, [rx, ry, rr, rw], [fx, fy, fr, fw], knob) => m.pair((s) => {
  wheel(m, 'wr', s * rx, ry, rr, rw, hub, knob); wheel(m, s < 0 ? 'wfl' : 'wfr', s * fx, fy, fr, fw, hub, knob);
});

export const PRIZE_KARTS = {
  /** Vasca da bagno piena di schiuma, col rubinetto d'ottone davanti. */
  tinozza(m, P, Q) {
    const white = mat('#f7fbff', { shiny: 1 }), foam = mat('#ffffff', { contrast: 0.5 }), brass = mat(GOLD, { shiny: 2 });
    m.ball(P, 0, 0, 9, 11, 16, 8, { cut: [[0, 0, 1, 2.6]], tex: (x, y, z, f) => (f === 0 ? foam : z > 1.7 ? white : z > 0.9 ? Q : 0) });
    m.cyl(white, 0, 0, 11.6, 11.2, 1.8, { flat: 1.42, tex: (x, y, z, f) => (f === 0 && (x / 9.4) ** 2 + (y / 13.8) ** 2 < 1 ? foam : 0) });
    for (const [x, y, r] of [[-6, 9, 3], [5, 10, 2.6], [7.4, 2, 2.8], [-7.6, -1, 3], [6.6, -8, 2.6], [-6, -10, 2.8], [0, 12, 2.6], [1, -12.6, 2.4]]) m.ball(foam, x, y, 13, r, r, r * 0.8);
    for (const [x, y, z, r] of [[-9.6, -9, 14.8, 1.5], [8.6, -11, 15.6, 1.1]]) m.ball(mat('#cfeaff', { shiny: 2, glow: 2 }), x, y, z, r);
    m.chain(brass, [[0, 15.4, 11, 1.2], [0, 15.4, 18.6, 1.2], [0, 11.6, 19.6, 1.1], [0, 10.2, 17.4, 1.1]]);
    m.pair((s) => {
      m.cyl(brass, s * 3, 15.4, 14.4, 1.4, 2, { axis: 'x' });
      lamp(m, s * 7, 11.8, 7, 1.7, HEAD); lamp(m, s * 6, -13.4, 7.6, 1.5, TAIL, true);
    });
    exhaust(m, 0, -16, 6, 2.2, 4, 10); steering(m, 6.2, 15);
    four(m, brass, [10.6, -8.6, 4.2, 4.2], [10.2, 8.8, 3.9, 3.8]);
    return [0, -2.6, 9.6];
  },
  /** Caldaia coricata: griglia accesa davanti, due camini dietro ai lati di chi guida, sportello del focolare in coda. */
  fornace(m, P, Q) {
    const iron = mat('#4b4a5a', { shiny: 1 }), black = mat('#22202c'), fire = mat('#ff9a2e', { glow: 3 }), hot = mat('#ffd76a', { glow: 4 });
    m.cyl(iron, 0, 0, 8.6, 7.6, 27, { axis: 'y', tex: (x, y, z) => (Math.abs(((z + 40) % 8) - 4) < 1 ? P : 0) });
    m.cyl(P, 0, 13.8, 8.6, 7.9, 1.8, { axis: 'y' });
    m.cyl(black, 0, 14.8, 8.6, 5.4, 1.4, { axis: 'y', tex: (x, y, z, f) => (f >= 0 && Math.abs(((x + 30) % 3) - 1.5) < 0.9 ? (Math.abs(x) < 2.4 && y < 1.4 ? hot : fire) : 0) });
    // Da dietro: anello verniciato, sportello con la finestrella accesa e il volantino.
    m.cyl(P, 0, -13.4, 8.6, 7.9, 1.8, { axis: 'y' });
    m.cyl(iron, 0, -14.4, 8.6, 6, 1.2, { axis: 'y', tex: (x, y, z, f) => (f >= 0 && Math.abs(y - 1) < 1.5 && Math.abs(x) < 3.6 ? (Math.abs(((x + 30) % 2.4) - 1.2) < 0.4 ? black : fire) : 0) });
    m.cyl(mat(GOLD, { shiny: 1 }), 0, -15.2, 5.2, 1.5, 0.8, { axis: 'y' });
    m.pair((s) => {
      m.box(P, s * 8.8, -1, 6.4, 4.6, 17, 4.6, { b: 1.2, tex: (x, y, z) => (Math.abs(z) < 0.7 ? Q : 0) });
      m.cyl(iron, s * 7.6, -8, 17.4, 1.9, 11, { r2: 2.3 }); m.cyl(P, s * 7.6, -8, 23, 2.8, 1.7); m.ball(fire, s * 7.6, -8, 23.8, 1.9, 1.9, 1.8); m.ball(hot, s * 7.6, -8, 25, 0.9, 0.9, 1.3);
      lamp(m, s * 6.6, 13.4, 14, 1.4, HEAD); lamp(m, s * 8.8, -9.7, 6.4, 1.4, TAIL, true);
    });
    m.box(mat('#3b3a4c'), 0, -3.6, 15, 9, 9, 2, { b: 0.8 }); steering(m, 5.6, 18);
    four(m, mat(GOLD, { shiny: 1 }), [11.6, -8.6, 5, 4.8], [11.2, 9.4, 4.2, 4.2]);
    return [0, -2, 14.4];
  },
  /** Canotto con le ruote e il fuoribordo. */
  gommone(m, P, Q) {
    m.box(dark(), 0, -1, 5.6, 14, 24, 2.4, { b: 0.8 });
    m.pair((s) => {
      m.chain(P, [[s * 8.8, -13, 8, 4], [s * 9, 6, 8, 4], [s * 5.6, 13.6, 9.4, 3.8], [0, 16.4, 10.4, 3.6]]);
      m.ball(Q, s * 8.8, -13.6, 8, 4.1, 3, 4.1, { cut: [[0, 1, 0, 0]] });
      m.cyl(Q, s * 9, -4, 8, 4.25, 2, { axis: 'y' }); m.cyl(Q, s * 9, 4, 8, 4.25, 2, { axis: 'y' });
      lamp(m, s * 5.4, 16.2, 12.4, 1.4, HEAD); lamp(m, s * 8.8, -16.2, 8, 1.3, TAIL, true);
    });
    // La pagaia appoggiata sul bordo.
    m.chain(mat('#e9d9b4'), [[10.6, -9, 12.4, 0.7], [10.8, 7, 12.8, 0.7]]); m.ball(mat('#d98b4a'), 10.9, 9.6, 12.9, 1.8, 3.6, 0.8);
    m.box(mat('#2f3346', { shiny: 1 }), 0, -15.4, 13.4, 7, 5.6, 6.4, { b: 1.4, tex: (x, y, z) => (Math.abs(z + 1.2) < 0.8 ? P : 0) });
    m.cyl(steel(), 0, -16, 7.6, 1.3, 8);
    m.cyl(mat(GOLD, { shiny: 2 }), 0, -18, 4.6, 3.2, 1, { axis: 'y', tex: (x, y) => (Math.cos(Math.atan2(y, x) * 3) < -0.45 && x * x + y * y > 1.4 ? null : 0) }); m.ball(steel(), 0, -18.6, 4.6, 1.1);
    m.box(mat('#e6c38a'), 0, -4, 9.4, 13, 4.6, 1.8, { b: 0.4 }); steering(m, 5.8, 13);
    four(m, mat('#fdfdf6', { shiny: 1 }), [10.6, -9, 3.8, 3.8], [10.2, 8.4, 3.5, 3.6]);
    return [0, -3, 9.4];
  },
  /** Rullo compressore: il tettuccio sta sempre appena sopra la testa di chi guida, orecchie e cappello compresi. */
  rullo(m, P, Q, top) {
    const roof = Math.max(33, 12.4 + top + 3.6), post = roof - 1;
    m.cyl(mat('#8d97a8', { shiny: 2 }), 0, 11.6, 7.4, 7.4, 20, { axis: 'x', tex: (x, y, z, f) => (f >= 0 && x * x + y * y < 14 ? P : Math.abs(((z + 40) % 5) - 2.5) < 0.4 ? -1 : 0) });
    m.pair((s) => {
      m.box(P, s * 11.4, 7, 9, 1.8, 16, 3, { b: 0.5 });
      m.chain(steel(), [[s * 7.4, -11.6, 12, 0.9], [s * 7.4, -11, post, 0.9]]); m.chain(steel(), [[s * 7.4, 3.4, 12, 0.9], [s * 7.4, 2.6, post, 0.9]]);
      lamp(m, s * 6, 3.6, 13, 1.6, HEAD); lamp(m, s * 6.2, -14.2, 10.4, 1.5, TAIL, true);
    });
    const stripe = (u) => Math.abs(((u % 4) + 4) % 4) < 2;
    m.box(P, 0, -5, 8.8, 17, 18, 7.4, { b: 1.2, tex: (x, y, z, f) => (f === 5 && z < -0.6 ? (stripe(x + z) ? mat('#2b2a38') : mat(GOLD)) : Math.abs(z + 1) < 1 && f !== 5 ? Q : 0) });
    m.box(P, 0, -4.4, roof, 17, 16, 1.6, { b: 0.7, tex: (x, y, z, f) => (f === 0 && Math.abs(x) > 5 ? Q : 0) });
    m.cyl(mat('#ff9a2e', { glow: 3, shiny: 1 }), 0, -4.4, roof + 1.7, 1.5, 1.8);
    m.cyl(steel(), -6.4, 4, 16, 1.2, 8); steering(m, 2.8, 16.6);
    m.pair((s) => wheel(m, 'wr', s * 10.6, -9, 5.6, 5.4, mat(GOLD, { shiny: 1 }), 1));
    return [0, -4.6, 12.4];
  },
  /** Carrello della spesa, con la spesa dentro. */
  carrello(m, P, Q) {
    const bar = steel(), inside = mat('#38344a');
    const grid = (x, y, z, f) => (f > 3 ? 0 : f === 0 ? inside : 0) || (Math.abs((((f < 4 ? y : x) + 60) % 3)) < 0.9 || Math.abs(((z + 28) % 2.8)) < 0.8 ? bar : -3);
    m.box(dark(), 0, 0, 5, 11, 24, 1.6, { b: 0.5 });
    m.box(mat('#6e7688'), 0, 1.4, 10.4, 14, 21, 8, { ty: 1.1, tx: 1.1, tex: grid });
    // I pannelli colorati: davanti la pubblicità, dietro la ribaltina.
    m.box(P, 0, 12.7, 10.8, 11, 1, 5, { b: 0.4, rot: [-7, 0, 0], tex: (x, y, z) => (x * x / 9 + z * z / 2.6 < 1 ? Q : 0) });
    m.box(P, 0, -10.4, 11, 12.4, 1.2, 6.4, { b: 0.5, rot: [7, 0, 0], tex: (x, y, z) => (Math.abs(z) < 0.8 ? Q : 0) });
    m.pair((s) => {
      m.box(P, s * 8.1, 1.6, 11.6, 0.9, 12, 3.6, { b: 0.3, rot: [0, s * 6, 0] });
      m.chain(P, [[s * 8.2, -10, 14.8, 0.9], [s * 8.2, 13, 14.8, 0.9]]); m.chain(bar, [[s * 6.4, -11, 5, 0.8], [s * 7, -15.4, 16.4, 0.8]]);
      lamp(m, s * 6.4, 13.4, 7, 1.5, HEAD); lamp(m, s * 5.6, -12.4, 6.4, 1.4, TAIL, true);
    });
    m.chain(P, [[-8.2, 13, 14.8, 0.9], [8.2, 13, 14.8, 0.9]]);
    m.cyl(P, 0, -15.4, 16.6, 1.4, 17, { axis: 'x', tex: (x, y, z) => (Math.abs(z) > 6.6 ? Q : 0) });
    m.box(mat('#e8c23c'), -4.2, 9.4, 16, 4, 4, 5.4, { b: 0.4, tex: (x, y, z) => (Math.abs(z) < 1 ? mat('#d9473f') : 0) }); m.ball(mat('#7cc84f'), 3.8, 9.6, 15.6, 2.8);
    exhaust(m, 0, -13.4, 6.4, 2.1, 5, 8); steering(m, 5.8, 13.6);
    four(m, mat('#e8edf4', { shiny: 2 }), [8, -9.6, 3.5, 3], [7.6, 10, 3.2, 2.8]);
    return [0, -2.4, 10.6];
  },
  /** Poltrona da ufficio spinta da un estintore. Lo schienale resta basso: in gara la testa del pilota si deve vedere. */
  girevole(m, P, Q) {
    const hub = mat(GOLD, { shiny: 1 }), red = mat('#e2382f', { shiny: 2 });
    for (let i = 0; i < 5; i++) {
      const a = (i * 72 + 90) * Math.PI / 180, x = Math.cos(a) * 11, y = Math.sin(a) * 11;
      m.group('body').chain(steel(), [[0, 0, 5, 1.5], [x, y, 4, 1.2]]);
      wheel(m, i ? 'wr' : 'wfl', i ? x : 0.01, y, 2.9, 2.7, hub);
    }
    m.group('body'); m.cyl(steel(), 0, 0, 7, 1.7, 6);
    m.box(P, 0, 0.4, 11, 16, 16, 3.4, { b: 1.5 }); m.box(mat('#3a3f58'), 0, 0.4, 12.6, 13.6, 13.6, 1.6, { b: 0.7 });
    m.box(P, 0, -8.2, 15.4, 15, 2.8, 8.6, { b: 1.3, tx: 0.86, rot: [-8, 0, 0], tex: (x, y, z) => (Math.abs(z - 1.6) < 0.8 ? Q : 0) });
    m.pair((s) => { m.chain(dark(), [[s * 8.4, -4, 11, 0.9], [s * 9, -3, 16.6, 0.9], [s * 9, 4.6, 16.6, 1.3]]); lamp(m, s * 5.8, 8.2, 11, 1.4, HEAD); lamp(m, s * 6, -10, 13.4, 1.3, TAIL, true); });
    m.cyl(red, 0, -14.2, 12, 3, 9, { tex: (x, y, z, f) => (f < 0 && Math.abs(z) < 1.4 ? mat('#fdfdf6') : 0) }); m.ball(red, 0, -14.2, 16.6, 3, 3, 1.8);
    m.cyl(dark(), 0, -14.2, 18.8, 1, 2.2); m.cone(dark(), 0, -17, 19.2, 1.7, 5, { axis: 'y', r2: 0.8 });
    steering(m, 7.4, 16.6);
    return [0, -1.2, 12.6];
  },
};
