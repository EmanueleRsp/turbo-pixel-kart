// Razzo pilota a 24 angoli: solido di rotazione risolto per pixel, con luce a gradini e contorno.
// Si usa quando la grafica non fornisce `art.rocket`.
import { pack } from './color.js';

const RED = [pack(120, 22, 40), pack(186, 36, 48), pack(228, 66, 56), pack(255, 128, 92)];
const WHITE = [pack(116, 124, 156), pack(176, 186, 208), pack(226, 232, 240), pack(255, 255, 255)];
const DARK = [pack(28, 28, 44), pack(48, 50, 72), pack(78, 82, 108), pack(118, 124, 150)];
const GLASS = [pack(20, 60, 110), pack(40, 116, 184), pack(94, 196, 236), pack(214, 248, 255)];
const LINE = pack(26, 18, 34);

/** Raggio del corpo lungo l'asse (t da -1 coda a 1 punta). */
const profile = (t) => (t > 0.25 ? Math.sqrt(Math.max(0, 1 - ((t - 0.25) / 0.75) ** 2)) : t < -0.78 ? 0.8 : 1);

export function buildRocket(n = 24, ppu = 2.4) {
  const W = 96, H = 72, LEN = 19, R = 10.5, ZC = 15, pitch = 0.36, cp = Math.cos(pitch), sp = Math.sin(pitch), frames = [];
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n, px = new Uint32Array(W * H), zb = new Float32Array(W * H).fill(-1e9);
    // asse del razzo nello spazio telecamera: destra, avanti, su
    const ax = Math.sin(a), ay = Math.cos(a);
    const plot = (x, y, z, nx, ny, nz, ramp) => {
      const sx = Math.round(W / 2 + x * ppu), sy = Math.round(H - 10 - (z * cp + y * sp) * ppu), d = -(y * cp - z * sp);
      if (sx < 1 || sy < 1 || sx >= W - 1 || sy >= H - 1) return;
      const o = sy * W + sx;
      if (d <= zb[o]) return;
      zb[o] = d;
      const l = nx * -0.45 + ny * -0.35 + nz * 0.82;
      px[o] = ramp[l > 0.72 ? 3 : l > 0.25 ? 2 : l > -0.25 ? 1 : 0];
    };
    for (let t = -1; t <= 1; t += 0.018) {
      const r = profile(t) * R;
      for (let q = 0; q < 6.283; q += 0.036) {
        const u = Math.cos(q), v = Math.sin(q), nose = t > 0.25 ? (t - 0.25) * 0.9 : 0;
        const x = ax * t * LEN + ay * u * r, y = ay * t * LEN - ax * u * r, z = ZC + v * r;
        const eye = Math.abs(t - 0.42) < 0.13 && Math.abs(Math.abs(u) - 0.86) < 0.2 && v > 0.1 && v < 0.72;
        const ramp = eye ? DARK : t < -0.78 ? DARK : t > 0.58 ? WHITE : Math.abs(t + 0.3) < 0.09 ? WHITE : RED;
        plot(x, y, z, (ay * u + ax * nose), (-ax * u + ay * nose), v, ramp);
      }
      if (t < -0.95) for (let rr = 0; rr < r; rr += 0.3) for (let q = 0; q < 6.283; q += 0.08) plot(ax * t * LEN + ay * Math.cos(q) * rr, ay * t * LEN - ax * Math.cos(q) * rr, ZC + Math.sin(q) * rr, -ax, -ay, 0, rr > r * 0.6 ? DARK : GLASS);
    }
    // quattro alette
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let t = -1.1; t < -0.45; t += 0.015) {
        for (let r = R * 0.8; r < R * (1.75 - (t + 1.1) * 1.05); r += 0.25) plot(ax * t * LEN + ay * u * r, ay * t * LEN - ax * u * r, Math.max(1, ZC + v * r), v * ay * 0.5, -v * ax * 0.5, 0.4 + Math.abs(u) * 0.5, WHITE);
      }
    }
    const out = px.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (!px[o] && (px[o - 1] || px[o + 1] || px[o - W] || px[o + W])) out[o] = LINE; }
    frames.push({ w: W, h: H, px: out, ax: W / 2, ay: H - 10, ppu });
  }
  return frames;
}
