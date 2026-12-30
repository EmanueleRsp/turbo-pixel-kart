// Pista scuola: larga, tutta sul prato, un tratto per ogni lezione di «Impara a guidare» (shared/sim/school/lessons.js). Non sta in
// TRACKS: non si sceglie e non ha record. In senso di marcia: rettilineo in basso (partenza, monete), curva da scintille azzurre,
// rettilineo degli oggetti, tornante delle viola, ritorno, discesa con la rampa, angolo che si taglia sull'erba.
export default {
  name: 'Pista scuola', theme: 'prato', laps: 99,
  hw: 130,
  points: [[1300, 3560], [1900, 3560], [2500, 3560], [3060, 3550], [3400, 3420], [3520, 3080], [3520, 2500], [3520, 1900], [3520, 1300], [3500, 880, 145],
    [3190, 560, 150], [2880, 880, 145], [2880, 1300], [2860, 1720], [2570, 1980], [2280, 1720], [2260, 1200], [2220, 800], [1900, 580], [1400, 560], [900, 590],
    [600, 860], [560, 1300], [560, 1900], [560, 2500], [560, 3060], [620, 3410], [900, 3550]],
  fence: { tex: 'fence' },
  shortcuts: [{ id: 'prato', pts: [{ u: 24.75, d: -0.3 }, [760, 3180], [900, 3340], { u: 27.4, d: -0.3 }], hw: 62, needsBoost: true, surf: 0 }],
  ramps: [{ u: 22.6, w: 262, power: 185 }],
  boxes: [{ u: 5.35, n: 7, spread: 0.86 }, { u: 6.55, n: 7, spread: 0.86 }],
  coins: [
    { at: [[1700, 3545], [1860, 3510], [2020, 3490], [2180, 3510], [2340, 3560], [2500, 3610], [2660, 3630], [2820, 3605]] },
    { at: [[720, 3120], [780, 3205], [845, 3280], [915, 3355]] },
  ],
  decals: [{ kind: 'arrow', u: 1.6 }, { kind: 'arrow', u: 8.4 }, { kind: 'arrow', u: 12 }, { kind: 'arrow', u: 19 }, { kind: 'arrow', u: 21.7 }],
  scenery: [
    { kind: 'mulino', at: [3190, 1300], scale: 1.8, solid: true, r: 52 }, { kind: 'mulino', at: [1500, 1900], scale: 2.6, solid: true, r: 74 },
    { kind: 'mulino', at: [2900, 2900], scale: 1.9, solid: true, r: 54 }, { kind: 'mulino', at: [1300, 3000], scale: 1.8, solid: true, r: 52 },
  ],
  scatter: [
    { kinds: ['albero'], n: 70, min: 110, max: 900, solid: true, r: 15, scale: [1, 1.6], gap: 110 },
    { kinds: ['cespuglio'], n: 40, min: 60, max: 420, scale: [0.8, 1.2] },
    { kinds: ['fiore'], n: 90, min: 24, max: 340, scale: [0.7, 1.1], gap: 40 },
  ],
};
