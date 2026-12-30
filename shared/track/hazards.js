// Ostacoli mobili: la posizione è funzione pura del tick, così tutti i giocatori in rete li vedono uguali.
import { TICK } from '../constants.js';
import { TAU, clamp, lerp, wrapAngle } from '../math.js';

/** Raggio, effetto e parametri predefiniti per tipo. */
export const HAZARD_KINDS = Object.freeze({
  mucca:       { r: 24, hit: 'spin',   move: 'patrol', period: 540, rest: 0.18 },
  granchio:    { r: 18, hit: 'spin',   move: 'patrol', period: 300, rest: 0.12, sideways: true },
  pressa:      { r: 38, hit: 'squash', move: 'press',  period: 200, rise: 96 },
  pipistrello: { r: 16, hit: 'spin',   move: 'patrol', period: 260, rest: 0, fly: 14 },
  palladineve: { r: 26, hit: 'tumble', move: 'route',  speed: 170 },
  fiammata:    { r: 24, hit: 'tumble', move: 'jet',    period: 240, on: 96, warn: 50 },
  auto:        { r: 25, hit: 'tumble', move: 'route',  speed: 135 },
  asteroide:   { r: 28, hit: 'tumble', move: 'patrol', period: 420, rest: 0.05, fly: 10 },
  masso:       { r: 28, hit: 'tumble', move: 'route',  speed: 185 },
  medusa:      { r: 20, hit: 'spin',   move: 'patrol', period: 380, rest: 0.04, fly: 12 },
  carrellino:  { r: 26, hit: 'tumble', move: 'route',  speed: 165 },
  slitta:      { r: 24, hit: 'tumble', move: 'route',  speed: 210 },
});

const cyc = (tick, period, phase) => { const t = (tick / period + phase) % 1; return t < 0 ? t + 1 : t; };
const ease = (t) => t * t * (3 - 2 * t);

// Avanti e indietro tra (x,y) e (x2,y2), con una sosta (`rest`, frazione del periodo) a ogni capo.
function patrol(h, tick, out) {
  const c = cyc(tick, h.period, h.phase), go = 0.5 - h.rest;
  const back = c >= 0.5, k = clamp((back ? c - 0.5 : c) / go, 0, 1), f = back ? 1 - ease(k) : ease(k);
  out.x = lerp(h.x, h.x2, f); out.y = lerp(h.y, h.y2, f);
  const a = Math.atan2(h.y2 - h.y, h.x2 - h.x) + (back ? Math.PI : 0);
  // Il granchio cammina di lato: guarda sempre dalla stessa parte.
  out.ang = wrapAngle(h.sideways ? Math.atan2(h.y2 - h.y, h.x2 - h.x) + (h.flip ? -1 : 1) * Math.PI / 2 : a);
  if (h.fly) out.z = h.fly + Math.sin((tick / 44 + h.phase) * TAU) * h.fly * 0.6;
}

// Pressa: ferma in alto, trema, cade di colpo, resta giù, risale piano.
function press(h, tick, out) {
  const t = cyc(tick, h.period, h.phase) * h.period;
  const up = h.period * 0.42, shake = up + 26, down = shake + 9, stay = down + 34;
  if (t < up) out.z = h.rise;
  else if (t < shake) { out.z = h.rise + ((t >> 1) & 1 ? 2 : -2); }
  else if (t < down) { const k = (t - shake) / 9; out.z = h.rise * (1 - k * k); }
  else if (t < stay) out.z = 0;
  else out.z = h.rise * ease((t - stay) / (h.period - stay));
}

// Fiammata: spenta, poi sbuffo d'avviso piccolo e innocuo, poi colonna piena.
function jet(h, tick, out) {
  const t = cyc(tick, h.period, h.phase) * h.period, on = h.period - h.on, warn = on - h.warn;
  out.visible = t >= warn;
  out.active = t >= on;
  if (t < warn) out.scale = 0;
  else if (t < on) out.scale = 0.2 + 0.12 * Math.sin((t - warn) * 0.7);
  else out.scale = Math.min(1, (t - on) / 8, (h.period - t) / 10) * (0.94 + 0.06 * Math.sin(t * 0.9));
}

// Percorso a passo uniforme. Aperto: entra crescendo, esce rimpicciolendo, poi resta via per `wait` tick.
function route(h, tick, out) {
  const n = h.pts.length, c = cyc(tick, h.period, h.phase) * h.period;
  if (c >= h.travel) { // fuori scena, fermo all'arrivo
    const [p, q] = h.pts.slice(-2);
    out.active = out.visible = false; out.scale = 0; [out.x, out.y] = q; out.ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    return;
  }
  const segs = h.closed ? n : n - 1, f = (c / h.travel) * segs, i = Math.min(segs - 1, Math.floor(f));
  const a = h.pts[i], b = h.pts[(i + 1) % n];
  out.x = lerp(a[0], b[0], f - i); out.y = lerp(a[1], b[1], f - i);
  // La direzione si interpola col tratto seguente: senza, l'auto scatterebbe a ogni vertice.
  const nx = h.closed ? h.pts[(i + 2) % n] : h.pts[Math.min(n - 1, i + 2)];
  const d0 = Math.atan2(b[1] - a[1], b[0] - a[0]), d1 = nx === b ? d0 : Math.atan2(nx[1] - b[1], nx[0] - b[0]);
  out.ang = wrapAngle(d0 + wrapAngle(d1 - d0) * (f - i));
  if (!h.closed) {
    out.scale = clamp(Math.min(c, h.travel - c) / (TICK * 0.4), 0.05, 1);
    out.active = out.scale > 0.6;
  }
}

const MOVES = { patrol, press, jet, route };

/**
 * Stato di un ostacolo al tick dato. `active`: può colpire (la pressa è attiva sempre, conta la sua z);
 * `visible`: va disegnato anche se innocuo (avviso della fiammata, auto che sta entrando).
 */
export function hazardState(h, tick) {
  const out = { x: h.x, y: h.y, z: 0, ang: h.ang ?? 0, active: true, visible: true, scale: 1 };
  MOVES[h.move](h, tick, out);
  return out;
}
