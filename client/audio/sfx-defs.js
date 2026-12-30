// Effetti: descrizioni per dsp.js. `g` è il volume nel mix, `gap` il tempo minimo in secondi tra due esecuzioni.
import { VERSI_SFX } from './versi-own.js';

const n = (...m) => m;

export const SFX = {
  // --- menu ---
  muovi: { g: 0.35, gap: 0.03, layers: [{ w: 'sq', d: 0.25, f: [880, 990], len: 0.045, p: 1 }] },
  ok: { g: 0.5, layers: [{ w: 'sq', d: 0.25, n: n(76, 83, 88), st: 0.045, len: 0.24, h: 0.3 }] },
  indietro: { g: 0.45, layers: [{ w: 'sq', d: 0.25, n: n(79, 72, 67), st: 0.045, len: 0.2, h: 0.3 }] },
  errore: { g: 0.45, layers: [{ w: 'sq', d: 0.5, n: n(52, 51, 52, 51), st: 0.06, len: 0.24, h: 0.8 }] },
  pausa: { g: 0.38, layers: [{ w: 'sq', d: 0.5, n: n(84, 76, 84, 76), st: 0.07, len: 0.34, h: 0.5 }] },
  avviso: { g: 0.45, layers: [{ w: 'tri', n: n(79, 84), st: 0.09, len: 0.3, h: 0.3 }, { w: 'sq', d: 0.12, n: n(79, 84), st: 0.09, len: 0.3, h: 0.3, v: 0.3 }] },

  // --- partenza e giri ---
  conto: { g: 0.6, layers: [{ w: 'sq', d: 0.5, n: n(67), len: 0.32, h: 0.45, v: 0.7 }, { w: 'tri', n: n(55), len: 0.32, h: 0.4 }] },
  via: { g: 0.75, layers: [{ w: 'sq', d: 0.25, n: n(79), len: 0.85, h: 0.5, vib: [0.15, 7] }, { w: 'sq', d: 0.5, n: n(83), len: 0.85, h: 0.5, v: 0.6 }, { w: 'tri', n: n(67), len: 0.85, h: 0.4 }] },
  scatto: { g: 0.7, layers: [{ w: 'saw', f: [120, 420, 980], len: 0.6, h: 0.3, lp: [900, 5200] }, { w: 'noise', f: [3000, 14000], len: 0.7, h: 0.2, hp: 700, v: 0.6 }] },
  ingolfa: { g: 0.6, layers: [0, 0.13, 0.27, 0.44].map((t, i) => ({ w: 'noise', f: 1500 - i * 200, t, len: 0.11, p: 1.4, lp: 1100 })).concat({ w: 'sq', d: 0.25, f: [130, 45], len: 0.55, trem: [1, 11], v: 0.6 }) },
  giro: { g: 0.6, layers: [{ w: 'sq', d: 0.25, n: n(76, 81, 88), st: 0.08, len: 0.5, h: 0.35 }, { w: 'tri', n: n(64, 69, 76), st: 0.08, len: 0.5, h: 0.35 }] },
  arrivo: { g: 0.6, layers: [{ w: 'sq', d: 0.25, n: n(72, 76, 79, 84, 79, 84), st: 0.06, len: 0.7, h: 0.45 }] },
  foto: { g: 0.6, layers: [{ w: 'noise', f: [9000, 14000], len: 0.05, hp: 1800, p: 1 }, { w: 'noise', f: [12000, 5000], t: 0.09, len: 0.09, hp: 1200, p: 1.2 }, { w: 'sq', d: 0.25, n: n(84, 91, 96), st: 0.06, t: 0.24, len: 0.5, h: 0.45, v: 0.8 }] },
  riavvolgi: { g: 0.4, layers: [{ w: 'noise', f: [3000, 12000, 4000], len: 0.34, hp: 600, a: 0.04, h: 0.3 }, { w: 'tri', f: [980, 420, 760], len: 0.3, trem: [0.7, 24], v: 0.7 }] },
  contromano: { g: 0.38, gap: 0.8, layers: [{ w: 'sq', d: 0.5, n: n(70, 70, 64, 64), st: 0.1, len: 0.4, h: 0.85 }] },

  // --- guida ---
  salto: { g: 0.32, gap: 0.05, layers: [{ w: 'sq', d: 0.25, f: [260, 520], len: 0.09, p: 1 }] },
  derapata: { g: 0.3, layers: [{ w: 'noise', f: [9000, 5000], len: 0.16, hp: 1200, lp: 5200 }] },
  carica1: { g: 0.4, layers: [{ w: 'sq', d: 0.12, n: n(81, 88), st: 0.035, len: 0.14, h: 0.3 }] },
  carica2: { g: 0.45, layers: [{ w: 'sq', d: 0.12, n: n(83, 90, 95), st: 0.035, len: 0.18, h: 0.3 }] },
  carica3: { g: 0.5, layers: [{ w: 'sq', d: 0.12, n: n(85, 92, 97, 101), st: 0.035, len: 0.26, h: 0.35, vib: [0.4, 18] }] },
  turbo1: { g: 0.55, layers: [{ w: 'noise', f: [4000, 13000, 7000], len: 0.32, hp: 700, p: 1.3 }, { w: 'saw', f: [190, 420], len: 0.22, lp: 2600, v: 0.5 }] },
  turbo2: { g: 0.62, layers: [{ w: 'noise', f: [4000, 15000, 7000], len: 0.46, hp: 600, p: 1.3 }, { w: 'saw', f: [190, 560], len: 0.34, lp: 3200, v: 0.6 }] },
  turbo3: { g: 0.7, layers: [{ w: 'noise', f: [4000, 17000, 6000], len: 0.65, hp: 500, p: 1.2 }, { w: 'saw', f: [190, 760, 640], len: 0.5, lp: 4200, v: 0.7 }, { w: 'sq', d: 0.12, f: [380, 1520], len: 0.3, v: 0.3 }] },
  freccia: { g: 0.6, gap: 0.12, layers: [{ w: 'sq', d: 0.25, f: [330, 1320], len: 0.24, h: 0.2, v: 0.6 }, { w: 'noise', f: [5000, 15000], len: 0.36, hp: 900, v: 0.7 }] },
  peperoncino: { g: 0.72, layers: [{ w: 'noise', f: [2500, 9000, 4500], len: 0.75, h: 0.15, hp: 250, lp: [5000, 1800] }, { w: 'saw', f: [110, 330, 280], len: 0.55, lp: 2000, v: 0.7 }] },
  scia: { g: 0.42, layers: [{ w: 'noise', f: 16000, a: 0.12, len: 0.5, h: 0.3, hp: [800, 3000], lp: [2500, 8000] }] },
  acrobazia: { g: 0.5, layers: [{ w: 'sq', d: 0.25, n: n(79, 83, 86, 91, 95), st: 0.035, len: 0.3, h: 0.45 }] },
  atterra: { g: 0.45, gap: 0.08, layers: [{ w: 'sin', f: [150, 60], len: 0.13 }, { w: 'noise', f: 2500, len: 0.09, lp: 1400, v: 0.7 }] },
  urto: { g: 0.6, gap: 0.08, layers: [{ w: 'sq', d: 0.5, f: [230, 90], len: 0.1, v: 0.6 }, { w: 'noise', f: 4200, len: 0.09, lp: 3000 }] },
  muro: { g: 0.6, gap: 0.14, layers: [{ w: 'noise', f: [3500, 900], len: 0.2, lp: 2200 }, { w: 'sin', f: [120, 45], len: 0.2 }] },
  caduta: { g: 0.6, layers: [{ w: 'tri', f: [1300, 1000, 180], len: 0.95, h: 0.5, vib: [0.3, 9] }] },
  tuffo: { g: 0.7, layers: [{ w: 'noise', f: [2500, 9000, 2500], len: 0.6, a: 0.02, lp: [3500, 700], hp: 180 }, { w: 'sin', f: [500, 90], len: 0.16, v: 0.6 }] },
  lava: { g: 0.7, layers: [{ w: 'noise', f: 13000, len: 0.9, a: 0.03, hp: [1200, 4000], trem: [0.5, 23] }, { w: 'sin', f: [240, 55], len: 0.35, v: 0.8 }] },
  ritorno: { g: 0.45, layers: [{ w: 'tri', n: n(60, 67, 72, 79, 84), st: 0.06, len: 0.42, h: 0.5 }, { w: 'sq', d: 0.12, n: n(72, 79, 84, 91, 96), st: 0.06, len: 0.42, h: 0.5, v: 0.25 }] },
  planata: { g: 0.5, layers: [{ w: 'noise', f: 9000, a: 0.03, len: 0.4, hp: 300, lp: [900, 4500] }, { w: 'tri', f: [330, 880], len: 0.35, v: 0.5 }] },
  fineplanata: { g: 0.4, layers: [{ w: 'noise', f: 8000, len: 0.22, lp: [3500, 700] }, { w: 'tri', f: [700, 260], len: 0.2, v: 0.5 }] },
  antigrav: { g: 0.55, layers: [{ w: 'sin', f: [280, 1150], len: 0.32, vib: [1.2, 28] }, { w: 'sq', d: 0.12, f: [560, 2300], len: 0.24, v: 0.25 }] },

  // --- rivali ---
  // Preavviso e mossa di ciascuno: il primo cresce per un secondo, la seconda è il colpo.
  rivale_banane: { g: 0.7, layers: [0, 0.3, 0.55, 0.75].map((t, i) => ({ w: 'saw', f: [300 + i * 40, 250 + i * 40], t, len: 0.14, lp: 1900, h: 0.6 })) },
  mossa_banane: { g: 0.85, layers: [{ w: 'saw', f: [470, 390, 330], len: 0.5, h: 0.6, lp: 2400 }, { w: 'sq', d: 0.25, f: [235, 195, 165], len: 0.5, h: 0.6, v: 0.6 }] },
  rivale_fuoco: { g: 0.65, layers: [{ w: 'noise', f: [1200, 7000], a: 0.4, len: 0.95, h: 0.4, lp: [500, 3800] }, { w: 'saw', f: [70, 170], len: 0.95, h: 0.5, lp: 900, trem: [0.6, 14] }] },
  mossa_fuoco: { g: 0.8, layers: [{ w: 'noise', f: [6000, 1800], len: 0.7, lp: [4200, 700], h: 0.2 }, { w: 'saw', f: [260, 70], len: 0.5, lp: 1600, v: 0.7 }] },
  rivale_bolle: { g: 0.6, layers: [0, 0.2, 0.4, 0.56, 0.7, 0.82].map((t, i) => ({ w: 'sin', f: [220 + i * 60, 520 + i * 90], t, len: 0.12 })) },
  mossa_bolle: { g: 0.7, layers: [{ w: 'sin', f: [700, 180, 420], len: 0.3 }, { w: 'noise', f: [1800, 500], len: 0.3, lp: 1200, v: 0.7 }, { w: 'sin', f: [300, 900], t: 0.2, len: 0.16, v: 0.7 }] },
  rivale_rullo: { g: 0.7, layers: [{ w: 'tri', f: [70, 240], len: 1, h: 0.7, vib: [0.8, 9] }, { w: 'noise', f: [500, 1600], a: 0.2, len: 0.95, h: 0.5, lp: [400, 1500], v: 0.6 }] },
  mossa_rullo: { g: 0.9, layers: [{ w: 'sin', f: [170, 38], len: 0.55 }, { w: 'noise', f: [2200, 400], len: 0.35, lp: [1800, 300] }, { w: 'sq', d: 0.5, f: [120, 60], len: 0.3, lp: 900, v: 0.5 }] },
  debole: { g: 0.7, gap: 1.2, layers: [{ w: 'tri', n: n(72, 79, 86), st: 0.07, len: 0.34, h: 0.4 }, { w: 'sq', d: 0.12, n: n(84, 91, 98), st: 0.07, len: 0.34, h: 0.4, v: 0.3 }] },

  // --- oggetti ---
  scatola: { g: 0.6, gap: 0.05, layers: [{ w: 'metal', f: [16000, 9000], len: 0.2, hp: 2500, v: 0.5 }, { w: 'sq', d: 0.12, n: n(96, 91, 99, 103), st: 0.028, len: 0.2, h: 0.2, v: 0.5 }] },
  rotella: { g: 0.24, gap: 0.04, layers: [{ w: 'sq', d: 0.25, n: n(84, 88), st: 0.018, len: 0.04, h: 0.6 }] },
  oggetto: { g: 0.55, layers: [{ w: 'sq', d: 0.25, n: n(84, 91, 84, 91, 96), st: 0.045, len: 0.36, h: 0.5 }] },
  lancio: { g: 0.5, gap: 0.05, layers: [{ w: 'sq', d: 0.25, f: [420, 1100, 620], len: 0.17 }, { w: 'noise', f: 10000, len: 0.12, hp: 1500, v: 0.4 }] },
  posa: { g: 0.45, gap: 0.05, layers: [{ w: 'tri', f: [700, 320], len: 0.1 }, { w: 'sq', d: 0.5, f: [300, 180], len: 0.05, t: 0.08, v: 0.5 }] },
  testacoda: { g: 0.65, layers: [{ w: 'sq', d: 0.25, f: [900, 420, 700, 320, 500, 220], len: 0.62, h: 0.4 }, { w: 'noise', f: 6000, len: 0.3, hp: 900, lp: 4200, v: 0.45 }] },
  capriola: { g: 0.75, layers: [{ w: 'noise', f: [5000, 1200], len: 0.35, lp: [4500, 900] }, { w: 'sq', d: 0.5, f: [420, 110], len: 0.5, h: 0.3, vib: [2, 13], v: 0.6 }] },
  schiaccia: { g: 0.7, layers: [{ w: 'sin', f: [220, 48], len: 0.24 }, { w: 'noise', f: [2600, 700], len: 0.16, lp: 1600 }, { w: 'sq', d: 0.12, f: [300, 700, 260], t: 0.12, len: 0.2, v: 0.3 }] },
  scossa: { g: 0.6, layers: [{ w: 'metal', f: [7000, 1500], len: 0.4, trem: [0.8, 40] }, { w: 'saw', f: [1500, 90], len: 0.35, v: 0.5 }] },
  parato: { g: 0.55, layers: [{ w: 'metal', f: 6200, len: 0.2, hp: 1500, v: 0.4 }, { w: 'sq', d: 0.25, f: [1500, 1250], len: 0.16, v: 0.6 }] },
  moneta: { g: 0.42, gap: 0.04, layers: [{ w: 'sq', d: 0.5, n: n(86, 93), st: 0.055, len: 0.32, h: 0.15, p: 1.8 }] },
  perdimonete: { g: 0.5, layers: [0, 0.07, 0.15].map((t, i) => ({ w: 'sq', d: 0.5, n: n(93 - i * 3, 86 - i * 3), st: 0.03, t, len: 0.14, v: 0.6 })) },
  potenza: { g: 0.6, layers: [{ w: 'sq', d: 0.25, n: n(79, 84, 88, 91, 96, 100), st: 0.04, len: 0.5, h: 0.45, vib: [0.25, 12] }, { w: 'tri', n: n(67, 72, 76, 79), st: 0.06, len: 0.5, h: 0.4, v: 0.7 }] },
  lettera: { g: 0.6, layers: [{ w: 'sq', d: 0.25, n: n(76, 83, 88, 95), st: 0.06, len: 0.5, h: 0.4 }, { w: 'tri', n: n(64, 71, 76, 83), st: 0.06, len: 0.5, h: 0.4, v: 0.7 }] },
  rompicassa: { g: 0.6, gap: 0.05, layers: [{ w: 'noise', f: [4200, 1100], len: 0.16, lp: 2600 }, { w: 'sq', d: 0.5, f: [260, 120], len: 0.08, v: 0.5 }, { w: 'tri', n: n(91, 86), st: 0.07, t: 0.08, len: 0.3, h: 0.2, v: 0.8 }] },
  tuttelecasse: { g: 0.7, layers: [{ w: 'noise', f: [4200, 1100], len: 0.2, lp: 2600 }, { w: 'sq', d: 0.25, n: n(72, 76, 79, 84, 91), st: 0.07, t: 0.08, len: 0.7, h: 0.5 }, { w: 'tri', n: n(60, 64, 67, 72, 79), st: 0.07, t: 0.08, len: 0.7, h: 0.5 }] },
  cristallo: { g: 0.45, gap: 0.04, layers: [{ w: 'sin', n: n(93, 100, 105), st: 0.05, len: 0.4, h: 0.2, p: 1.6 }, { w: 'metal', f: 11000, len: 0.18, hp: 5000, v: 0.2 }] },
  esplosione: { g: 0.95, gap: 0.08, layers: [{ w: 'noise', f: [6000, 900, 400], len: 1.0, lp: [5000, 350], p: 1.8, h: 0.05 }, { w: 'sin', f: [130, 32], len: 0.6 }, { w: 'noise', f: 12000, len: 0.06, v: 0.6 }] },
  instabile: { g: 0.95, gap: 0.05, layers: [{ w: 'metal', f: [5200, 1800], len: 0.12, v: 0.7 }, { w: 'noise', f: [9000, 1400, 500], len: 0.7, lp: [7000, 500], p: 2 }, { w: 'sq', d: 0.25, f: [420, 60], len: 0.26, v: 0.5 }, { w: 'sin', f: [170, 40], len: 0.45 }] },   // più secca e acuta della bomba
  rimbalzo: { g: 0.42, gap: 0.05, layers: [{ w: 'sq', d: 0.25, f: [1250, 880], len: 0.09 }, { w: 'metal', f: 7000, len: 0.05, hp: 2000, v: 0.35 }] },
  svanisce: { g: 0.35, gap: 0.06, layers: [{ w: 'noise', f: [7000, 2500], len: 0.13, lp: 4000 }, { w: 'tri', f: [500, 200], len: 0.1, v: 0.6 }] },
  fulmine: { g: 0.95, layers: [{ w: 'noise', f: [18000, 2500, 700], len: 1.15, p: 1.6, lp: [9000, 700], trem: [0.4, 17] }, { w: 'saw', f: [2200, 60], len: 0.32, v: 0.6 }, { w: 'sin', f: [90, 34], t: 0.08, len: 0.8, v: 0.8 }] },
  inchiostro: { g: 0.65, layers: [{ w: 'sin', f: [190, 620, 140], len: 0.26 }, { w: 'noise', f: [3500, 1200], t: 0.1, len: 0.34, lp: [2600, 600] }, { w: 'sin', f: [520, 170], t: 0.24, len: 0.12, v: 0.5 }] },
  stellainizio: { g: 0.6, layers: [{ w: 'sq', d: 0.25, n: n(72, 76, 79, 84, 88, 91, 96, 100), st: 0.045, len: 0.55, h: 0.5 }, { w: 'tri', n: n(60, 64, 67, 72, 76, 79, 84, 88), st: 0.045, len: 0.55, h: 0.5 }] },
  stellafine: { g: 0.4, layers: [{ w: 'sq', d: 0.25, n: n(96, 91, 88, 84, 79), st: 0.05, len: 0.34, h: 0.4 }] },
  razzoinizio: { g: 0.85, layers: [{ w: 'noise', f: [2000, 9000], len: 1.0, h: 0.25, lp: [1200, 5200], a: 0.02 }, { w: 'saw', f: [70, 260], len: 0.8, lp: 1500, h: 0.2, v: 0.8 }] },
  razzofine: { g: 0.5, layers: [{ w: 'noise', f: [7000, 1800], len: 0.5, lp: [3500, 500] }, { w: 'saw', f: [230, 60], len: 0.45, lp: 1200, v: 0.7 }] },
  megafono: { g: 0.95, layers: [{ w: 'sq', d: 0.5, f: 311, len: 0.7, h: 0.75, p: 1 }, { w: 'sq', d: 0.25, f: 392, len: 0.7, h: 0.75, p: 1, v: 0.8 }, { w: 'saw', f: 156, len: 0.7, h: 0.75, p: 1, v: 0.6 }] },
  clacson: { g: 0.6, gap: 0.12, layers: [0, 0.17].flatMap((t) => [{ w: 'sq', d: 0.5, n: n(69), t, len: t ? 0.24 : 0.11, h: 0.8 }, { w: 'sq', d: 0.25, n: n(73), t, len: t ? 0.24 : 0.11, h: 0.8, v: 0.8 }]) },
  // I clacson del garage: stessa durata breve, ognuno si riconosce alla prima nota.
  clacson_campanello: { g: 0.6, gap: 0.12, layers: [0, 0.16].flatMap((t) => [{ w: 'sin', n: n(96), t, len: 0.42, h: 0.05, p: 2 }, { w: 'sin', n: n(103), t, len: 0.3, h: 0.05, p: 2.2, v: 0.5 }, { w: 'metal', f: 9000, t, len: 0.05, hp: 3000, v: 0.25 }]) },
  clacson_papera: { g: 0.62, gap: 0.12, layers: [0, 0.2].map((t) => ({ w: 'saw', f: [420, 560, 330], t, len: 0.16, h: 0.5, lp: [2600, 1100], trem: [0.45, 70] })) },
  clacson_nave: { g: 0.72, gap: 0.12, layers: [{ w: 'saw', n: n(38), len: 0.95, a: 0.06, h: 0.8, lp: 700 }, { w: 'tri', n: n(45), len: 0.95, a: 0.06, h: 0.8, v: 0.7 }, { w: 'sq', d: 0.5, n: n(38), len: 0.95, a: 0.06, h: 0.8, lp: 500, v: 0.5 }] },
  clacson_trombetta: { g: 0.55, gap: 0.12, layers: [{ w: 'saw', n: n(72, 76, 79, 84, 84), st: 0.085, len: 0.62, h: 0.75, lp: 3600 }, { w: 'sq', d: 0.25, n: n(72, 76, 79, 84, 84), st: 0.085, len: 0.62, h: 0.75, v: 0.4 }] },
  clacson_treno: { g: 0.6, gap: 0.12, layers: [[0, 0.16], [0.24, 0.5]].flatMap(([t, len]) => [66, 70, 75].map((k) => ({ w: 'sq', d: 0.5, n: n(k), t, len, a: 0.02, h: 0.85, lp: 2400, v: 0.6 }))) },
  // Il cassetto della cassa: scatto, campanello, monete.
  acquisto: { g: 0.6, gap: 0.15, layers: [{ w: 'noise', f: [5200, 1800], len: 0.07, lp: 3200 }, { w: 'sin', n: n(95), t: 0.08, len: 0.55, h: 0.08, p: 1.6 }, { w: 'metal', f: 8200, t: 0.08, len: 0.1, hp: 3000, v: 0.3 }, { w: 'sq', d: 0.5, n: n(86, 93, 98), st: 0.07, t: 0.2, len: 0.36, h: 0.2, v: 0.5 }] },
  // «Il suo verso»: ogni pilota ha il proprio.
  ...VERSI_SFX,
  fantasma: { g: 0.6, layers: [{ w: 'sin', f: [420, 720, 380, 640, 300], len: 0.85, a: 0.06, h: 0.4, vib: [0.7, 7] }, { w: 'tri', f: [630, 1080, 570, 960, 450], len: 0.85, a: 0.06, h: 0.4, v: 0.35 }] },
  morso: { g: 0.6, layers: [{ w: 'sq', d: 0.5, f: [300, 620], len: 0.06, v: 0.6 }, { w: 'noise', f: 7000, t: 0.06, len: 0.06, lp: 4500 }, { w: 'sin', f: [240, 80], t: 0.06, len: 0.13 }] },
  fuoco: { g: 0.5, gap: 0.06, layers: [{ w: 'noise', f: [8000, 2500], len: 0.22, lp: [4500, 900] }, { w: 'saw', f: [520, 170], len: 0.17, lp: 2200, v: 0.7 }] },
  boomerang: { g: 0.5, layers: [{ w: 'noise', f: 9000, len: 0.55, hp: 500, lp: 3500, trem: [1, 14], h: 0.4 }, { w: 'tri', f: [500, 900], len: 0.45, trem: [1, 14], v: 0.6 }] },
  molla: { g: 0.6, layers: [{ w: 'tri', f: [160, 900], len: 0.4, vib: [1.6, 22], h: 0.3 }, { w: 'sq', d: 0.12, f: [320, 1800], len: 0.3, vib: [1.6, 22], v: 0.25 }] },
  pianta: { g: 0.55, layers: [{ w: 'sq', d: 0.5, f: [110, 240, 150, 330], len: 0.45, h: 0.4, vib: [0.8, 12] }] },
  otto: { g: 0.6, layers: [{ w: 'sq', d: 0.25, n: n(72, 79, 76, 84, 79, 88, 84, 91), st: 0.05, len: 0.55, h: 0.5 }, { w: 'metal', f: 9000, len: 0.3, hp: 3500, v: 0.25 }] },
  cassa: { g: 0.65, layers: [{ w: 'sq', d: 0.5, f: [240, 120], len: 0.09 }, { w: 'metal', f: 3200, len: 0.12, v: 0.4 }, { w: 'sq', d: 0.25, n: n(91, 86, 91, 86), st: 0.06, t: 0.1, len: 0.28, h: 0.7, v: 0.7 }] },
  ticchettio: { g: 0.55, gap: 0.05, layers: [{ w: 'sq', d: 0.12, n: n(93), len: 0.05, h: 0.6 }, { w: 'metal', f: 5200, len: 0.05, v: 0.5 }, { w: 'sq', d: 0.12, n: n(88), t: 0.12, len: 0.05, h: 0.6 }] },
  scrollata: { g: 0.45, gap: 0.04, layers: [{ w: 'noise', f: [5200, 2400], len: 0.08, lp: 3600 }, { w: 'tri', f: [520, 780], len: 0.09, v: 0.8 }] },
  liberato: { g: 0.6, layers: [{ w: 'noise', f: [6500, 1400], len: 0.22, lp: 4200, v: 0.7 }, { w: 'sq', d: 0.25, n: n(76, 81, 88, 93), st: 0.045, t: 0.05, len: 0.3, h: 0.4 }] },
  bolla: { g: 0.55, layers: [{ w: 'sin', f: [260, 980, 760], len: 0.42, a: 0.02, h: 0.3, vib: [0.8, 9] }, { w: 'tri', n: n(84, 91), st: 0.12, t: 0.12, len: 0.3, h: 0.3, v: 0.35 }] },
  bollascoppia: { g: 0.7, layers: [{ w: 'noise', f: 15000, len: 0.05, hp: 1200 }, { w: 'sin', f: [1500, 420], len: 0.12 }, { w: 'sin', f: [900, 1700], t: 0.07, len: 0.09, v: 0.5 }, { w: 'sin', f: [1100, 2100], t: 0.14, len: 0.08, v: 0.35 }] },
  bollafine: { g: 0.35, layers: [{ w: 'sin', f: [760, 300], len: 0.22, h: 0.2 }] },
  velo: { g: 0.55, layers: [{ w: 'noise', f: [1200, 9000], len: 0.5, a: 0.18, h: 0.1, bp: 1 }, { w: 'sin', f: [980, 640, 300, 150], len: 0.6, a: 0.02, h: 0.3, vib: [0.5, 11] }, { w: 'tri', n: n(96, 91, 88, 84), st: 0.09, t: 0.04, len: 0.3, h: 0.2, v: 0.3 }] },
  velofine: { g: 0.5, layers: [{ w: 'sin', f: [240, 420, 900], len: 0.3, a: 0.03, h: 0.3 }, { w: 'tri', n: n(84, 91, 96), st: 0.05, t: 0.12, len: 0.22, h: 0.2, v: 0.4 }] },
  nuvola: { g: 0.6, layers: [{ w: 'metal', f: [9000, 5200], len: 0.16, hp: 2600, v: 0.5 }, { w: 'noise', f: [3000, 900], t: 0.05, len: 0.45, lp: [2200, 500], a: 0.03 }, { w: 'tri', f: [420, 150, 210, 110], t: 0.06, len: 0.5, vib: [1, 6], v: 0.6 }] },

  // --- battaglia ---
  palloncino: { g: 0.7, layers: [{ w: 'noise', f: 14000, len: 0.07, hp: 500 }, { w: 'sq', d: 0.5, f: [700, 160], len: 0.12, v: 0.6 }] },
  rubato: { g: 0.55, layers: [{ w: 'sq', d: 0.25, n: n(79, 82, 86, 91), st: 0.05, len: 0.32, h: 0.4 }] },
  eliminato: { g: 0.7, layers: [{ w: 'sq', d: 0.5, n: n(67, 63, 58, 51), st: 0.12, len: 0.7, h: 0.6 }, { w: 'tri', n: n(55, 51, 46, 39), st: 0.12, len: 0.7, h: 0.6 }] },

  // --- avvisi ---
  preavviso: { g: 0.62, gap: 1, layers: [{ w: 'sq', d: 0.25, n: n(76, 71, 76, 71, 76, 71), st: 0.15, len: 1.1, h: 0.85 }, { w: 'tri', n: n(52, 47, 52, 47, 52, 47), st: 0.15, len: 1.1, h: 0.85 }, { w: 'noise', f: [500, 1400], len: 1.1, lp: 900, a: 0.2, h: 0.5, v: 0.5 }] },
  cambio: { g: 0.85, gap: 1, layers: [{ w: 'noise', f: [900, 3800, 600], len: 1.1, lp: [2600, 500], a: 0.03, h: 0.2 }, { w: 'sin', f: [95, 38], len: 0.8 }, { w: 'sq', d: 0.25, n: n(67, 72, 79, 84), st: 0.08, t: 0.18, len: 0.6, h: 0.5, v: 0.45 }] },
  // Il portale: l'anello sale di una nota per volta mentre si carica, poi il risucchio porta via.
  anello: { g: 0.42, gap: 0.05, layers: [{ w: 'tri', n: n(72, 79), st: 0.06, len: 0.3, h: 0.25 }, { w: 'sin', n: n(84), t: 0.05, len: 0.28, h: 0.1, v: 0.6 }] },
  risucchio: { g: 0.75, gap: 0.4, layers: [{ w: 'noise', f: [700, 5200, 12000], a: 0.12, len: 0.72, h: 0.5, lp: [500, 5200] }, { w: 'sin', f: [150, 330, 1250], len: 0.68, a: 0.05, h: 0.6, vib: [0.8, 13] }, { w: 'tri', n: n(84, 88, 91, 96), st: 0.05, t: 0.56, len: 0.4, h: 0.3, v: 0.7 }] },
  pericolo: { g: 0.38, gap: 0.1, layers: [{ w: 'sq', d: 0.5, n: n(88, 82), st: 0.05, len: 0.11, h: 0.7 }] },
  pericoloblu: { g: 0.6, gap: 0.12, layers: [{ w: 'saw', f: [1500, 700, 1500], len: 0.22, h: 0.7, lp: 4500 }] },
};

/** Nomi alternativi, per chi chiama da fuori: il nome dell'evento o il suo equivalente inglese. */
export const SFX_ALIAS = {
  menuMove: 'muovi', menuOk: 'ok', menuBack: 'indietro', menuError: 'errore', move: 'muovi', cursor: 'muovi', hover: 'muovi', select: 'muovi', confirm: 'ok', conferma: 'ok', start: 'ok', click: 'ok',
  back: 'indietro', cancel: 'indietro', annulla: 'indietro', error: 'errore', denied: 'errore', pause: 'pausa', notify: 'avviso',
  join: 'avviso', message: 'avviso', countdown: 'conto', go: 'via', lap: 'giro', coin: 'moneta', boxHit: 'scatola', itemGot: 'oggetto',
  itemUse: 'lancio', explosion: 'esplosione', lightning: 'fulmine', horn: 'megafono', boost: 'freccia', respawn: 'ritorno', finish: 'arrivo',
  wrongWay: 'contromano', bump: 'urto', wall: 'muro', hop: 'salto', land: 'atterra', trick: 'acrobazia', roulette: 'rotella', star: 'stellainizio',
};

/** Il suono del clacson `horn` di chi guida `char`; '' = di serie. */
export const hornSound = (horn, char) => (horn === 'verso' ? `verso_${char}` : horn ? `clacson_${horn}` : 'clacson');
