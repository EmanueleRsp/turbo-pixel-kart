// Pulviscolo d'atmosfera per tema: punti senza stato, avvolti in una scatola che segue la telecamera.
import { pack } from './color.js';
import { dot } from './blit.js';

const BOX = 420, TOP = 150;
const KINDS = {
  ghiaccio: { n: 120, colors: [pack(255, 255, 255), pack(214, 236, 250)], v: [16, 10, -44], size: 1.5, sway: 10 },
  vulcano: { n: 60, colors: [pack(255, 190, 70), pack(255, 110, 40), pack(200, 60, 40)], v: [10, -6, 32], size: 1.4, sway: 14 },
  bosco: { n: 34, colors: [pack(206, 255, 120), pack(150, 230, 90)], v: [4, 3, 4], size: 1.8, sway: 18, blink: true },
  prato: { n: 26, colors: [pack(255, 246, 214), pack(255, 214, 226)], v: [18, 8, -8], size: 1.4, sway: 14 },
  neon: { n: 40, colors: [pack(150, 190, 255), pack(255, 130, 220)], v: [3, 2, -90], size: 1.1, sway: 0 },
  stelle: { n: 44, colors: [pack(255, 255, 255), pack(170, 200, 255), pack(255, 220, 160)], v: [2, 4, 3], size: 1.3, sway: 6, blink: true },
  rovine: { n: 38, colors: [pack(255, 244, 206), pack(240, 206, 150)], v: [14, 6, -10], size: 1.4, sway: 16 },
  laguna: { n: 30, colors: [pack(255, 248, 190), pack(200, 255, 210)], v: [5, 4, 3], size: 1.6, sway: 18, blink: true },
  scalo: { n: 34, colors: [pack(230, 224, 214), pack(196, 200, 206)], v: [26, 10, -6], size: 1.2, sway: 8 },
  crinale: { n: 54, colors: [pack(255, 255, 255), pack(226, 240, 252)], v: [30, 12, -26], size: 1.3, sway: 12 },
};
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const wrap = (v, c, size) => c + ((((v - c) % size) + size * 1.5) % size) - size / 2;

export function drawAmbient(target, view, cam, theme, time) {
  const a = KINDS[theme];
  if (!a) return;
  const cs = Math.cos(cam.ang), sn = Math.sin(cam.ang), cx = cam.x + cs * 190, cy = cam.y + sn * 190;
  for (let i = 0; i < a.n; i++) {
    if (a.blink && Math.sin(time * 2.4 + i * 1.7) < -0.2) continue;
    const x = wrap(hash(i, 1) * BOX + a.v[0] * time + Math.sin(time * 0.9 + i) * a.sway, cx, BOX) - cam.x;
    const y = wrap(hash(i, 2) * BOX + a.v[1] * time + Math.cos(time * 0.7 + i * 2) * a.sway, cy, BOX) - cam.y;
    const z = (((hash(i, 3) * TOP + a.v[2] * time) % TOP) + TOP) % TOP;
    const f = x * cs + y * sn;
    if (f < 36) continue;
    const k = cam.focal / f;
    dot(target, view, view.x + view.w / 2 + (-x * sn + y * cs) * k, view.y + cam.hy + (cam.z - z) * k, Math.min(2.4, a.size * k * 0.7), 1 / f, a.colors[i % a.colors.length], false);
  }
}
