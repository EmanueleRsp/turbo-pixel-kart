// Codice QR per entrare dal telefono senza digitare l'indirizzo. Modalità byte, correzione L, versioni 1-5: bastano
// 106 caratteri e un solo blocco di correzione, che tiene il codice corto.
const DATA = [19, 34, 55, 80, 108], ECC = [7, 10, 15, 20, 26];
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x & 128 ? (x << 1) ^ 0x11d : x << 1; }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function reedSolomon(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array(gen.length + 1).fill(0);
    gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, EXP[i]); });
    gen = next;
  }
  const rem = [...data, ...new Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rem[i]; if (f) gen.forEach((g, j) => { rem[i + j] ^= mul(g, f); }); }
  return rem.slice(data.length);
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** Difetti da evitare secondo lo standard: righe lunghe, quadrati, finti mirini, squilibrio tra chiaro e scuro. */
function penalty(m) {
  const n = m.length;
  let p = 0, dark = 0;
  for (const flip of [false, true]) {
    for (let r = 0; r < n; r++) {
      let run = 0, last = -1, bits = '';
      for (let c = 0; c < n; c++) {
        const v = flip ? m[c][r] : m[r][c];
        bits += v;
        run = v === last ? run + 1 : 1; last = v;
        if (run === 5) p += 3; else if (run > 5) p++;
      }
      for (const pat of ['10111010000', '00001011101']) for (let i = bits.indexOf(pat); i >= 0; i = bits.indexOf(pat, i + 1)) p += 40;
    }
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    dark += m[r][c];
    if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3;
  }
  return p + Math.floor(Math.abs(dark / (n * n) - 0.5) * 20) * 10;
}

/** Testo → matrice quadrata di 0/1 (senza margine), o null se è troppo lungo. `room`: grande almeno come per un testo di tanti caratteri, se ci sta. */
export function qrMatrix(text, room = 0) {
  const bytes = new TextEncoder().encode(text), fit = (n) => DATA.findIndex((d) => n <= d - 2), v = Math.max(fit(bytes.length), fit(bytes.length) < 0 ? -1 : fit(room));
  if (v < 0) return null;
  const n = 21 + v * 4, bits = [];
  const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  put(4, 4); put(bytes.length, 8);
  for (const b of bytes) put(b, 8);
  for (let i = 0; i < 4 && bits.length < DATA[v] * 8; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; data.length < DATA[v]; i++) data.push(i % 2 ? 0x11 : 0xec);
  const stream = [...data, ...reedSolomon(data, ECC[v])].flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >> i) & 1));

  const m = Array.from({ length: n }, () => new Array(n).fill(0)), fixed = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (r, c, val) => { if (r >= 0 && c >= 0 && r < n && c < n) { m[r][c] = val ? 1 : 0; fixed[r][c] = true; } };
  for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) { const d = Math.max(Math.abs(r - 3), Math.abs(c - 3)); set(r0 + r, c0 + c, d !== 2 && d !== 4); }
  }
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  if (v > 0) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(n - 7 + r, n - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);

  const format = (target, mask) => {
    const d = (1 << 3) | mask; // 01 = correzione L
    let rem = d;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const f = ((d << 10) | rem) ^ 0x5412, bit = (i) => (f >> i) & 1;
    const w = (r, c, b) => { target[r][c] = b; fixed[r][c] = true; };
    for (let i = 0; i <= 5; i++) w(i, 8, bit(i));
    w(7, 8, bit(6)); w(8, 8, bit(7)); w(8, 7, bit(8));
    for (let i = 9; i < 15; i++) w(8, 14 - i, bit(i));
    for (let i = 0; i < 8; i++) w(8, n - 1 - i, bit(i));
    for (let i = 8; i < 15; i++) w(n - 15 + i, 8, bit(i));
    w(n - 8, 8, 1);
  };
  format(m, 0); // riserva le celle prima di stendere i dati
  let k = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) for (const c of [right, right - 1]) {
      const r = (right + 1) & 2 ? i : n - 1 - i; // le colonne si percorrono a serpentina
      if (!fixed[r][c]) m[r][c] = stream[k++] ?? 0;
    }
  }
  let best = null, score = Infinity;
  MASKS.forEach((fn, id) => {
    const t = m.map((row, r) => row.map((x, c) => (fixed[r][c] ? x : x ^ (fn(r, c) ? 1 : 0))));
    format(t, id);
    const p = penalty(t);
    if (p < score) { score = p; best = t; }
  });
  return best;
}
