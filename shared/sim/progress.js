// Dove si trova un kart lungo la pista, giri con controllo dei settori, contromano e classifica.
import { CELL, GRID, WORLD, MODE, SURF } from '../constants.js';
import { clamp } from '../math.js';
import { inTube } from '../track/tube.js';

export const SECTORS = 8;
const LOOK_BACK = 8, LOOK_AHEAD = 14;    // campioni di path esplorati attorno alla posizione nota
const ON_ROAD_SLACK = 26;                // oltre il bordo della strada il kart è ancora "su quel tratto"
const CUT_TICKS = 60;                    // tempo su un tratto non guadagnato prima di essere riportati indietro
const WRONG_WAY_TICKS = 40;
const ASTRAY_TICKS = 240, ASTRAY_LOOK = 10; // tempo con un muro tra sé e la strada prima di essere ripresi, e ogni quanto si guarda
const COMING_BACK = 50;                  // chi si avvicina alla strada almeno così in fretta sta rientrando da solo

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

/** Sta percorrendo una scorciatoia? */
export const onShortcut = (track, k) => shortcutS(track, k.x, k.y, k.s) >= 0;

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

/** Mette il kart all'ascissa `s` senza cercarla: al cambio di pista si sa già dov'è. */
export function placeOn(track, k, s) {
  k.s = mod(s, track.length);
  k.seg = Math.floor(k.s / track.length * track.path.length) % track.path.length;
}

/** La stessa posizione sull'ascissa di un altro stato della pista; in proporzione se lì la strada non passa più. */
export function carryS(old, now, s) {
  const n = old.path.length, p = old.path[((Math.round((s / old.length) * n) % n) + n) % n], c = cellAt(p.x, p.y);
  return now.edge[c] > 0 ? Math.min(now.along[c], now.length - 0.01) : (s / old.length) * now.length;
}

/** Prepara le scorciatoie di una pista prima che servano. */
export const prepareProgress = (track) => { if (!track.arena && track.length) shortcuts(track); };

/** Progresso in unità del primo giro (`lapUnit`), così si confronta anche tra stati di lunghezza diversa. */
export function progOn(track, k) {
  const L = track.length, before = k.sec > k.cp ? L : 0; // appena dietro il traguardo già passato
  return (k.lap - 1 + (k.s - before) / L) * (track.lapUnit ?? L);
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
  k.prog = progOn(track, k);
}

/**
 * Settori, giri e progresso di un kart. `cp` è l'ultimo settore guadagnato: avanza solo di uno alla volta e in ordine,
 * quindi tagli e retromarcia non danno giri. Restituisce 'lap' a giro compiuto, 'cut' se il kart va riportato indietro,
 * 'astray' se va ripreso da dove non si rientra.
 */
export function updateLap(race, k) {
  const { track } = race;
  if (track.arena || !track.length || k.respawnT > 0) return null;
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
  if (astray(track, k, cell, edge)) return 'astray';
  if (k.lost) {
    if (k.onGround && edge > 0 && ++k.cutT > CUT_TICKS) { k.cutT = 0; return 'cut'; }
  } else if (ahead === 0 || ahead > SECTORS / 2) {
    k.cutT = 0;
    k.prog = Math.max(k.prog, progOn(track, k));
    if (ahead === 0 && (k.onGround || k.bulletT > 0) && edge >= 12 && !isLaunch(track.surf[cell])) k.safeS = k.s;
  }
  return result;
}

/** Vero se tra (x,y) e il campione `seg` c'è un muro. */
export function walledOff(track, x, y, seg) {
  const p = track.path[seg], n = Math.ceil(Math.hypot(p.x - x, p.y - y) / CELL);
  for (let i = 1; i < n; i++) {
    const c = cellAt(x + ((p.x - x) * i) / n, y + ((p.y - y) * i) / n);
    if (c >= 0 && track.surf[c] === SURF.WALL) return true;
  }
  return false;
}

/**
 * Rete di sicurezza: chi resta a lungo con un muro tra sé e la strada viene ripreso all'altezza raggiunta, senza perdere monete e senza
 * guadagnare strada. Non riguarda chi è su un prato aperto o in una scorciatoia, né chi sta già tornando verso la strada.
 * Fuori dal corridoio si arriva solo in volo, passando sopra l'acqua o il vuoto: da lì non si torna mai da soli, e conta anche il volo.
 */
function astray(track, k, cell, edge) {
  if (!inTube(track, k.x, k.y)) {
    if (++k.outT < ASTRAY_TICKS || k.bulletT > 0) return false;
    return pickUp(track, k);
  }
  if (cell < 0 || edge > 0 || !track.along || track.along[cell] > 0 || !k.onGround) { k.outT = 0; return false; }
  if (++k.outT % ASTRAY_LOOK) return false;
  if (!walledOff(track, k.x, k.y, k.seg)) { k.outT = 0; return false; }
  if (k.outT < ASTRAY_TICKS) return false;
  const seg = nearestSeg(track, k.x, k.y), p = track.path[seg], dx = p.x - k.x, dy = p.y - k.y;
  if (!walledOff(track, k.x, k.y, seg)) { k.outT = 0; return false; }
  if (k.vx * dx + k.vy * dy > COMING_BACK * Math.hypot(dx, dy)) return false;
  return pickUp(track, k);
}

function pickUp(track, k) {
  k.outT = 0;
  if (!k.lost && sDelta(track, k.s, k.safeS) > 0) k.safeS = k.s;
  return true;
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
