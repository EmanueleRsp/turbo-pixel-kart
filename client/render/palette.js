// Tavolozza del suolo: 256 colori indicizzati e una mappa colori per ogni gradino di nebbia.
// Lo stesso trucco delle console a 16 bit: nebbia e animazioni costano una sola lettura per pixel.
import { pack, mix, shade } from './color.js';

export const FOG_LEVELS = 16;
export const IDX_VOID = 255;        // vuoto/acqua/lava: campionati al volo
export const CYCLE_BASE = 208;      // da qui in su i colori ruotano nel tempo
export const CYCLE = Object.freeze({ boost: 208, ramp: 216, glide: 224, antigrav: 232, conveyor: 240 });
export const CYCLE_END = 248;

const CYCLE_COLORS = {
  boost: [0xffeb7a, 0xffeb7a, 0xffc02e, 0xff8a1e, 0xe8481c, 0xb8261c, 0xb8261c, 0xff8a1e],
  ramp: [0xffffff, 0xdff2ff, 0x5cc4ff, 0x2f86e8, 0x2456b8, 0x2456b8, 0x2f86e8, 0x5cc4ff],
  glide: [0x8fd8ff, 0x5cc4ff, 0x3f9cf0, 0x2f86e8, 0x2456b8, 0x2456b8, 0x2f86e8, 0x3f9cf0], // blu come le altre rampe, senza bianco: di bianco ci sono le ali
  antigrav: [0xe8d8ff, 0xb48cff, 0x7a5cf0, 0x4a3cc0, 0x342c90, 0x2c2676, 0x342c90, 0x4a3cc0],
  conveyor: [0x6a6e78, 0x6a6e78, 0x5a5e68, 0x5a5e68, 0xd8b040, 0xd8b040, 0x3c4048, 0x3c4048],
};
const CYCLE_SPEED = { boost: 18, ramp: 12, glide: 12, antigrav: 9, conveyor: 10 };
const rgb = (n) => pack(n >> 16, (n >> 8) & 255, n & 255);

export class Palette {
  constructor() {
    this.colors = new Uint32Array(256).fill(0xff000000);
    this.n = 0;
    this.exact = new Map();
    this.near = new Int16Array(32768).fill(-1);
    this.dark = new Uint8Array(256);
    this.cycles = Object.entries(CYCLE).map(([k, base]) => ({ base, speed: CYCLE_SPEED[k], colors: CYCLE_COLORS[k].map(rgb) }));
    for (const c of this.cycles) c.colors.forEach((v, i) => { this.colors[c.base + i] = v; this.dark[c.base + i] = c.base + i; });
    this.dark[IDX_VOID] = IDX_VOID;
  }

  /** Aggiunge un colore; oltre `limit` ripiega sul più vicino già presente. */
  add(c, limit = CYCLE_BASE) {
    c = (c | 0xff000000) >>> 0;
    const had = this.exact.get(c);
    if (had !== undefined) return had;
    if (this.n >= limit) return this.nearest(c);
    const i = this.n++;
    this.colors[i] = c;
    this.exact.set(c, i);
    this.near.fill(-1);
    return i;
  }

  nearest(c) {
    const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    if (this.near[key] >= 0) return this.near[key];
    let best = 0, bd = Infinity;
    for (let i = 0; i < this.n; i++) {
      const k = this.colors[i], dr = (k & 255) - r, dg = ((k >> 8) & 255) - g, db = ((k >> 16) & 255) - b;
      const d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
      if (d < bd) { bd = d; best = i; }
    }
    return (this.near[key] = best);
  }

  /** Per ogni colore di base prepara la versione in ombra (`dark`), usata da ombre fisse e sgommate. */
  buildDark(m = 0.7, limit = CYCLE_BASE) {
    const n = this.n;
    for (let i = 0; i < n; i++) this.dark[i] = this.add(shade(this.colors[i], m), limit);
    for (let i = n; i < this.n; i++) this.dark[i] = i;
  }

  buildColormap(fogColor, maxFog = 256) {
    this.fog = fogColor;
    this.maxFog = maxFog;
    this.map = new Uint32Array(256 * FOG_LEVELS);
    for (let l = 0; l < FOG_LEVELS; l++) {
      const f = Math.round((l / (FOG_LEVELS - 1)) * maxFog);
      for (let i = 0; i < 256; i++) this.map[l * 256 + i] = mix(this.colors[i], fogColor, f);
    }
  }

  /** Fa scorrere i colori animati. */
  animate(time) {
    for (const c of this.cycles) {
      const off = Math.floor(time * c.speed);
      for (let i = 0; i < 8; i++) {
        const v = c.colors[(((i - off) % 8) + 8) % 8];
        for (let l = 0; l < FOG_LEVELS; l++) {
          this.map[l * 256 + c.base + i] = mix(v, this.fog, Math.round((l / (FOG_LEVELS - 1)) * this.maxFog));
        }
      }
    }
  }
}
