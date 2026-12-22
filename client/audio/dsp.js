// Sintetizzatore a strati in JavaScript puro: da una descrizione a un Float32Array. Rende effetti e batteria una volta
// sola in memoria; suonarli costa poi una sola sorgente. Deterministico e provabile in Node.
//
// Strato: { w: 'sq'|'saw'|'tri'|'sin'|'noise'|'metal', d: duty, t: inizio s, len: durata s, v: volume,
//   f: Hz | [Hz…] (curva esponenziale per punti equidistanti) | n: [midi…] note in sequenza ogni `st` s,
//   a: attacco s, h: frazione tenuta, p: esponente del decadimento, vib: [semitoni, Hz], trem: [quantità, Hz],
//   lp / hp: Hz o [da, a], q: bit di quantizzazione }
import { Rng } from '/shared/math.js';

const curve = (v, p) => {
  if (!Array.isArray(v)) return v;
  if (v.length === 1) return v[0];
  const x = Math.min(0.999999, Math.max(0, p)) * (v.length - 1), i = Math.floor(x);
  return v[i] * (v[i + 1] / v[i]) ** (x - i);
};
/** Correzione polyBLEP: toglie l'aliasing dai gradini. */
function blep(ph, dt) {
  if (ph < dt) { const x = ph / dt; return x + x - x * x - 1; }
  if (ph > 1 - dt) { const x = (ph - 1) / dt; return x * x + x + x + 1; }
  return 0;
}

function renderLayer(out, L, sr, rng) {
  const start = Math.round((L.t || 0) * sr), n = Math.round(L.len * sr), at = (L.a ?? 0.002) * sr, hold = L.h ?? 0, pow = L.p ?? 1.5;
  const duty = L.d ?? 0.5, step = L.st ?? 0.05, levels = L.q ? 2 ** L.q : 0;
  let ph = 0, noise = rng.next() * 2 - 1, lfsr = 0x4a35, low = 0, hpLow = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n, ts = i / sr;
    let f = L.n ? 440 * 2 ** ((L.n[Math.min(L.n.length - 1, Math.floor(ts / step))] - 69) / 12) : curve(L.f, p);
    if (L.vib) f *= 2 ** ((L.vib[0] * Math.sin(2 * Math.PI * L.vib[1] * ts)) / 12);
    const dt = Math.min(0.5, f / sr);
    let s;
    if (L.w === 'noise' || L.w === 'metal') {
      ph += Math.min(1, f / sr);
      while (ph >= 1) {
        ph -= 1;
        if (L.w === 'metal') { const b = (lfsr ^ (lfsr >> 6)) & 1; lfsr = (lfsr >> 1) | (b << 14); noise = lfsr & 1 ? 1 : -1; }
        else noise = rng.next() * 2 - 1;
      }
      s = noise;
    } else {
      ph += dt; if (ph >= 1) ph -= 1;
      if (L.w === 'sq') s = (ph < duty ? 1 : -1) + blep(ph, dt) - blep((ph + 1 - duty) % 1, dt) - (2 * duty - 1);
      else if (L.w === 'saw') s = 2 * ph - 1 - blep(ph, dt);
      else if (L.w === 'tri') s = 1 - 4 * Math.abs(ph - 0.5);
      else s = Math.sin(2 * Math.PI * ph);
    }
    if (levels) s = Math.round(s * levels) / levels;
    if (L.lp) { const k = 1 - Math.exp((-2 * Math.PI * curve(L.lp, p)) / sr); low += (s - low) * k; s = low; }
    if (L.hp) { const k = 1 - Math.exp((-2 * Math.PI * curve(L.hp, p)) / sr); hpLow += (s - hpLow) * k; s -= hpLow; }
    let e = i < at ? i / at : 1;
    if (p > hold) e *= (1 - (p - hold) / (1 - hold)) ** pow;
    if (L.trem) e *= 1 - L.trem[0] * (0.5 + 0.5 * Math.sin(2 * Math.PI * L.trem[1] * ts));
    if (n - i < 64) e *= (n - i) / 64;            // chiusura senza scatto
    out[start + i] += s * e * (L.v ?? 1);
  }
}

/** def = {layers, peak} → campioni normalizzati al picco richiesto. */
export function renderSound(def, sr) {
  const len = Math.max(...def.layers.map((l) => (l.t || 0) + l.len));
  const out = new Float32Array(Math.ceil(len * sr) + 2), rng = new Rng(def.seed ?? 7);
  for (const l of def.layers) renderLayer(out, l, sr, rng);
  let max = 0;
  for (const v of out) max = Math.max(max, Math.abs(v));
  const k = (def.peak ?? 0.8) / (max || 1);
  for (let i = 0; i < out.length; i++) out[i] *= k;
  return out;
}
