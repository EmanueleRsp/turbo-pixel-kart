import { TICK } from '/shared/constants.js';

/** Tick → «1:23.456». Senza valore: trattini della stessa larghezza. */
export function fmtTime(ticks) {
  if (!Number.isFinite(ticks) || ticks <= 0) return '-:--.---';
  const ms = Math.round((ticks * 1000) / TICK);
  const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}

/** Scarto in secondi con segno, per i confronti col fantasma. */
export const fmtDelta = (sec) => `${sec < 0 ? '-' : '+'}${Math.abs(sec).toFixed(3)}`;
