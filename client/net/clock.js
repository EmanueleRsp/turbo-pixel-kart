// L'orologio della partita in rete. Tutto è misurato sull'istante d'ARRIVO delle istantanee: non serve sapere quanto dura
// la sola andata o il solo ritorno. Se un'istantanea del tick T arriva ora, un comando spedito ora trova il server al tick
// T + (andata + ritorno): è lì che la previsione deve stare, più un piccolo margine.
import { TICK } from '/shared/constants.js';

const PER_MS = TICK / 1000;
const WINDOW = 90;          // istantanee osservate (3 s)
const JUMP = 30;            // tick di scarto oltre i quali non si insegue: si salta
const MIN_DELAY = 2.6, MAX_DELAY = 15; // ritardo d'interpolazione, in tick
const START_EXTRA = 2, MIN_EXTRA = 1.2, MAX_EXTRA = 14;

export function createClock() {
  const samples = [];        // tick − istante d'arrivo (in tick): il massimo è l'arrivo più rapido
  const rtts = [];
  let offset = null, jitter = 1, extra = START_EXTRA, calm = 0, shown = null, last = null;

  return {
    /** Tick mostrato, continuo. */
    get tick() { return shown; },
    get rtt() { return rtts.length ? [...rtts].sort((a, b) => a - b)[Math.floor(rtts.length / 2)] : 0; },
    get jitter() { return jitter / PER_MS; },
    get delay() { return Math.min(MAX_DELAY, Math.max(MIN_DELAY, 2.2 + jitter * 1.3)); },
    get lead() { return this.rtt * PER_MS + extra; },
    get ready() { return offset !== null; },

    addRtt(ms) { rtts.push(ms); if (rtts.length > 9) rtts.shift(); },

    /** Arrivata l'istantanea del tick `tick`. `margin`: anticipo dei nostri comandi visto dal server (null se non guidiamo). */
    arrival(tick, now, margin = null) {
      const v = tick - now * PER_MS;
      if (offset !== null && Math.abs(v - offset) > 4 * TICK) samples.length = 0; // server ripartito o scheda sospesa a lungo
      samples.push(v);
      if (samples.length > WINDOW) samples.shift();
      const sorted = [...samples].sort((a, b) => b - a);
      // Non il massimo assoluto: un solo arrivo anomalo sposterebbe tutto.
      offset = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.08))];
      const late = offset - sorted[Math.floor(sorted.length * 0.95)];
      jitter += (late - jitter) * (late > jitter ? 0.3 : 0.03);
      if (margin === null) return;
      if (margin < 1) { extra = Math.min(MAX_EXTRA, extra + (margin < 0 ? Math.min(2, 0.4 - margin * 0.3) : 0.15)); calm = 0; }
      else if (margin > 2 && ++calm > 30) extra = Math.max(MIN_EXTRA, extra - 0.03);
    },

    /** Avanza il tick mostrato verso il suo obiettivo, senza scatti. `driving`: previsione (davanti) o visione (indietro). */
    advance(now, driving) {
      const dt = last === null ? 0 : Math.max(0, now - last) * PER_MS;
      last = now;
      if (offset === null) return shown;
      const target = now * PER_MS + offset + (driving ? this.lead : -this.delay);
      if (shown === null || Math.abs(target - shown - dt) > JUMP) shown = target;
      else {
        const gap = target - shown - dt;
        // Piccoli scarti si correggono al 3%; quando si passa da una modalità all'altra si accelera o rallenta di più.
        const max = Math.abs(gap) > 3 ? 0.45 : 0.03 + Math.abs(gap) * 0.05;
        shown += dt * (1 + Math.max(-max, Math.min(max, gap * 0.12)));
      }
      return shown;
    },
    /** Resta fermo: le istantanee non arrivano più. */
    hold(now) { last = now; },
    reset() { samples.length = 0; offset = null; shown = null; last = null; extra = START_EXTRA; jitter = 1; calm = 0; },
  };
}
