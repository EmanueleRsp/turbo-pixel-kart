// Texture del suolo 64×64 ripetibili, una per superficie e tema, più i fotogrammi del vuoto (acqua, lava, spazio).
// Viste in Mode 7: macchie grandi e vicine di tono, pochi colori (il renderer lavora a tavolozza), niente grana fitta.
// Le frecce di turbo, rampa e planata puntano verso +x.
import { SURF } from '/shared/constants.js';
import { hex, fnoise, vnoise, hash2, mix } from './pix.js';

const N = 64, TAU = Math.PI * 2;
const tile = (fn) => { const t = new Uint32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) t[y * N + x] = fn(x, y); return t; };
const H = (list) => list.map(hex);
const n = (x, y, cells, seed, oct = 2) => fnoise(x, y, N, N, cells, seed, oct);
/** Sceglie il colore dalle soglie crescenti. */
const step = (v, cols, th) => { let i = 0; while (i < th.length && v > th[i]) i++; return cols[i]; };
/** Granelli sparsi 2×1: r = densità. */
const speck = (x, y, r, seed) => hash2(x >> 1, y, seed) < r;
const wrap = (v) => ((v % N) + N) % N;

// ---------- superfici ----------
/** Macchie morbide a tre toni con granelli. cols = [scuro, medio, chiaro, granello] */
const patchy = (cols, { cells = 5, seed = 1, lo = 0.4, hi = 0.62, sp = 0.012 } = {}) => { const c = H(cols); return tile((x, y) => (c[3] && speck(x, y, sp, seed) ? c[3] : step(n(x, y, cells, seed), c, [lo, hi]))); };
/** Asfalto: base uniforme, chiazze appena percettibili, sassolini chiari e scuri. */
const asphalt = (cols, seed) => { const [d, m, l] = H(cols); return tile((x, y) => { const h = hash2(x, y, seed); return h < 0.022 ? l : h > 0.972 ? d : n(x, y, 4, seed) > 0.66 ? l : n(x, y, 4, seed + 9) < 0.3 ? d : m; }); };
/** Erba: chiazze e ciuffi a V. */
function grass(cols, seed) {
  const [d, m, l, t] = H(cols), g = tile((x, y) => step(n(x, y, 4, seed), [d, m, l], [0.38, 0.64]));
  for (let i = 0; i < 26; i++) { const x = Math.floor(hash2(i, 1, seed) * N), y = Math.floor(hash2(i, 2, seed) * N), c = i % 3 ? t : d; for (const [a, b] of [[0, 0], [0, -1], [-1, -2], [2, 0], [2, -1], [3, -2]]) g[wrap(y + b) * N + wrap(x + a)] = c; }
  return g;
}
/** Sabbia a onde del vento. */
const dunes = (cols, seed) => { const [d, m, l, s] = H(cols); return tile((x, y) => { const w = Math.sin((y + n(x, y, 3, seed) * 22) * TAU / 16); return speck(x, y, 0.008, seed) ? s : w > 0.72 ? l : w < -0.82 ? d : m; }); };
/** Assi: fughe, venature e teste di chiodo. */
const planks = (cols, seed) => { const [gap, d, m, l] = H(cols); return tile((x, y) => { const p = y >> 4, v = y & 15, off = p * 27 % N, u = wrap(x + off); if (v === 0 || (u & 31) === 0) return gap; if ((v === 4 || v === 11) && ((u & 31) === 3 || (u & 31) === 29)) return gap; const q = vnoise(x / 10.6667, y / 2.2857, 6, 28, seed); return q > 0.74 ? l : q < 0.24 ? d : hash2(p, u >> 5, seed) > 0.5 ? m : mix(m, l, 0.35); }); };
/** Lastre di metallo con bulloni e rilievi antiscivolo. */
const plates = (cols, seed, tread = true) => { const [gap, d, m, l] = H(cols); return tile((x, y) => { const u = x & 31, v = y & 31; if (u === 0 || v === 0) return gap; if (u === 1 || v === 1) return l; if ((u === 4 || u === 28) && (v === 4 || v === 28)) return gap; if (((u - 4) & 31) === 1 && v === 5) return l; if (tread && u > 7 && u < 26 && v > 7 && v < 26 && ((x >> 5) + (y >> 5)) & 1) { const a = (u + v) % 8, b = (u - v + 64) % 8; if ((v >> 2) & 1 ? a < 2 : b < 2) return l; } return n(x, y, 4, seed) < 0.34 ? d : m; }); };
/** Lastricato irregolare: celle di Voronoi ripetibili. */
function stones(cols, seed, cells = 5, gapW = 1.5) {
  const [gap, ...tones] = H(cols), P = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) P.push([(i + 0.2 + hash2(i, j, seed) * 0.6) * N / cells, (j + 0.2 + hash2(i, j, seed + 1) * 0.6) * N / cells, hash2(i, j, seed + 2)]);
  return tile((x, y) => { let a = 1e9, b = 1e9, k = 0; for (const p of P) { let dx = Math.abs(x + 0.5 - p[0]), dy = Math.abs(y + 0.5 - p[1]); if (dx > N / 2) dx = N - dx; if (dy > N / 2) dy = N - dy; const d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; k = p[2]; } else if (d < b) b = d; } return b - a < gapW ? gap : tones[Math.floor(k * tones.length)]; });
}
/** Crepe: linee sottili dove il rumore attraversa la metà. */
const cracked = (base, col, seed, cells = 3, w = 0.018) => { const c = hex(col), b = base; return tile((x, y) => (Math.abs(n(x, y, cells, seed, 1) - 0.5) < w ? c : b[y * N + x])); };
const grid = (base, col, glow, size) => { const c = hex(col), g = hex(glow); return tile((x, y) => { const u = x % size, v = y % size; return u === 0 || v === 0 ? c : u === 1 || v === 1 || u === size - 1 || v === size - 1 ? g : base[y * N + x]; }); };
/** Galloni verso +x: 16 unità di passo, due bande. */
const chevrons = (cols) => { const c = H(cols); return tile((x, y) => { const v = Math.abs((y & 31) - 15.5), u = (x + Math.floor(v) + 64) & 15; return c[u < 2 ? 0 : u < 6 ? 1 : u < 8 ? 2 : 3]; }); };
const BOOST = () => chevrons(['#fff6b0', '#ffd23a', '#ff8a1e', '#c8371e']), RAMP = () => chevrons(['#ffffff', '#6ad0ff', '#2f86e8', '#2348a8']);
/** Antigravità: esagoni con giunti luminosi e un nucleo acceso. */
const antigrav = (a, b, line, glow) => {
  const [A, B, L, G] = H([a, b, line, glow]);
  return tile((x, y) => {
    let d1 = 1e9, d2 = 1e9, k = 0;
    for (let j = -1; j <= 4; j++) for (let i = -1; i <= 4; i++) { const d = Math.hypot(x + 0.5 - i * 16 - (j & 1) * 8, y + 0.5 - j * 16); if (d < d1) { d2 = d1; d1 = d; k = (i * 2 + j) & 3; } else if (d < d2) d2 = d; }
    return d2 - d1 < 1.5 ? L : d1 < 2.2 ? G : k ? A : B;
  });
};

/** Acqua a riflessi che si chiudono: due creste di rumore in opposizione di fase. */
const liquid = (cols, seed, frames, { cells = 4, crest = 0.1, speed = 1 } = {}) => {
  const c = H(cols), A = new Float32Array(N * N), B = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { A[y * N + x] = n(x, y, cells, seed); B[y * N + x] = n(x, y, cells + 1, seed + 31); }
  return Array.from({ length: frames }, (_, f) => { const p = f / frames * TAU * speed; return tile((x, y) => { const i = y * N + x, v = Math.sin(A[i] * 11 + p) * 0.5 + Math.sin(B[i] * 12 - p) * 0.5, r = Math.abs(v); return r < crest * 0.45 ? c[3] : r < crest ? c[2] : v > 0.42 ? c[1] : v < -0.62 ? c[4] ?? c[0] : c[0]; }); });
};
/** Spazio: nebulosa bassa e stelle che pulsano. */
const space = (cols, seed, frames) => { const [d, m, l, s1, s2] = H(cols); return Array.from({ length: frames }, (_, f) => { const t = tile((x, y) => step(n(x, y, 3, seed, 3), [d, m, l], [0.52, 0.68])); for (let i = 0; i < 30; i++) { const x = Math.floor(hash2(i, 5, seed) * N), y = Math.floor(hash2(i, 6, seed) * N), k = Math.sin(f / frames * TAU + i * 1.9); t[y * N + x] = i % 4 ? s1 : s2; if (i % 5 === 0 && k > 0) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) t[wrap(y + b) * N + wrap(x + a)] = k > 0.6 ? s1 : l; } return t; }); };
/** Città vista dall'alto: isolati bui con finestre accese. */
const cityDeep = (frames) => { const [d, m, l, a, b, c] = H(['#0c0a24', '#15123a', '#221c52', '#ffd86a', '#ff4ac8', '#4af0ff']); return Array.from({ length: frames }, (_, f) => tile((x, y) => { const u = x & 15, v = y & 15, q = hash2(x >> 4, y >> 4, 3); if (u < 3 || v < 3) return (u === 1 && ((y + f * 2) & 7) < 2) ? c : (v === 1 && ((x - f * 2 + 64) & 7) < 2) ? b : d; if ((u & 3) === 1 && (v & 3) === 1 && hash2(x, y, 8) < 0.42) return hash2(x, y, 9) < 0.7 ? a : b; return q > 0.5 ? m : l; })); };

/** Mare di nuvole visto dall'alto, su un riquadro di 256: a 64 si vedrebbe la griglia. A muoverlo basta la deriva del vuoto. cols = [fondo, basso, medio, alto, cima]. */
const clouds = (cols, seed) => {
  const M = 256, c = H(cols), v = new Float32Array(M * M), out = new Uint32Array(M * M);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const w = fnoise(x, y, M, M, 3, seed + 7, 1) * 40; v[y * M + x] = fnoise((x + w) % M, (y + w * 0.7) % M, M, M, 5, seed, 3); }
  // La luce viene da un lato: il bordo dei banchi che guarda là è più chiaro.
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const a = v[y * M + x]; out[y * M + x] = step(a + (a - v[((y + 5) & 255) * M + ((x + 4) & 255)]) * 0.9, c, [0.34, 0.45, 0.56, 0.66]); }
  return out;
};
const CLOUDS = { rovine: ['#e8a47c', '#efb288', '#f4c094', '#f8cea2', '#fcdcb4'], crinale: ['#a2bcda', '#aec6e1', '#bbd1e8', '#c9dbee', '#d8e6f4'] };
/** Massicciata: sassi piccoli e fitti di pochi toni vicini. */
const ballast = (cols, seed) => { const [a, b, c, d] = H(cols), s = stones(['#010101', '#020202', '#030303', '#040404'], seed, 11, 0.9), k = H(['#010101', '#020202', '#030303']); return tile((x, y) => { const v = s[y * N + x]; return v === k[0] ? (n(x, y, 5, seed) > 0.5 ? d : a) : v === k[1] ? a : v === k[2] ? b : n(x, y, 4, seed + 3) > 0.52 ? c : b; }); };

const rainbow = () => { // bande diagonali tenui con stelle: 8 tinte da 8 unità
  const c = H(['#ec7ca8', '#ee9880', '#eec47c', '#94cc90', '#70c4cc', '#7098e4', '#8c7ce4', '#c07cd6']), w = hex('#fff4d8');
  const t = tile((x, y) => c[(((x + y) >> 3) + 8) & 7]);
  for (let i = 0; i < 9; i++) { const x = Math.floor(hash2(i, 3, 5) * N), y = Math.floor(hash2(i, 4, 5) * N); t[y * N + x] = w; if (i % 2) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) t[wrap(y + b) * N + wrap(x + a)] = w; }
  return t;
};

const THEMES = {
  prato: () => ({ kerb: ['#e5383f', '#fbf6ea'], line: '#fff6dc', edgeLine: '#f2ead2', fog: '#b8e2f2', voids: SURF.WATER,
    [SURF.ROAD]: asphalt(['#84808c', '#8e8a94', '#98949c'], 3), [SURF.OFFROAD]: grass(['#4a9c3c', '#55aa42', '#62b84a', '#7acb56'], 2),
    [SURF.WALL]: stones(['#7e6a50', '#b09a78', '#bca684', '#a48e6e'], 4), [SURF.WATER]: liquid(['#3a8ede', '#4a9ee8', '#7ac4f4', '#d4f2ff', '#3282d0'], 5, 8),
    [SURF.VOID]: liquid(['#3a8ede', '#4a9ee8', '#7ac4f4', '#d4f2ff'], 5, 1)[0], [SURF.MUD]: patchy(['#7a5230', '#8a6038', '#966b40', '#a87c4e'], { seed: 6 }),
    [SURF.SHALLOW]: liquid(['#6cc8e4', '#7ed4ea', '#96dff0', '#bcecf8'], 7, 1)[0], [SURF.ICE]: null }),
  spiaggia: () => ({ kerb: ['#1fa8c4', '#fff4dc'], line: '#fff0d0', edgeLine: '#f6e2b4', fog: '#c8eef4', voids: SURF.WATER,
    [SURF.ROAD]: planks(['#9a6c40', '#bb8a58', '#c89866', '#d6aa78'], 3), [SURF.OFFROAD]: dunes(['#e2c078', '#eccd8a', '#f4da9c', '#c8a05e'], 2),
    [SURF.WALL]: stones(['#8c7860', '#c4ac88', '#d0b894', '#b8a07c'], 4), [SURF.WATER]: liquid(['#1c84c8', '#2894d4', '#52bce4', '#c4f4fa', '#1676b8'], 5, 8),
    [SURF.VOID]: liquid(['#1c84c8', '#2894d4', '#52bce4', '#c4f4fa'], 5, 1)[0], [SURF.MUD]: patchy(['#b08850', '#bc945a', '#c8a066', '#a07844'], { seed: 6 }),
    [SURF.SHALLOW]: liquid(['#4ecad2', '#5ed6da', '#7ee2e0', '#b4f2ec'], 7, 1)[0], [SURF.ICE]: null }),
  fabbrica: () => ({ kerb: ['#f4b91e', '#2f2d3a'], line: '#ffd23e', edgeLine: '#e8b830', fog: '#b49a90', voids: SURF.VOID,
    [SURF.ROAD]: asphalt(['#6c6a78', '#757380', '#7f7d8a'], 3), [SURF.OFFROAD]: plates(['#4c4450', '#6a5c60', '#74666a', '#84767a'], 2),
    [SURF.WALL]: plates(['#5a3c30', '#94603c', '#a46c44', '#ba8254'], 4, false), [SURF.WATER]: liquid(['#58b43a', '#6cc846', '#a0e85c', '#e8ffb0', '#4aa032'], 5, 8),
    [SURF.VOID]: plates(['#16121e', '#1e1828', '#241e30', '#30283e'], 6), [SURF.MUD]: patchy(['#3a3038', '#443a42', '#50444c', '#6a5a62'], { seed: 6 }),
    [SURF.SHALLOW]: patchy(['#5a6470', '#667280', '#7a8898', '#a8b8c4'], { seed: 7 }), [SURF.ICE]: null }),
  bosco: () => ({ kerb: ['#7a4aa8', '#e8d8b8'], line: '#e8d8a8', edgeLine: '#a08a78', fog: '#5a4a7e', voids: SURF.WATER,
    [SURF.ROAD]: patchy(['#76625e', '#826c66', '#8e7870', '#685652'], { seed: 3, sp: 0.02, cells: 4 }), [SURF.OFFROAD]: grass(['#2c5a50', '#346656', '#3e745e', '#54906a'], 2),
    [SURF.WALL]: stones(['#3a3450', '#625c7c', '#6c6688', '#58526e'], 4), [SURF.WATER]: liquid(['#3c3a78', '#484a8c', '#6a78b4', '#b4c8e8', '#34306a'], 5, 8),
    [SURF.VOID]: patchy(['#141024', '#1a152e', '#221c3a', '#2e264a'], { seed: 6 }), [SURF.MUD]: patchy(['#4a3a42', '#56444a', '#625054', '#7a6660'], { seed: 6, cells: 6 }),
    [SURF.SHALLOW]: liquid(['#54609c', '#6270ac', '#7684bc', '#98a6d4'], 7, 1)[0], [SURF.ICE]: null }),
  ghiaccio: () => ({ kerb: ['#3f7fd8', '#ffffff'], line: '#4a86c8', edgeLine: '#88b4dc', fog: '#dcecf8', voids: SURF.WATER,
    [SURF.ROAD]: tile((x, y) => { const c = H(['#b0c4dc', '#bccde2', '#c6d6e8', '#d2e0ee']), v = n(x, y, 4, 3); return speck(x, y, 0.014, 4) ? c[3] : step(v, c, [0.36, 0.64]); }),
    [SURF.OFFROAD]: patchy(['#e0eaf6', '#ecf3fb', '#f8fbff', '#ccdcf0'], { seed: 2, cells: 3, sp: 0.007 }), [SURF.WALL]: stones(['#d8f2ff', '#84b8de', '#94c4e6', '#a6d2ee'], 4, 4, 1.3),
    [SURF.WATER]: liquid(['#2c62a4', '#3872b4', '#5c98cc', '#cceaf8', '#245694'], 5, 8), [SURF.VOID]: patchy(['#8cb0d8', '#9cbee2', '#aeccea', '#c4dcf2'], { seed: 6, cells: 3 }),
    [SURF.MUD]: patchy(['#c4d6ea', '#d2e0f0', '#e2ecf8', '#b0c6e0'], { seed: 6, cells: 7, sp: 0.03 }), [SURF.SHALLOW]: patchy(['#8cc0e0', '#9ccce8', '#b4dcf0', '#dcf4fc'], { seed: 7 }), [SURF.ICE]: null }),
  vulcano: () => ({ kerb: ['#e8601e', '#3a2a34'], line: '#ffc46a', edgeLine: '#c89a78', fog: '#a85a48', voids: SURF.WATER,
    [SURF.ROAD]: asphalt(['#6c5c62', '#766469', '#806e72'], 3), [SURF.OFFROAD]: cracked(patchy(['#4e363e', '#583e44', '#64484c', '#765658'], { seed: 2, cells: 4 }), '#38242e', 9, 4),
    [SURF.WALL]: stones(['#2e1e28', '#54404a', '#5e4852', '#4a3842'], 4), [SURF.WATER]: liquid(['#e84a16', '#f4661c', '#ffa02a', '#ffec7a', '#c22e16'], 5, 8, { crest: 0.17 }),
    [SURF.VOID]: patchy(['#1c1018', '#24141c', '#2e1a22', '#40242a'], { seed: 6 }), [SURF.MUD]: patchy(['#5c4a4a', '#685452', '#74605a', '#8a746a'], { seed: 6, cells: 7 }),
    [SURF.SHALLOW]: liquid(['#8a3a2a', '#9c4630', '#b4542e', '#dc7e34'], 7, 1)[0], [SURF.ICE]: null }),
  neon: () => ({ kerb: ['#ff3fb4', '#35e4f4'], line: '#f8f0ff', edgeLine: '#48e8f8', fog: '#2c1f62', voids: SURF.VOID,
    [SURF.ROAD]: asphalt(['#403c62', '#474369', '#504c74'], 3), [SURF.OFFROAD]: grid(patchy(['#241e50', '#2a2359', '#302862'], { seed: 2, cells: 3 }), '#8a3cc8', '#432a80', 32),
    [SURF.WALL]: plates(['#1c1842', '#38306e', '#423a7e', '#5a50a0'], 4, false), [SURF.WATER]: liquid(['#1a2a78', '#20348a', '#3a78d0', '#5af0ff', '#16226a'], 5, 8),
    [SURF.VOID]: cityDeep(1)[0], [SURF.MUD]: patchy(['#3a2a5a', '#443264', '#503c72', '#64508a'], { seed: 6 }),
    [SURF.SHALLOW]: liquid(['#2c4a9c', '#3656ac', '#4478c4', '#5cb4e8'], 7, 1)[0], [SURF.ICE]: null }),
  stelle: () => ({ kerb: ['#ffd84a', '#ffffff'], line: '#ffffff', edgeLine: '#fff6c8', fog: '#2a1c5c', voids: SURF.VOID,
    [SURF.ROAD]: rainbow(), [SURF.OFFROAD]: grid(patchy(['#3c2c80', '#44338c', '#4e3c9a', '#8a78dc'], { seed: 2, cells: 3, sp: 0.006 }), '#6a58c4', '#4c3c96', 32),
    [SURF.WALL]: stones(['#cbb8ff', '#6a4cc0', '#7858d0', '#8a6ae0'], 4, 4, 1.3), [SURF.WATER]: space(['#120c34', '#170f40', '#1f1552', '#d8d0ff', '#ffe9a0'], 5, 1)[0],
    [SURF.VOID]: space(['#120c34', '#170f40', '#1f1552', '#d8d0ff', '#ffe9a0'], 5, 1)[0], [SURF.MUD]: patchy(['#54408c', '#604a9a', '#6e58aa', '#8a78c4'], { seed: 6 }),
    [SURF.SHALLOW]: patchy(['#5a6ad0', '#6a7adc', '#8094e8', '#c0ccff'], { seed: 7 }), [SURF.ICE]: null }),
  // Coppa Bussola: lastre chiare sospese su un mare di nuvole dorate.
  rovine: () => ({ kerb: ['#2f9a94', '#fbe8c0'], line: '#fff2d0', edgeLine: '#8a6440', fog: '#f4cfa0', side: '#a47c5c', voids: SURF.VOID,
    [SURF.ROAD]: stones(['#a48662', '#c8aa80', '#ccae84', '#d0b38a', '#c4a57a'], 3, 4, 1.3), [SURF.OFFROAD]: grass(['#74924c', '#829e54', '#90ab5e', '#a8bc6c'], 2),
    [SURF.WALL]: stones(['#7a5c44', '#b8966c', '#c4a278', '#ac8a62'], 4), [SURF.WATER]: liquid(['#3aa0a4', '#48b0b0', '#74ccc4', '#d0f4e8', '#309098'], 5, 1)[0],
    [SURF.VOID]: patchy(CLOUDS.rovine.slice(0, 3), { cells: 3, seed: 5, sp: 0 }), [SURF.MUD]: patchy(['#a88454', '#b48e5c', '#c09a66', '#8f9a54'], { seed: 6, sp: 0.03 }),
    [SURF.SHALLOW]: liquid(['#5cbcb8', '#6cc8c0', '#8cdace', '#c4f0e4'], 7, 1)[0], [SURF.ICE]: null }),
  laguna: () => ({ kerb: ['#e8643c', '#fff2dc'], line: '#fff0d0', edgeLine: '#f0dcb0', fog: '#c4e4dc', voids: SURF.WATER,
    [SURF.ROAD]: planks(['#6e5348', '#8c6c5a', '#9a7a66', '#a88872'], 3), [SURF.OFFROAD]: dunes(['#c4b078', '#d0bc84', '#dcca94', '#a89862'], 2),
    [SURF.WALL]: stones(['#5e6a68', '#8a9a92', '#98a89e', '#7c8c86'], 4), [SURF.WATER]: liquid(['#147c80', '#1c8c8c', '#44b4a8', '#c4f4e0', '#106c74'], 5, 8),
    [SURF.VOID]: liquid(['#147c80', '#1c8c8c', '#44b4a8', '#c4f4e0'], 5, 1)[0], [SURF.MUD]: patchy(['#7c7456', '#888060', '#968e6c', '#6a7a52'], { seed: 6, sp: 0.03 }),
    [SURF.SHALLOW]: liquid(['#50b4a8', '#60c0b2', '#80d2c0', '#b8ecd8'], 7, 1)[0], [SURF.ICE]: null }),
  scalo: () => ({ kerb: ['#e87a28', '#f4efe4'], line: '#ffe08a', edgeLine: '#f0d8a0', fog: '#a8b4c4', voids: SURF.VOID,
    [SURF.ROAD]: asphalt(['#5c626e', '#666c78', '#707682'], 3), [SURF.OFFROAD]: ballast(['#7a6e68', '#8c8078', '#9c9088', '#665a56'], 2),
    [SURF.WALL]: plates(['#3c4654', '#6a7888', '#788696', '#8c9aa8'], 4, false), [SURF.WATER]: liquid(['#3c5a70', '#48687e', '#6c8ca0', '#b8d0dc'], 5, 1)[0],
    [SURF.VOID]: plates(['#1a1c26', '#22252f', '#2a2e3a', '#363c4a'], 6), [SURF.MUD]: patchy(['#5a4c44', '#665850', '#74645a', '#443a38'], { seed: 6, sp: 0.03 }),
    [SURF.SHALLOW]: liquid(['#6c8494', '#7a92a2', '#90a8b6', '#b8ccd6'], 7, 1)[0], [SURF.ICE]: null }),
  crinale: () => ({ kerb: ['#d8403c', '#ffffff'], line: '#ffffff', edgeLine: '#f0e4d0', fog: '#d4e6f4', side: '#8c8494', voids: SURF.VOID,
    [SURF.ROAD]: patchy(['#8e7c70', '#9a887a', '#a69486', '#b8a898'], { seed: 3, sp: 0.02, cells: 4 }), [SURF.OFFROAD]: grass(['#5e9450', '#6aa05a', '#78ac66', '#94c07c'], 2),
    [SURF.WALL]: stones(['#54525e', '#84828e', '#92909c', '#74727e'], 4), [SURF.WATER]: liquid(['#3a78b0', '#4886bc', '#6ca4d0', '#d0ecf8'], 5, 1)[0],
    [SURF.VOID]: patchy(CLOUDS.crinale.slice(0, 3), { cells: 3, seed: 5, sp: 0 }), [SURF.MUD]: patchy(['#dce8f4', '#e8f1fa', '#f4f9ff', '#c4d6e8'], { seed: 6, cells: 3, sp: 0.01 }),
    [SURF.SHALLOW]: patchy(['#8cc0e0', '#9ccce8', '#b4dcf0', '#dcf4fc'], { seed: 7 }), [SURF.ICE]: null }),
};
const VOID_ANIM = { rovine: () => [clouds(CLOUDS.rovine, 5)], crinale: () => [clouds(CLOUDS.crinale, 9)], neon: () => cityDeep(4), stelle: () => space(['#120c34', '#170f40', '#1f1552', '#d8d0ff', '#ffe9a0'], 5, 6) };

export function buildGround(theme) {
  const key = THEMES[theme] ? theme : 'prato', d = THEMES[key](), mats = {};
  for (const s of Object.values(SURF)) {
    const v = d[s];
    mats[s] = Array.isArray(v) ? v[0] : v;
  }
  mats[SURF.ICE] = cracked(tile((x, y) => { const c = H(['#8cc8ea', '#9ad4f0', '#aadef4', '#d4f4fc']), w = Math.sin((x + y) * TAU / N * 1 + n(x, y, 3, 8) * 5); return w > 0.9 ? c[3] : step(n(x, y, 3, 5), c, [0.4, 0.62]); }), '#e4faff', 12, 3, 0.012);
  mats[SURF.BOOST] = BOOST(); mats[SURF.RAMP] = mats[SURF.GLIDE] = RAMP();
  mats[SURF.ANTIGRAV] = key === 'neon' ? antigrav('#3a2c84', '#33277a', '#4a86d8', '#8a50d8') : antigrav('#4a3a9c', '#423290', '#7a66d2', '#5fa4e0');
  const pit = d[d.voids];
  return { mats, matsVoid: VOID_ANIM[key]?.() ?? (Array.isArray(pit) ? pit : [pit]), kerb: d.kerb, line: d.line, edgeLine: d.edgeLine, fog: d.fog, side: d.side };
}

// ---------- pareti ----------
const wall = (w, h, fn) => { const px = new Uint32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = fn(x, y); return { w, h, px }; };
const WALLS = {
  // Guard-rail da kartodromo: blocchi bianchi e rossi con spessore.
  barrier: () => { const [r, R, rd, w, W, wd, k] = H(['#d8323c', '#f05a58', '#9c1f34', '#ece6da', '#ffffff', '#b8b0ac', '#3c3444']); return wall(64, 32, (x, y) => { const a = x < 32, u = x & 31; if (y > 28 || u === 0) return k; if (y < 4) return a ? R : W; if (y === 15 || y === 16) return a ? rd : wd; if (y > 24) return a ? rd : wd; if ((u === 5 || u === 26) && (y === 9 || y === 21)) return k; return u === 1 ? (a ? R : W) : a ? r : w; }); },
  fence: () => { const [p, P, d, r, R, rd] = H(['#f2ead8', '#ffffff', '#c4b498', '#d8c8a8', '#ece0c8', '#a8946e']); return wall(64, 32, (x, y) => { const u = x & 15, top = Math.abs(u - 5) * 0.9; if (u < 11 && y >= top) return u === 0 ? P : u >= 9 ? d : y < top + 1.4 ? P : p; if ((y > 8 && y < 13) || (y > 20 && y < 25)) return y === 9 || y === 21 ? R : y === 12 || y === 24 ? rd : r; return 0; }); },
  rock: () => { const t = stones(['#4a3c44', '#7c6a6a', '#887674', '#94827e', '#726062'], 11, 5, 2), l = hex('#a89890'); return wall(64, 64, (x, y) => (y < 3 ? l : t[y * N + x] !== t[((y + 62) % 64) * N + x] && t[y * N + x] !== hex('#4a3c44') ? l : t[y * N + x])); },
  neon: () => { const [d, m, l, c, C, p, P] = H(['#141034', '#1f1a4a', '#2e2768', '#35e4f4', '#c8fcff', '#ff3fb4', '#ffc0ea']); return wall(64, 32, (x, y) => { if (y === 4 || y === 6) return c; if (y === 5) return C; if (y === 26 || y === 28) return p; if (y === 27) return P; if (y > 9 && y < 23) { const u = (x + Math.abs(y - 16)) & 15; if (u < 4) return x & 32 ? c : p; } return y < 3 ? l : (x & 31) === 0 ? d : m; }); },
  ice: () => { // blocchi di ghiaccio sotto un orlo di neve che cola
    const t = stones(['#d4f0ff', '#6cb0e0', '#7cbce8', '#90caf0', '#a4d8f6'], 11, 4, 1.4), gap = hex('#d4f0ff'), s = hex('#ffffff'), sd = hex('#c8def2'), lit = hex('#b8e4fa');
    return wall(64, 32, (x, y) => { const drip = 6 + Math.sin(x * TAU / 32) * 2.4 + Math.sin(x * TAU / 12.8) * 2, c = t[y * N + x]; return y < drip - 1.4 ? s : y < drip ? sd : c !== gap && t[wrap(y - 1) * N + x] === gap ? lit : c; });
  },
  // Cancello che devia: frecce accese che scorrono nel verso della parete, verso la strada aperta.
  gate: () => { const [d, m, l, a, A, k] = H(['#231f30', '#3a344a', '#6a6280', '#ffb21e', '#ffe88a', '#141019']); return wall(64, 32, (x, y) => { if (y < 3) return l; if (y > 28) return k; if (y === 3 || y === 28) return d; const u = (((x + Math.abs(y - 15.5) - 1) % 32) + 32) % 32; return u < 10 ? (u > 2 && u < 7 ? A : a) : u < 12 || u > 30 ? d : m; }); },
  // Transenna: due assi a strisce oblique bianche e rosse su telaio scuro. Vuol dire «di qui non si passa».
  roadblock: () => { const [r, R, w, W, k, d] = H(['#e0202e', '#ff5a54', '#f2eee4', '#ffffff', '#1c1a24', '#4a4a5c']); return wall(64, 32, (x, y) => { const a = y < 13 ? y : y - 16; if (y > 28 || a < 0 || a > 12) return (x & 31) < 4 ? d : k; if (a === 0 || a === 12) return k; const red = (((x + a) % 16) + 16) % 16 < 8; return a < 3 ? (red ? R : W) : red ? r : w; }); },
  wood: () => { const t = planks(['#5a3820', '#84552e', '#956339', '#aa764a'], 7), k = hex('#3c2414'), l = hex('#c08c5c'), b = hex('#8a8fa2'); return wall(64, 32, (x, y) => (y < 3 ? l : y > 29 ? k : (x & 31) < 5 ? ((x & 31) === 0 || (x & 31) === 4 ? k : (y === 8 || y === 23) && (x & 31) === 2 ? b : hex('#7a4c2a')) : t[(y + 1) * N + x])); },
};
export const WALL_NAMES = Object.keys(WALLS);
export const buildWall = (tex) => (WALLS[tex] || WALLS.barrier)();
