// Dagli eventi della gara alla vibrazione del controller. Vibra solo chi è coinvolto, e per poco: serve a sentire, non a disturbare.
const pow = (p) => { const v = p === undefined ? 0.5 : p > 1.5 ? p / 220 : p; return Math.max(0.15, Math.min(1, v)); };

/** Ogni voce: evento → {strong, weak, ms}; `strong` è il motore profondo, `weak` quello fine. */
const FEEL = {
  itemHit: (e) => ({ strong: e.kind === 'tumble' ? 1 : 0.8, weak: 0.6, ms: e.kind === 'tumble' ? 420 : 300 }),
  wall: (e) => ({ strong: 0.7 * pow(e.pow), weak: 0.4, ms: 140 }),
  bump: (e) => ({ strong: 0.5 * pow(e.pow), weak: 0.3, ms: 100 }),
  land: () => ({ strong: 0.35, weak: 0.2, ms: 90 }),
  fall: () => ({ strong: 0.6, weak: 0.3, ms: 320 }),
  boost: (e) => (e.kind === 'mini' ? null : { strong: 0.25, weak: 0.5, ms: 180 }),
  miniTurbo: (e) => ({ strong: 0.1 * (e.lv || 1), weak: 0.2 + 0.15 * (e.lv || 1), ms: 110 }),
  driftLevel: () => ({ strong: 0, weak: 0.25, ms: 50 }),
  rocketStart: () => ({ strong: 0.5, weak: 0.6, ms: 260 }),
  stall: () => ({ strong: 0.6, weak: 0.1, ms: 380 }),
  powerUp: () => ({ strong: 0, weak: 0.45, ms: 120 }),
  veilOff: () => ({ strong: 0, weak: 0.4, ms: 110 }),
  blocked: () => ({ strong: 0.2, weak: 0.5, ms: 110 }),
  balloonLost: () => ({ strong: 0.6, weak: 0.6, ms: 200 }),
  eliminated: () => ({ strong: 1, weak: 0.5, ms: 500 }),
  finish: () => ({ strong: 0.4, weak: 0.7, ms: 450 }),
};
const weight = (f) => f.strong + f.weak * 0.6;

/** `input`: chi sa quale controller ha ogni giocatore (input.js). `now` in millisecondi. */
export function createRumble(input, { now = () => performance.now() } = {}) {
  const busy = [];     // per giocatore: {until, w} dell'ultima vibrazione
  return {
    handle(events, session) {
      if (!events.length || session.spectator) return;
      const best = [], t = now();
      for (const e of events) {
        const make = FEEL[e.type];
        if (!make) continue;
        session.localIdxs.forEach((idx, n) => {
          if (e.k !== idx && !(e.type === 'bump' && e.k2 === idx)) return;
          const f = make(e);
          if (f && (!best[n] || weight(f) > weight(best[n]))) best[n] = f;
        });
      }
      best.forEach((f, n) => {
        // Un colpetto non deve spegnere a metà una botta.
        if (!f || (busy[n]?.until > t && busy[n].w > weight(f))) return;
        if (input.rumble(n, f)) busy[n] = { until: t + f.ms, w: weight(f) };
      });
    },
  };
}
