// Ciclo a passo fisso. setTimeout arrotonda al millisecondo, quindi la scadenza si calcola sempre dall'orologio ad alta
// risoluzione e l'errore non si accumula. Dopo un blocco lungo si recupera poco e si rinuncia al resto.
import { TICK } from '../shared/constants.js';

const STEP = 1000 / TICK;
const MAX_CATCHUP = 8; // tick per risveglio

export function createTicker(onTick, now = () => performance.now()) {
  let timer = null, due = 0;
  const stats = { ticks: 0, busy: 0, worst: 0, dropped: 0, since: 0 };

  function wake() {
    timer = null;
    let t = now(), n = 0;
    while (t >= due && n < MAX_CATCHUP) {
      onTick();
      const after = now();
      stats.ticks++; stats.busy += after - t; stats.worst = Math.max(stats.worst, after - t);
      due += STEP; n++;
      t = after;
      if (stopped) return;
    }
    if (t > due) { const lost = Math.floor((t - due) / STEP); stats.dropped += lost; due += lost * STEP; }
    timer = setTimeout(wake, Math.max(0, Math.ceil(due - now())));
  }
  let stopped = true;
  return {
    stats,
    get running() { return !stopped; },
    start() {
      if (!stopped) return;
      stopped = false;
      due = now() + STEP;
      Object.assign(stats, { ticks: 0, busy: 0, worst: 0, dropped: 0, since: now() });
      timer = setTimeout(wake, STEP);
    },
    stop() { stopped = true; clearTimeout(timer); timer = null; },
  };
}
