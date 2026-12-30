// Comandi a tocco: da una parte lo sterzo, relativo a dove si appoggia il pollice, dall'altra i pulsanti. Le misure sono in punti CSS, cioè quanto è
// grande un dito su qualunque telefono; le posizioni escono in punti logici e possono stare fuori dal quadro, nelle bande laterali.
import { SCREEN } from '/shared/constants.js';
import { clamp } from '/shared/math.js';
import { createMotion } from './motion.js';

export const TOUCH_SIZES = Object.freeze({ piccoli: 0.85, medi: 1, grandi: 1.18 });
/** Quanto fuori da un pulsante vale ancora come averlo preso, e quanto si trascina OGG per mirare. */
const SLACK = 12, SWIPE = 26;
/** Zona morta dello sterzo, in parti della corsa: oltre, si parte da zero e non con uno scatto. */
const DEAD = 0.1;
/** Raggio e distanza dall'angolo in basso, dal lato dei pulsanti. */
const SPOTS = [
  { id: 'drift', r: 50, dx: 64, dy: 68, label: 'SALTO' },
  { id: 'item', r: 37, dx: 154, dy: 122, label: 'OGG' },
  { id: 'brake', r: 30, dx: 162, dy: 42, label: 'FRENO' },
  { id: 'look', r: 26, dx: 46, dy: 164, label: 'DIETRO' },
];
const STEER = { r: 46, dx: 104, dy: 104 };
/** Sotto questa altezza i comandi rimpiccioliscono, o coprirebbero la pista. */
const TALL = 340;

/** Il quadro da solo, senza bande né tacca: quanto basta a disegnare i comandi quando la finestra non si conosce. */
export const PLAIN_AREA = Object.freeze({ left: 0, top: 0, right: SCREEN.W, bottom: SCREEN.H, px: 1.44 });

/**
 * Dove sta ogni comando → {buttons: [{id, x, y, r, label}], steer: {x, y, r}, middle, side, unit}. `area`: la parte utile della finestra in punti
 * logici e quanti punti CSS vale un punto logico (`stage.area`). `lefty`: pulsanti a sinistra e sterzo a destra. `unit`: punti logici per punto CSS.
 */
export function touchLayout(area = PLAIN_AREA, { size = 'medi', lefty = false, voice = false } = {}) {
  const k = (TOUCH_SIZES[size] || 1) * Math.min(1, ((area.bottom - area.top) * area.px) / TALL), unit = k / area.px;
  const from = (dx, left) => (left ? area.left + dx * unit : area.right - dx * unit), up = (dy) => area.bottom - dy * unit;
  const buttons = SPOTS.map(({ id, r, dx, dy, label }) => ({ id, x: from(dx, lefty), y: up(dy), r: r * unit, label }));
  // Accanto al centro: lì in mezzo, prima del via, c'è il semaforo.
  buttons.push({ id: 'pause', x: (area.left + area.right) / 2 + 92 / area.px, y: area.top + 21 / area.px, r: 22 / area.px, label: '' });
  // Il microfono sta dall'altra parte del semaforo rispetto alla pausa: stessa grandezza e stile.
  if (voice) buttons.push({ id: 'mic', x: (area.left + area.right) / 2 - 92 / area.px, y: area.top + 21 / area.px, r: 22 / area.px, label: '' });
  return { buttons, steer: { x: from(STEER.dx, !lefty), y: up(STEER.dy), r: STEER.r * unit }, middle: (area.left + area.right) / 2, side: lefty ? -1 : 1, unit };
}

/** `motion`: inclinazione e scossoni del telefono (motion.js). */
export function createTouch(motion = createMotion()) {
  const fingers = new Map();
  let spots = touchLayout(), storedPx = PLAIN_AREA.px;
  let pauseEdge = false, micEdge = false, aim = 0, aimHold = 0;

  /** Il pulsante sotto al dito: tra due vicini vince quello col bordo più vicino. */
  function near(x, y) {
    let best = null, gap = SLACK * spots.unit;
    for (const b of spots.buttons) { const d = Math.hypot(x - b.x, y - b.y) - b.r; if (d <= gap) { gap = d; best = b; } }
    return best;
  }
  const swipe = (f) => { const dy = f.y - f.y0, far = SWIPE * spots.unit; return dy < -far ? 1 : dy > far ? -1 : 0; };

  return {
    active: false,
    fingers, motion,
    get spots() { return spots; },
    /** Quanti punti CSS vale un punto logico: serve al fuoco per sapere quanto è grande un dito. */
    get px() { return storedPx; },
    /** La finestra o le opzioni sono cambiate. I comandi tenuti si lasciano: sotto al dito adesso c'è altro. */
    place(area, options) { spots = touchLayout(area, options); storedPx = area.px; fingers.clear(); motion.want(options); },
    down(id, x, y) {
      const b = near(x, y);
      if (b) {
        fingers.set(id, { kind: b.id, x0: x, y0: y, x, y });
        if (b.id === 'pause') pauseEdge = true;
        if (b.id === 'mic') micEdge = true;
      } else if ((x - spots.middle) * spots.side < 0) fingers.set(id, { kind: 'steer', x0: x, y0: y, x, y });
      // Dal lato dei pulsanti, ma fuori da tutti, si finisce comunque sul salto: è il gesto più frequente e va centrato alla cieca.
      else if (y > SCREEN.H * 0.4) fingers.set(id, { kind: 'drift', x0: x, y0: y, x, y });
    },
    move(id, x, y) {
      const f = fingers.get(id);
      if (!f) return;
      f.x = x; f.y = y;
      // Oltre la corsa massima il centro segue il dito, così cambiare verso è immediato.
      if (f.kind === 'steer') f.x0 = clamp(f.x0, x - spots.steer.r, x + spots.steer.r);
    },
    up(id) {
      const f = fingers.get(id);
      if (f?.kind === 'item') {
        aim = swipe(f);
        aimHold = 4;
      }
      // Un colpetto più corto di un fotogramma resta giù finché il gioco non l'ha letto una volta.
      if (f && !f.read) f.gone = true; else fingers.delete(id);
    },
    clear() { fingers.clear(); pauseEdge = false; micEdge = false; aimHold = 0; },
    takePause() { const p = pauseEdge; pauseEdge = false; return p; },
    takeMic() { const m = micEdge; micEdge = false; return m; },
    /** Il pollice, se c'è; se no l'inclinazione. */
    get steer() {
      for (const f of fingers.values()) if (f.kind === 'steer') {
        const v = (f.x - f.x0) / spots.steer.r;
        return Math.sign(v) * clamp((Math.abs(v) - DEAD) / (1 - DEAD), 0, 1);
      }
      return motion.steer;
    },
    /** Da che parte partirebbe l'oggetto lasciandolo adesso: 1 avanti, -1 indietro, 0 come fa di suo. */
    get aiming() { for (const f of fingers.values()) if (f.kind === 'item') return swipe(f); return 0; },
    held(id) { for (const f of fingers.values()) if (f.kind === id) return true; return false; },
    /** Somma i comandi a tocco a quelli già letti. `waiting`: conto alla rovescia, si accelera solo tenendo il salto. */
    apply(out, waiting) {
      out.steer = clamp(out.steer + this.steer, -1, 1);
      const drift = this.held('drift') || (!waiting && motion.hop), brake = this.held('brake');
      out.brake ||= brake;
      out.accel ||= waiting ? drift : !brake;
      out.drift ||= drift && !waiting;
      out.look ||= this.held('look');
      for (const f of fingers.values()) if (f.kind === 'item') {
        out.item = true;
        out.aim = swipe(f) || out.aim;
      }
      // La direzione deve restare leggibile anche nel fotogramma del rilascio, quando l'oggetto parte davvero.
      if (aimHold > 0) { aimHold--; if (aim) out.aim = aim; }
      for (const [id, f] of fingers) if (f.gone) fingers.delete(id); else f.read = true;
      return out;
    },
  };
}
