// Luce del giro: tramonto e notte si ottengono tingendo i pixel finiti, con una tabella per canale. I colori accesi restano accesi.
// mul, add: moltiplicatore e aggiunta per rosso, verde e blu; keep: quanto restano accese le luci; top, topKeep: gli stessi in alto,
// dove c'è il cielo (nuvole e montagne non sono luci). Tra il basso e l'alto si sfuma a fasce.
const MOODS = {
  giorno: null,
  tramonto: { mul: [1.05, 0.83, 0.68], add: [14, 2, 6], keep: 0.35, top: [0.86, 0.72, 0.84], topKeep: 0.1 },
  brace: { mul: [0.76, 0.6, 0.62], add: [16, 0, 4], keep: 1, top: [0.62, 0.36, 0.42], topKeep: 0.6 },   // buio rossastro: la lava fa luce
  notte: { mul: [0.46, 0.54, 0.76], add: [0, 4, 16], keep: 0.85, top: [0.3, 0.32, 0.44], topKeep: 0.12 },
};
export const MOOD_NAMES = Object.keys(MOODS);
const FADE_S = 2, BANDS = 12;
const SKY_TO = 0.42, SKY_FROM = 0.2;   // parti d'altezza dello schermo tra cui la tinta passa da cielo a terra

const mix = (a, b, t) => a + (b - a) * t;
/** Tabella 0..255 → 0..255 di un canale; `t` è quanto la tinta è entrata, `up` quanto si è in cielo. */
function curve(m, ch, t, up) {
  const lut = new Uint8Array(256), mul = mix(m.mul[ch], m.top[ch], up), keep = mix(m.keep, m.topKeep, up);
  for (let v = 0; v < 256; v++) {
    const lit = Math.max(0, (v - 176) / 79), k = mul + (Math.max(1, mul) - mul) * lit * keep;
    lut[v] = Math.max(0, Math.min(255, Math.round(v + (v * k + m.add[ch] - v) * t)));
  }
  return lut;
}

const lits = new Map();
/** Il colore che, tinto dalla luce `name`, torna il più possibile quello dato: serve a ciò che fa luce da sé e di notte non deve spegnersi. */
export function underLight(name, color) {
  const m = MOODS[name], key = `${name}|${color}`;
  if (!m) return color;
  let out = lits.get(key);
  if (out !== undefined) return out;
  out = 0xff000000;
  for (const [ch, shift] of [[0, 0], [1, 8], [2, 16]]) {
    const lut = curve(m, ch, 1, 0), want = (color >>> shift) & 255;
    let best = 0;
    for (let v = 1; v < 256; v++) if (Math.abs(lut[v] - want) < Math.abs(lut[best] - want)) best = v;
    out |= best << shift;
  }
  out >>>= 0;
  lits.set(key, out);
  return out;
}

export function createMood() {
  let from = null, to = null, t = 1, bands = null, name = '', old = '';
  const build = () => {
    // Le due tinte si passano il testimone: una esce mentre l'altra entra.
    bands = !from && !to ? null : Array.from({ length: BANDS + 1 }, (_, i) => [0, 1, 2].map((c) => {
      const a = from && curve(from, c, 1 - t, i / BANDS), b = to && curve(to, c, t, i / BANDS);
      return a && b ? b.map((_, v) => b[a[v]]) : b || a;
    }));
  };
  return {
    get active() { return bands !== null; },
    /** Nome della luce che prevale in questo momento, '' di giorno. */
    get light() { return t < 0.5 ? old : name; },
    /** Luce nuova; `now`: subito, senza passaggio. */
    set(want, now = false) {
      const next = MOODS[want] ?? null;
      if (next === to && !now) return;
      old = name; name = next ? want : '';
      from = now ? null : to; to = next; t = now ? 1 : 0;
      build();
    },
    update(dt) {
      if (t >= 1) return;
      t = Math.min(1, t + dt / FADE_S);
      if (t >= 1) from = null;
      build();
    },
    apply({ px, stride }, view) {
      if (!bands) return;
      for (let j = 0; j < view.h; j++) {
        const up = Math.max(0, Math.min(1, (SKY_TO - (j + 1) / view.h) / (SKY_TO - SKY_FROM))), [R, G, B] = bands[Math.round(up * BANDS)];
        for (let o = (view.y + j) * stride + view.x, e = o + view.w; o < e; o++) {
          const c = px[o];
          px[o] = (0xff000000 | (B[(c >> 16) & 255] << 16) | (G[(c >> 8) & 255] << 8) | R[c & 255]) >>> 0;
        }
      }
    },
  };
}
