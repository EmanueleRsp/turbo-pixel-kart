// Comandi a tocco: a sinistra sterzo analogico relativo al punto d'appoggio, a destra i pulsanti.
// Coordinate logiche dello schermo; il dito può anche stare nelle bande laterali.
import { SCREEN } from '/shared/constants.js';
import { clamp } from '/shared/math.js';

const STEER_REACH = 34;
const SWIPE = 18;

export const TOUCH_BUTTONS = Object.freeze([
  { id: 'drift', x: 436, y: 216, r: 34, label: 'SALTO' },
  { id: 'item', x: 378, y: 178, r: 25, label: 'OGG' },
  { id: 'brake', x: 372, y: 242, r: 18, label: 'FRENO' },
  { id: 'look', x: 458, y: 150, r: 14, label: 'DIETRO' },
  { id: 'pause', x: 240, y: 12, r: 14, label: '' },
]);

export function createTouch() {
  const fingers = new Map();
  let pauseEdge = false, aim = 0, aimHold = 0;

  const near = (x, y) => TOUCH_BUTTONS.find((b) => Math.hypot(x - b.x, y - b.y) <= b.r + 8);

  return {
    active: false,
    fingers,
    down(id, x, y) {
      const b = near(x, y);
      if (b) {
        fingers.set(id, { kind: b.id, x0: x, y0: y, x, y });
        if (b.id === 'pause') pauseEdge = true;
      } else if (x < SCREEN.W / 2) fingers.set(id, { kind: 'steer', x0: x, y0: y, x, y });
      // A destra, fuori dai pulsanti, si finisce comunque sul salto: è il gesto più frequente e va centrato alla cieca.
      else if (y > SCREEN.H * 0.4) fingers.set(id, { kind: 'drift', x0: x, y0: y, x, y });
    },
    move(id, x, y) {
      const f = fingers.get(id);
      if (!f) return;
      f.x = x; f.y = y;
      // Oltre la corsa massima il centro segue il dito, così cambiare verso è immediato.
      if (f.kind === 'steer') f.x0 = clamp(f.x0, x - STEER_REACH, x + STEER_REACH);
    },
    up(id) {
      const f = fingers.get(id);
      if (f?.kind === 'item') {
        const dy = f.y - f.y0;
        aim = dy < -SWIPE ? 1 : dy > SWIPE ? -1 : 0;
        aimHold = 4;
      }
      fingers.delete(id);
    },
    clear() { fingers.clear(); pauseEdge = false; aimHold = 0; },
    takePause() { const p = pauseEdge; pauseEdge = false; return p; },
    get steer() {
      for (const f of fingers.values()) if (f.kind === 'steer') {
        const v = (f.x - f.x0) / STEER_REACH;
        return Math.abs(v) < 0.12 ? 0 : clamp(v, -1, 1);
      }
      return 0;
    },
    held(id) { for (const f of fingers.values()) if (f.kind === id) return true; return false; },
    /** Somma i comandi a tocco a quelli già letti. `waiting`: conto alla rovescia, si accelera solo tenendo il salto. */
    apply(out, waiting) {
      out.steer = clamp(out.steer + this.steer, -1, 1);
      const drift = this.held('drift'), brake = this.held('brake');
      out.brake ||= brake;
      out.accel ||= waiting ? drift : !brake;
      out.drift ||= drift && !waiting;
      out.look ||= this.held('look');
      for (const f of fingers.values()) if (f.kind === 'item') {
        out.item = true;
        const dy = f.y - f.y0;
        out.aim = dy < -SWIPE ? 1 : dy > SWIPE ? -1 : out.aim;
      }
      // La direzione deve restare leggibile anche nel fotogramma del rilascio, quando l'oggetto parte davvero.
      if (aimHold > 0) { aimHold--; if (aim) out.aim = aim; }
      return out;
    },
  };
}
