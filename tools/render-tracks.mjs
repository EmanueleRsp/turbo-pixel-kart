// Disegna dall'alto ogni pista in un PNG, per controllarla a occhio.
// uso: node tools/render-tracks.mjs [id ...] [--out=cartella] [--mirror] [--stato=1|2|3] [--crop=x,y,lato] [--clean] [--u] [--prove [--numeri]]
// --stato sceglie il giro: i cerchi gialli sono i segni di ciò che cambierà passando al prossimo.
// --crop ingrandisce un riquadro del mondo; --clean toglie traiettoria e segni; --u numera i punti di controllo; --prove mostra lettere, casse e cristalli;
// nelle arene i cristalli in aria hanno un anello e la linea dalla rampa, le TNT sono quadrati verdi, le instabili stelle rosse, le scatole tonde arancio (turbo) o scure (bomba).
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ARENAS, CELL, GRID, SURF, TRACKS, WORLD } from '../shared/constants.js';
import { getTrack, hazardState } from '../shared/track/index.js';
import { rampTo } from '../shared/track/arena.js';
import { TRACK_DEFS } from '../shared/track/defs/index.js';
import { LAND_DEFS } from '../shared/track/defs/lands.js';

const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const ids = args.filter((a) => !a.startsWith('--')), outDir = opt.out || new URL('../.shots/track/', import.meta.url).pathname;
const OUT = 1024;

const CRC = Int32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (b) => { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const b = Buffer.alloc(12 + data.length);
  b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length);
  return b;
}
export function encodePng(w, h, rgb) {
  const head = Buffer.alloc(13), raw = Buffer.alloc((w * 3 + 1) * h);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const THEME = {
  prato: { off: '#5fae3f', road: '#a89878', water: '#3f86d8', wall: '#f2f2f2' }, spiaggia: { off: '#ecd59a', road: '#c79a62', water: '#1f6fc4', wall: '#8a5a34' },
  fabbrica: { off: '#5a5550', road: '#8b8f96', water: '#3c3', wall: '#e0b030' }, bosco: { off: '#33472f', road: '#7d6242', water: '#254a66', wall: '#1c140e' },
  ghiaccio: { off: '#dfeaf4', road: '#a9b9cb', water: '#2f7fb8', wall: '#6fb4e8' }, vulcano: { off: '#4d3a36', road: '#8a7268', water: '#ff6a1a', wall: '#20140f' },
  neon: { off: '#2c2f4a', road: '#565b7a', water: '#0af', wall: '#ff3fb4' }, stelle: { off: '#3b2f6b', road: '#7f6fd8', water: '#0af', wall: '#4df0ff' },
  rovine: { off: '#8a7a4a', road: '#d8bc8c', water: '#0af', wall: '#7a5a3a' }, laguna: { off: '#d8c48c', road: '#a8a09c', water: '#1f7f9c', wall: '#7a4a2a' },
  scalo: { off: '#5a6266', road: '#8f8a86', water: '#0af', wall: '#ff8a2a' }, crinale: { off: '#7f9a5a', road: '#c8bca8', water: '#2f7fb8', wall: '#6a4a34' },
};
const FIX = { [SURF.VOID]: '#0a0a12', [SURF.BOOST]: '#ff9d00', [SURF.RAMP]: '#ff4fd8', [SURF.GLIDE]: '#30e8ff', [SURF.ICE]: '#a4e4ff', [SURF.ANTIGRAV]: '#7a4dff', [SURF.MUD]: '#8c6a4a', [SURF.SHALLOW]: '#66c6d8' };

function render(id) {
  const t = getTrack(id, { mirror: !!opt.mirror, state: Number(opt.stato) || 1 }), pal = THEME[t.theme], rgb = new Uint8Array(OUT * OUT * 3);
  const [cx, cy, side] = opt.crop ? opt.crop.split(',').map(Number) : [0, 0, WORLD], k = OUT / side;
  const col = {};
  for (const [s, c] of Object.entries({ ...FIX, [SURF.OFFROAD]: pal.off, [SURF.ROAD]: pal.road, [SURF.WATER]: pal.water, [SURF.WALL]: pal.wall })) col[s] = hex(c);
  if (t.theme === 'ghiaccio') col[SURF.MUD] = hex('#ffffff');
  const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < OUT && y < OUT) { const i = (y * OUT + x) * 3; rgb[i] = c[0]; rgb[i + 1] = c[1]; rgb[i + 2] = c[2]; } };
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    const gx = Math.floor((cx + (x + 0.5) / k) / CELL), gy = Math.floor((cy + (y + 0.5) / k) / CELL), g = gy * GRID + gx;
    if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) continue;
    let c = col[t.surf[g]];
    const zone = t.land && t.region[g] && THEME[t.regions[t.region[g] - 1].theme];
    if (zone && (t.surf[g] === SURF.OFFROAD || t.surf[g] === SURF.ROAD)) c = hex(t.surf[g] === SURF.ROAD ? zone.road : zone.off);
    if (!t.arena && t.edge[g] && t.edge[g] < 8 && t.surf[g] !== SURF.WALL) c = c.map((v) => Math.min(255, v + 46));
    px(x, y, c);
  }
  const S = (x, y) => [(x - cx) * k, (y - cy) * k];
  const disc = (x, y, r, c, ring) => { const [a, b] = S(x, y), R = Math.max(1.5, r * k); for (let j = -Math.ceil(R); j <= R; j++) for (let i = -Math.ceil(R); i <= R; i++) { const d = Math.hypot(i, j); if (d <= R && (!ring || d > R - 1.4)) px(a + i, b + j, c); } };
  const seg = (a, b, c) => { const [x0, y0] = S(...a), [x1, y1] = S(...b), n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) || 1; for (let i = 0; i <= n; i++) px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c); };
  for (const o of t.scenery) disc(o.x, o.y, o.solid ? o.r : 9 * o.scale, o.kind === 'gomme' ? [30, 30, 30] : o.kind === 'freccia' ? [255, 240, 60] : o.solid ? hex('#1f5e2a') : hex('#86c07a'), !o.solid);
  if (!opt.clean) {
    t.line.forEach((p, i) => { const q = t.line[(i + 1) % t.line.length], s = (p.speed - 0.5) * 2; seg([p.x, p.y], [q.x, q.y], t.arena ? [70, 70, 90] : [Math.round(255 * (1 - s)), Math.round(255 * s), 40]); });
    for (const c of t.shortcuts) c.pts.forEach((p, i) => i && seg(c.pts[i - 1], p, [255, 0, 255]));
    t.nodes.forEach((n) => n.links.forEach((l) => seg([n.x, n.y], [t.nodes[l].x, t.nodes[l].y], [90, 160, 90])));
  }
  for (const { ang, dir, panels } of t.detour?.arrows ?? []) {   // cartelli col verso in cui mandano
    for (const [x, y] of panels) { const a = ang + (dir * Math.PI) / 2; disc(x, y, 14, [0, 60, 20]); disc(x, y, 14, [40, 255, 90], true); seg([x, y], [x + Math.cos(a) * 60, y + Math.sin(a) * 60], [40, 255, 90]); }
  }
  for (const h of t.detour?.holes ?? []) for (const e of h.edges) for (const [x, y] of e) disc(x, y, 6, [255, 40, 40]);
  for (const m of t.marks) disc(m.x, m.y, m.r, [255, 230, 40], true);
  for (const b of t.boxes) if (!b.off) disc(b.x, b.y, 14, [80, 220, 255]);
  for (const c of t.coins) if (!c.off) disc(c.x, c.y, 8, [255, 220, 0]);
  if (opt.prove) { // casse coi loro secondi, lettere del gettone (viola, numerate) e cristalli
    for (const c of t.crates) { disc(c.x, c.y, 20, [150, 80, 20]); digits(c.s, ...S(c.x - 12, c.y - 16), px); }
    t.letters.forEach((l, i) => { disc(l.x, l.y, 26, [190, 60, 255]); digits(i + 1, ...S(l.x - 12, l.y - 16), px); });
    if (t.arena) for (const b of t.boxes) disc(b.x, b.y, 14, col[SURF.ROAD]);   // in questa prova le scatole della battaglia non ci sono
    t.crystals.forEach((c, i) => {
      if (c.z) { const r = rampTo(t, c); disc(c.x, c.y, 29, [255, 255, 255], true); if (r) seg([r.x, r.y], [c.x, c.y], [255, 255, 255]); }
      disc(c.x, c.y, 16, [190, 60, 255]); if (opt.crop || opt.numeri) digits(i, ...S(c.x + 14, c.y - 18), px);
    });
    for (const c of t.tnt ?? []) { disc(c.x, c.y, 25, [20, 110, 100], true); for (let q = -11; q <= 11; q += 1 / k) seg([c.x - 11, c.y + q], [c.x + 11, c.y + q], [30, 200, 180]); }
    for (const c of t.unstable ?? []) { disc(c.x, c.y, 26, [160, 20, 40], true); for (let q = 0; q < 8; q++) seg([c.x, c.y], [c.x + Math.cos(q * Math.PI / 4) * 16, c.y + Math.sin(q * Math.PI / 4) * 16], [255, 40, 60]); disc(c.x, c.y, 9, [255, 40, 60]); }
    for (const g of t.gifts ?? []) { disc(g.x, g.y, 18, [255, 255, 255]); disc(g.x, g.y, 14, g.item === 'bomba' ? [40, 40, 60] : [255, 120, 20]); }
  }
  for (const p of [...t.pads, ...t.ramps]) seg([p.x - Math.cos(p.ang) * p.l / 2, p.y - Math.sin(p.ang) * p.l / 2], [p.x + Math.cos(p.ang) * p.l, p.y + Math.sin(p.ang) * p.l], [255, 255, 255]);
  for (const s of t.starts) { disc(s.x, s.y, 14, [255, 255, 255], true); seg([s.x, s.y], [s.x + Math.cos(s.ang) * 24, s.y + Math.sin(s.ang) * 24], [255, 255, 255]); }
  for (const h of t.hazards) for (let i = 0; i < 24; i++) { const st = hazardState(h, (h.period * i) / 24); if (st.active) disc(st.x, st.y, i ? 4 : h.r, [255, 40, 40], !i); }
  if (!t.arena) { const f = t.finish; seg([f.x - Math.sin(f.ang) * f.hw, f.y + Math.cos(f.ang) * f.hw], [f.x + Math.sin(f.ang) * f.hw, f.y - Math.cos(f.ang) * f.hw], [255, 255, 255]); }
  if (opt.u && TRACK_DEFS[id]) TRACK_DEFS[id].points.forEach(([x, y], i) => { disc(x, y, 10, [255, 255, 255]); digits(i, ...S(x + 16, y - 10), px); });
  for (const g of t.gates ?? []) { disc(g.x, g.y, g.r, [255, 255, 255], true); disc(g.x, g.y, 14, g.to ? [80, 160, 255] : [255, 60, 200]); seg([g.x, g.y], [g.x + Math.cos(g.ang) * g.r, g.y + Math.sin(g.ang) * g.r], [255, 255, 255]); }
  for (const o of t.toys ?? []) disc(o.x, o.y, o.r, [255, 255, 255]);
  mkdirSync(outDir, { recursive: true });
  const file = `${outDir}/${id}${opt.mirror ? '-specchio' : ''}${opt.stato ? `-${opt.stato}` : ''}${opt.crop ? '-zoom' : ''}.png`;
  writeFileSync(file, encodePng(OUT, OUT, rgb));
  console.log(`${file}  lunghezza ${Math.round(t.length)}  scatole ${t.boxes.length}  monete ${t.coins.length}  pareti ${t.walls.length}  scenario ${t.scenery.length}  ostacoli ${t.hazards.length}  nodi ${t.nodes.length}`);
}

const GLYPH = { 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 1, 1], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7] };
function digits(n, x, y, px) {
  [...String(n)].forEach((ch, i) => GLYPH[ch].forEach((row, r) => { for (let b = 0; b < 3; b++) if (row & (4 >> b)) for (let a = 0; a < 4; a++) px(x + i * 8 + b * 2 + (a & 1), y + r * 2 + (a >> 1), [255, 255, 255]); }));
}

if (process.argv[1]?.endsWith("render-tracks.mjs")) for (const id of ids.length ? ids : [...[...TRACKS, ...ARENAS].map((t) => t.id), ...Object.keys(LAND_DEFS)]) render(id);
