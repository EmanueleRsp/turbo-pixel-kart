// Ciò che le prove spargono in pista: casse coi secondi scritti sopra, le tre lettere d'oro, i cristalli.
// Le lettere oscillano invece di girare: di taglio non si leggerebbero.
import { mat, Model, bake, render, pose, FRONT_LIGHT } from './solid.js';
import { cropAll } from './karts.js';

const TAU = Math.PI * 2, PPU = 2.4;
const DIGIT = { 1: ['.##.', '###.', '.##.', '.##.', '.##.', '.##.', '####'], 2: ['####', '..##', '..##', '####', '##..', '##..', '####'], 3: ['####', '..##', '..##', '.###', '..##', '..##', '####'] };
const BAND = { 1: '#2fae5a', 2: '#2f7fe0', 3: '#e0453a' };   // più vale, più si accende

function crate(m, s) {
  const wood = mat('#c98a48'), dark = mat('#8a5428'), band = mat(BAND[s], { shiny: 1 }), ink = mat('#fff6dc', { glow: 2 }), S = 10.5;
  m.box(wood, 0, 0, S, 2 * S, 2 * S, 2 * S, { b: 1, tex: (x, y, z, face) => {
    const [u, v] = face < 2 ? [x, y] : face < 4 ? [y * (face === 2 ? 1 : -1), z] : [x * (face === 4 ? -1 : 1), z];
    if (Math.max(Math.abs(u), Math.abs(v)) > S - 2.6) return band;
    if (DIGIT[s][Math.floor((6.6 - v) / 1.9)]?.[Math.floor((u + 4) / 2)] === '#') return ink;
    return Math.abs(((v + 20) % 5) - 2.5) > 2.1 ? dark : 0;
  } });
}

function letter(m, ch) {
  const g = mat('#ffcf33', { shiny: 1, glow: 1 }), e = { b: 0.8 };
  const bar = (x, z, w, h, o) => m.box(g, x, 0, z, w, 5, h, { ...e, ...o });
  if (ch === 'T') { bar(0, 24, 20, 5.6); bar(0, 13, 6, 20); return; }
  bar(-6, 14.5, 6, 24);
  if (ch === 'P') { bar(1.4, 24, 12, 5); bar(1.4, 13.6, 12, 5); bar(7, 18.8, 5.4, 13); return; }
  m.chain(g, [[-3, 0, 14.4, 3.1], [7.6, 0, 24.6, 3.1]]); m.chain(g, [[-1.6, 0, 15.6, 3.1], [7.8, 0, 4.6, 3.1]]);
}

function crystal(m, f, c = mat('#b05cff', { shiny: 2, glow: 1 }), hi = mat('#e6c4ff', { shiny: 2, glow: 2 })) {
  const z = 13 + Math.sin(f * TAU) * 1.2;
  const face = (x, y) => (Math.floor(((Math.atan2(y, x) / TAU + 1) * 6) % 6) % 2 ? hi : 0);
  m.cyl(c, 0, 0, z + 6, 7.4, 10, { r2: 0.4, tex: face }); m.cyl(c, 0, 0, z - 4.6, 0.4, 11, { r2: 7.4, tex: face });
}

/** In aria: più chiaro, con due ali che battono. Le ali non girano col cristallo, così si vedono sempre. */
function winged(m, f) {
  const wing = mat('#ffffff', { shiny: 1, glow: 1 }), edge = mat('#9fd8ff', { glow: 1 }), up = Math.sin(f * TAU * 2) * 4;
  m.group('fermo', [0, 0, 0]);
  for (const s of [-1, 1]) {
    m.chain(wing, [[s * 6, 2, 15, 2.2], [s * 10.5, 2, 18.5 + up * 0.7, 2.3], [s * 15, 2, 20.5 + up * 1.5, 0.8]]);
    m.chain(edge, [[s * 7, 2.4, 11.6, 1.7], [s * 10.5, 2.4, 13.4 + up * 0.6, 1.6], [s * 13.5, 2.4, 14.4 + up, 0.8]]);
  }
  m.group('obj', [0, 0, 0]);
  crystal(m, 0, mat('#8f7cff', { shiny: 2, glow: 1 }), mat('#e2f4ff', { shiny: 2, glow: 3 }));
}

/** Per nome: [quanti fotogrammi, rotazione al fotogramma f in gradi, costruttore]. */
const TRIAL = {
  ...Object.fromEntries([1, 2, 3].map((s) => [`cassa_${s}`, [20, (f) => 12 + f * 90, (m) => crate(m, s)]])),
  ...Object.fromEntries(['T', 'P', 'K'].map((ch) => [`lettera_${ch}`, [16, (f) => Math.sin(f * TAU) * 38, (m) => letter(m, ch)]])),
  cristallo: [12, (f) => f * 120, crystal],
  cristallo_alto: [12, (f) => f * 120, winged],
  puntino: [1, () => 0, (m) => m.ball(mat('#f3e2ff', { glow: 3 }), 0, 0, 2.4, 2.4, 2.4, 2.4)],   // la strada in aria dalla rampa al cristallo
};
export const isTrial = (type) => !!TRIAL[type];

export function trialFrames(type) {
  const [n, turn, build] = TRIAL[type], list = [];
  for (let i = 0; i < n; i++) {
    const f = i / n, m = new Model().group('obj', [0, 0, 0]);
    build(m, f);
    list.push(render(bake(m, { obj: pose([0, 0, 0], 0, 0, turn(f)), fermo: pose([0, 0, 0], 0, 0, 0) }), { w: 90, h: 90, ax: 45, ay: 80, ppu: PPU, pitch: 14, light: FRONT_LIGHT }));
  }
  const out = cropAll(list);
  out.forEach((s) => { s.ppu = PPU; });
  return out;
}
