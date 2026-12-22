// Batteria: descrizioni per dsp.js, con le lettere usate in beats.js.
export const DRUMS = {
  k: { peak: 1, layers: [{ w: 'sin', f: [170, 62, 44], len: 0.2, p: 1.6, v: 1 }, { w: 'noise', f: 5000, len: 0.012, v: 0.35 }] },
  s: { peak: 0.75, layers: [{ w: 'noise', f: 11000, len: 0.16, p: 2.2, hp: 900, v: 0.8 }, { w: 'tri', f: [260, 170], len: 0.09, v: 0.7 }] },
  h: { peak: 0.24, layers: [{ w: 'noise', f: 22000, len: 0.035, p: 1.8, hp: 6500, v: 1 }] },
  o: { peak: 0.26, layers: [{ w: 'noise', f: 22000, len: 0.17, p: 1.6, hp: 6000, v: 1 }] },
  c: { peak: 0.4, layers: [{ w: 'noise', f: 18000, len: 0.95, p: 2.4, hp: 3200, v: 1 }, { w: 'metal', f: 9000, len: 0.4, p: 2.5, hp: 4000, v: 0.25 }] },
  t: { peak: 0.75, layers: [{ w: 'tri', f: [150, 78], len: 0.2, p: 1.3 }, { w: 'noise', f: 3000, len: 0.03, v: 0.3 }] },
  T: { peak: 0.7, layers: [{ w: 'tri', f: [240, 130], len: 0.17, p: 1.3 }, { w: 'noise', f: 4000, len: 0.03, v: 0.3 }] },
  r: { peak: 0.4, layers: [{ w: 'sq', f: [1750, 1500], len: 0.025, hp: 700 }, { w: 'noise', f: 9000, len: 0.018, v: 0.6 }] },
  b: { peak: 0.26, layers: [{ w: 'sq', f: 800, len: 0.09, p: 1.8, v: 0.6 }, { w: 'sq', f: 540, len: 0.09, p: 1.8, v: 0.6 }] },
  p: { peak: 0.5, layers: [0, 0.011, 0.023].map((t) => ({ w: 'noise', f: 9000, t, len: t > 0.02 ? 0.13 : 0.012, p: 2, hp: 1000, lp: 5200 })) },
  m: { peak: 0.13, layers: [{ w: 'noise', f: 20000, a: 0.012, len: 0.05, p: 1.4, hp: 5000 }] },
};
