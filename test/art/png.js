// Scrive bitmap ABGR in PNG da Node: serve solo a guardare la grafica durante lo sviluppo e nei test.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8);
  b.writeUInt32BE(crc(b.subarray(4, data.length + 8)), data.length + 8); return b;
}
export function writePng(file, bmp, zoom = 1) {
  const w = bmp.w * zoom, h = bmp.h * zoom, raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.writeUInt32LE(bmp.px[Math.floor(y / zoom) * bmp.w + Math.floor(x / zoom)], y * (w * 4 + 1) + 1 + x * 4);
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 6;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
/** Affianca bitmap su un fondo a righe larghe al massimo maxW. */
export function sheet(list, maxW = 480, bg = 0xff705848, gap = 4) {
  let x = gap, y = gap, rh = 0, W = 0; const pos = [];
  for (const s of list) { if (x + s.w + gap > maxW && x > gap) { x = gap; y += rh + gap; rh = 0; } pos.push([x, y]); x += s.w + gap; rh = Math.max(rh, s.h); W = Math.max(W, x); }
  const out = { w: W, h: y + rh + gap, px: null }; out.px = new Uint32Array(out.w * out.h).fill(bg);
  list.forEach((s, i) => { for (let j = 0; j < s.h; j++) for (let k = 0; k < s.w; k++) { const c = s.px[j * s.w + k]; if (c) out.px[(pos[i][1] + j) * out.w + pos[i][0] + k] = c; } });
  return out;
}
