// Grafica finta per provare il HUD da solo: stesse firme di client/art, disegni minimi.
import { CHARACTERS } from '/shared/constants.js';
const make = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); return c; };
const cache = new Map();
const memo = (k, fn) => { if (!cache.has(k)) cache.set(k, fn()); return cache.get(k); };
const px = (o) => (o.font === 'big' ? 12 : 8) * (o.scale || 1);
const m = make(1, 1, () => {}).getContext('2d');
export const createFakeArt = () => ({
  text(ctx, s, x, y, o = {}) {
    ctx.font = `bold ${px(o)}px monospace`; ctx.textBaseline = 'top'; ctx.textAlign = o.align || 'left';
    if (o.shadow !== null) { ctx.fillStyle = o.shadow || '#000'; ctx.fillText(s, x + 1, y + 1); }
    ctx.fillStyle = o.color || '#fff'; ctx.fillText(s, x, y);
    return this.measure(s, o);
  },
  measure(s, o = {}) { m.font = `bold ${px(o)}px monospace`; return m.measureText(s).width; },
  icon: (id, size = 24) => memo(id + size, () => make(size, size, (g) => { g.fillStyle = `hsl(${(id.length * 47 + id.charCodeAt(0) * 13) % 360} 80% 55%)`; g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 1, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `${size / 2}px monospace`; g.fillText(id.slice(0, 2), size / 5, size * 0.65); })),
  portrait: (id, size = 32) => memo('p' + id + size, () => make(size, size, (g) => { const c = CHARACTERS.find((k) => k.id === id).colors; g.fillStyle = c[0]; g.fillRect(1, 1, size - 2, size - 2); g.fillStyle = c[1]; g.fillRect(size * 0.25, size * 0.3, size / 5, size / 4); g.fillRect(size * 0.6, size * 0.3, size / 5, size / 4); })),
});
