// Dove si trova un kart lungo la pista, giri con controllo dei settori, contromano e classifica.
import { CELL, GRID, WORLD, MODE, SURF } from '../constants.js';
import { clamp } from '../math.js';

export const SECTORS = 8;
const LOOK_BACK = 8, LOOK_AHEAD = 14;    // campioni di path esplorati attorno alla posizione nota
const ON_ROAD_SLACK = 26;                // oltre il bordo della strada il kart è ancora "su quel tratto"
const CUT_TICKS = 60;                    // tempo su un tratto non guadagnato prima di essere riportati indietro
const WRONG_WAY_TICKS = 40;
const ASTRAY_TICKS = 150;                // tempo oltre un muro, fuori dal tracciato, prima di essere riportati in strada
const ASTRAY_LIMIT = 420;                // e oltre il quale si è riportati comunque, anche senza muri di mezzo

const mod = (a, n) => ((a % n) + n) % n;

/** Differenza di ascissa con segno, per la via più breve. */
export function sDelta(track, to, from) {
  const L = track.length;
  if (!L) return 0;
  const d = mod(to - from, L);
  return d > L / 2 ? d - L : d;
}

/** Indice del campione di path più vicino, cercato su tutta la pista. */
export function nearestSeg(track, x, y) {
  let best = 0, bd = Infinity;
  const p = track.path;
  for (let i = 0; i < p.length; i++) {
    const dx = x - p[i].x, dy = y - p[i].y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

function project(track, seg, x, y) {
  const p = track.path[seg], half = track.length / track.path.length / 2 + 1;
  return mod(p.s + clamp((x - p.x) * Math.cos(p.ang) + (y - p.y) * Math.sin(p.ang), -half, half), track.length);
}

// Le scorciatoie si preparano una volta per pista: ascisse d'ingresso e d'uscita, lunghezze cumulate.
const cutsOf = new WeakMap();
function shortcuts(track) {
  let list = cutsOf.get(track);
  if (list) return list;
  list = [];
  for (const sc of track.shortcuts || []) {
    const len = [0];
    for (let i = 1; i < sc.pts.length; i++) len.push(len[i - 1] + Math.hypot(sc.pts[i][0] - sc.pts[i - 1][0], sc.pts[i][1] - sc.pts[i - 1][1]));
    const ends = [sc.pts[0], sc.pts[sc.pts.length - 1]].map(([x, y]) => project(track, nearestSeg(track, x, y), x, y));
    const span = mod(ends[1] - ends[0], track.length);
    if (len[len.length - 1] > 0 && span > 0 && span < track.length * 0.6) list.push({ pts: sc.pts, len, hw: sc.hw + 18, from: ends[0], span });
  }
  cutsOf.set(track, list);
  return list;
}

// Dentro una scorciatoia l'ascissa scorre in proporzione alla strada fatta: i settori saltati si attraversano comunque in ordine.
function shortcutS(track, x, y, s) {
  let best = -1, bd = Infinity;
  for (const c of shortcuts(track)) {
    for (let i = 1; i < c.pts.length; i++) {
      const [ax, ay] = c.pts[i - 1], dx = c.pts[i][0] - ax, dy = c.pts[i][1] - ay, l2 = dx * dx + dy * dy || 1;
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
      if (d > c.hw || d >= bd) continue;
      const total = c.len[c.len.length - 1], cand = mod(c.from + c.span * (c.len[i - 1] + (c.len[i] - c.len[i - 1]) * t) / total, track.length);
      if (Math.abs(sDelta(track, cand, s)) > track.length / SECTORS) continue;
      bd = d; best = cand;
    }
  }
  return best;
}

/** Aggiorna kart.seg e kart.s. Dipende solo da kart e pista: la usa anche la previsione in rete. */
export function locate(track, k) {
  if (track.arena || !track.length) return;
  const path = track.path, n = path.length;
  let best = k.seg, bd = Infinity;
  for (let j = -LOOK_BACK; j <= LOOK_AHEAD; j++) {
    const i = mod(k.seg + j, n), dx = k.x - path[i].x, dy = k.y - path[i].y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  if (Math.sqrt(bd) > path[best].hw + ON_ROAD_SLACK) {
    const cut = shortcutS(track, k.x, k.y, k.s);
    if (cut >= 0) { k.s = cut; k.seg = Math.floor(cut / track.length * n) % n; return; }
    const cell = cellAt(k.x, k.y);
    // Un altro tratto di strada: la griglia dice quale. In volo non conta, si sta solo passando sopra.
    if (k.onGround && cell >= 0 && track.edge[cell] > 0) best = nearestSeg(track, k.x, k.y);
  }
  k.seg = best;
  k.s = project(track, best, k.x, k.y);
}

function cellAt(x, y) {
  return x < 0 || y < 0 || x >= WORLD || y >= WORLD ? -1 : Math.floor(y / CELL) * GRID + Math.floor(x / CELL);
}

/** Rimette il kart sul campione di pista più vicino (partenza, ricomparsa). */
export function relocate(track, k) {
  if (track.arena || !track.length) return;
  k.seg = nearestSeg(track, k.x, k.y);
  k.s = project(track, k.seg, k.x, k.y);
  // Il salto all'indietro della ricomparsa non è un taglio: senza questo verrebbe ripreso all'infinito.
  k.sec = sectorOf(track, k.s); k.lost = false; k.cutT = 0;
}

export const sectorOf = (track, s) => Math.min(SECTORS - 1, Math.floor(s / track.length * SECTORS));

export function initProgress(track, k) {
  k.outT = 0; k.seg = 0; k.s = 0; k.lap = 0; k.cp = SECTORS - 1; k.prog = 0; k.cutT = 0; k.wrongT = 0; k.sec = SECTORS - 1; k.lost = false;
  if (track.arena || !track.length) return;
  relocate(track, k);
  k.safeS = k.s;
  k.prog = k.s - track.length;
}

/**
 * Settori, giri e progresso di un kart. `cp` è l'ultimo settore guadagnato: avanza solo di uno alla volta e in ordine,
 * quindi tagli e retromarcia non danno giri. Restituisce 'lap' a giro compiuto, 'cut' se il kart va riportato indietro.
 */
export function updateLap(race, k) {
  const { track } = race, L = track.length;
  if (track.arena || !L || k.respawnT > 0) return null;
  const sec = sectorOf(track, k.s);
  let result = null, ahead = mod(sec - k.cp, SECTORS);
  if (ahead === 1) {
    k.cp = sec;
    ahead = 0;
    if (sec === 0) { k.lap++; if (k.lap > 1) result = 'lap'; }
  }
  const cell = cellAt(k.x, k.y), edge = cell < 0 ? 0 : track.edge[cell];
  // Si torna indietro un settore alla volta; un balzo è un taglio, e resta tale finché non si è di nuovo dove si era.
  const leap = mod(sec - k.sec, SECTORS);
  if (ahead === 0) k.lost = false;
  else if (leap > 1 && leap < SECTORS - 1) k.lost = true;
  k.sec = sec;
  if (astray(track, k, cell, edge)) return 'cut';
  if (k.lost) {
    if (k.onGround && edge > 0 && ++k.cutT > CUT_TICKS) { k.cutT = 0; return 'cut'; }
  } else if (ahead === 0 || ahead > SECTORS / 2) {
    k.cutT = 0;
    const behind = ahead !== 0 && sec > k.cp ? L : 0;
    k.prog = Math.max(k.prog, (k.lap - 1) * L + k.s - behind);
    if (ahead === 0 && (k.onGround || k.bulletT > 0) && edge >= 12 && !isLaunch(track.surf[cell])) k.safeS = k.s;
  }
  return result;
}

/** Lontano da strada e scorciatoie, oltre un muro o da troppo tempo: da lì può non esserci via per tornare. */
function astray(track, k, cell, edge) {
  if (cell < 0 || edge > 0 || !track.along || track.along[cell] > 0 || !k.onGround) { k.outT = 0; return false; }
  if (++k.outT < ASTRAY_TICKS || k.outT % 30) return false;
  if (k.outT >= ASTRAY_LIMIT) { k.outT = 0; return true; }
  const p = track.path[k.seg], n = Math.ceil(Math.hypot(p.x - k.x, p.y - k.y) / CELL);
  for (let i = 1; i < n; i++) {
    const c = cellAt(k.x + ((p.x - k.x) * i) / n, k.y + ((p.y - k.y) * i) / n);
    if (c >= 0 && track.surf[c] === SURF.WALL) { k.outT = 0; return true; }
  }
  return false;
}

const isLaunch = (s) => s === SURF.RAMP || s === SURF.GLIDE || s === SURF.VOID || s === SURF.WATER;

export function updateWrongWay(race, k) {
  const { track } = race;
  if (track.arena || !track.length || k.finished) return;
  const p = track.path[k.seg], along = k.vx * Math.cos(p.ang) + k.vy * Math.sin(p.ang);
  const facing = Math.cos(k.ang - p.ang);
  const bad = along < -50 && facing < -0.25 && k.respawnT === 0 && k.bulletT === 0 && k.spinT === 0;
  if (bad) k.wrongT = Math.min(WRONG_WAY_TICKS + 20, k.wrongT + 1);
  else if (along > 30 || facing > 0.1) k.wrongT = 0;
  const wrong = k.wrongT >= WRONG_WAY_TICKS;
  if (wrong && !k.wrongWay) race.emit('wrongWay', { k: k.idx });
  k.wrongWay = wrong;
}

/** Indici dei kart in ordine di classifica. */
export function rankKarts(race) {
  const ks = race.karts, order = ks.map((k) => k.idx);
  if (race.config.mode === MODE.BATTLE) {
    order.sort((a, b) => ks[b].score - ks[a].score || ks[b].balloons - ks[a].balloons || ks[b].outTick - ks[a].outTick || a - b);
    return order;
  }
  const place = new Array(ks.length).fill(ks.length);
  race.finishOrder.forEach((idx, i) => { place[idx] = i; });
  order.sort((a, b) => place[a] - place[b] || ks[b].prog - ks[a].prog || a - b);
  return order;
}
