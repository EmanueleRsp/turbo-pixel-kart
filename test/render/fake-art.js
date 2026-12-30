// Grafica finta ma completa secondo il contratto §5: serve a provare il renderer senza client/art.
import { SURF, KART_ANGLES, CHARACTERS } from '/shared/constants.js';
import { pack, parseColor, shade, RAINBOW } from '/render/color.js';
import { buildDetour, boardOf } from '/art/detour.js';

const sprite = (w, h, fn, ppu = 2.4, ax = w / 2, ay = h) => {
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = fn(x, y) || 0;
  return { w, h, px, ax, ay, ppu };
};
const ball = (r, c) => sprite(r * 2, r * 2, (x, y) => { const d = Math.hypot(x - r + 0.5, y - r + 0.5) / r; return d > 1 ? 0 : d > 0.86 ? pack(20, 18, 30) : shade(c, x + y < r * 1.6 ? 1.2 : 0.8); });
const noise = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };
const tile = (a, b, c, k = 0.8) => { const p = [a, b, c].map((s) => parseColor(s)), px = new Uint32Array(4096); for (let i = 0; i < 4096; i++) { const n = noise(i & 63, i >> 6); px[i] = n > 0.95 ? p[2] : n > k ? p[1] : p[0]; } return px; };
const THEME = {
  prato: ['#4aa83c', '#58b848', '#3a9034', '#a8d8f0'], spiaggia: ['#ecd08a', '#f4dca0', '#d8b870', '#b8e8f4'], fabbrica: ['#6a5a50', '#786858', '#584840', '#c89868'], bosco: ['#2e4a3a', '#385644', '#243c30', '#30284a'],
  ghiaccio: ['#e4f0fa', '#f4faff', '#c8dcf0', '#c0dcf4'], vulcano: ['#5a3a34', '#6a4840', '#482c2a', '#803028'], neon: ['#262a48', '#2e3254', '#1e2240', '#281c50'], stelle: ['#3a3470', '#463e80', '#2e2a5c', '#1c1844'],
  rovine: ['#829e54', '#90ab5e', '#74924c', '#f4cfa0'], laguna: ['#d0bc84', '#dcca94', '#c4b078', '#c4e4dc'], scalo: ['#8c8078', '#9c9088', '#7a6e68', '#a8b4c4'], crinale: ['#6aa05a', '#78ac66', '#5e9450', '#d4e6f4'],
};
export function createFakeArt() {
  const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
  const kart = (char) => once('k' + char, () => {
    const c = CHARACTERS.find((q) => q.id === char) || CHARACTERS[0], [a, b, d] = c.colors.map((q) => parseColor(q));
    const make = (lean) => Array.from({ length: KART_ANGLES }, (_, i) => {
      const t = (i / KART_ANGLES) * Math.PI * 2, wide = 24 + Math.abs(Math.sin(t)) * 10, dx = Math.sin(t) * 9;
      return sprite(84, 80, (x, y) => {
        const X = x - 42 - lean * (74 - y) * 0.12, Y = y;
        if (Math.hypot(X, Y - 26) < 13) return Math.hypot(X - dx, Y - 26) < 6 && Math.cos(t) < 0.3 ? b : a;
        if (Y > 38 && Y < 62 && Math.abs(X) < wide) return Y < 42 ? shade(d, 1.2) : d;
        if (Y >= 54 && Y < 74 && Math.abs(Math.abs(X) - wide + 5) < 7) return pack(34, 32, 40);
        return 0;
      }, 2.4, 42, 72);
    });
    return { angles: KART_ANGLES, frames: make(0), lean: { l: make(-1), r: make(1) } };
  });
  return {
    kart,
    entity: (type) => (type.startsWith('orbita_') ? once('e' + type, () => ball(10, pack(80, 200, 90))) : once('e' + type, () => (type === 'scatola' ? sprite(40, 40, (x, y) => (x < 2 || y < 2 || x > 37 || y > 37 ? pack(255, 255, 255) : RAINBOW[((x + y) >> 3) & 15])) : ball(type === 'esplosione' ? 40 : 11, type === 'monetapista' ? pack(255, 210, 60) : pack(220, 80, 60))))),
    scenery: (kind) => once('s' + kind, () => (kind === 'arco' ? sprite(480, 190, (x, y) => (y < 40 ? (((x >> 4) + (y >> 4)) & 1 ? pack(255, 255, 255) : pack(30, 30, 40)) : x < 24 || x > 455 ? pack(210, 60, 50) : 0)) : sprite(72, 110, (x, y) => (Math.hypot(x - 36, y - 38) < 34 ? shade(pack(60, 150, 70), x + y < 60 ? 1.2 : 0.8) : Math.abs(x - 36) < 6 && y > 60 ? pack(110, 74, 44) : 0), 1.6))),
    hazard: (kind) => once('h' + kind, () => ball(36, pack(230, 220, 210))),
    fx: (name) => once('f' + name, () => [8, 6, 4].map((r) => ball(r, { fiamma: pack(255, 160, 50), stella: pack(255, 230, 90), fumo: pack(170, 170, 180), polvere: pack(200, 180, 140) }[name] || pack(220, 240, 255)))),
    glider: () => once('g', () => Array.from({ length: KART_ANGLES }, () => sprite(130, 120, (x, y) => (y < 22 && y > Math.abs(x - 65) * 0.2 ? pack(240, 90, 80) : 0), 2.4, 65, 118))),
    balloon: (c) => once('b' + c, () => ball(11, parseColor(c))),
    ground: (theme) => once('t' + theme, () => {
      const T = THEME[theme], road = theme === 'stelle' || theme === 'neon' ? ['#4a4668', '#524e74', '#3e3a5a'] : ['#7c7a84', '#84828c', '#6e6c78'];
      return {
        mats: { [SURF.OFFROAD]: tile(T[0], T[1], T[2], 0.6), [SURF.ROAD]: tile(...road, 0.85), [SURF.ICE]: tile('#bfe4f4', '#d4f0fa', '#a4d0ea'), [SURF.ANTIGRAV]: tile('#3a3468', '#443c78', '#302a58'), [SURF.MUD]: tile('#8a6238', '#7a5630', '#6c4a28', 0.6), [SURF.SHALLOW]: tile('#6cd0dc', '#84dce4', '#5cc0d0', 0.6), [SURF.WALL]: tile('#6a6258', '#746c60', '#5c544c') },
        matsVoid: theme === 'vulcano' ? [tile('#e85a20', '#ffb030', '#b03018', 0.6)] : theme === 'stelle' ? [tile('#141030', '#1c1840', '#a0a0ff', 0.9)] : [tile('#2a8ac8', '#3a9cd8', '#8ad4f0', 0.7)],
        kerb: ['#e03838', '#f8f8f8'], line: '#f0e8c8', edgeLine: '#f4f4f4', fog: T[3],
      };
    }),
    wall: (tex) => once('w' + tex, () => ({ w: 64, h: 32, px: sprite(64, 32, (x, y) => (tex === 'fence' && (x & 7) > 1 && y % 12 > 3 ? 0 : y < 5 ? pack(240, 240, 240) : ((x >> 4) & 1 ? pack(220, 60, 60) : pack(236, 236, 236)))).px })),
    detour: (theme) => once('detour' + boardOf(theme), () => buildDetour(boardOf(theme))),
    backdrop: (theme) => once('d' + theme, () => {
      const f = parseColor(THEME[theme][3]);
      return { sky: { w: 480, h: 120, px: sprite(480, 120, (x, y) => shade(f, 0.7 + (y / 120) * 0.3)).px }, layers: [{ w: 960, h: 40, parallax: 1, y: -40, px: sprite(960, 40, (x, y) => (y > 20 + Math.sin((x / 960) * Math.PI * 12) * 14 ? shade(f, 0.8) : 0)).px }] };
    }),
    text(ctx, s, x, y, o = {}) { ctx.font = '8px monospace'; ctx.textAlign = o.align || 'left'; ctx.fillStyle = o.shadow || '#000'; ctx.fillText(s, x + 1, y + 9); ctx.fillStyle = o.color || '#fff'; ctx.fillText(s, x, y + 8); return s.length * 5; },
    measure: (s) => s.length * 5,
  };
}
