import { TICK } from '/shared/constants.js';

/** Tick → «1:23.456». Senza valore: trattini della stessa larghezza. */
export function fmtTime(ticks) {
  if (!Number.isFinite(ticks) || ticks <= 0) return '-:--.---';
  const ms = Math.round((ticks * 1000) / TICK);
  const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}

/** Chi resta fuori da un elenco, o è stato preso insieme a chi si nomina: «un altro», «altri 3». */
export const others = (n) => (n === 1 ? 'un altro' : `altri ${n}`);
/** Un nome dopo la «a»: «a Bea», ma «ad Anna». */
export const toName = (name) => `${/^a/i.test(name) ? 'ad' : 'a'} ${name}`;

/** Scarto in secondi con segno, per i confronti col fantasma. */
export const fmtDelta = (sec) => `${sec < 0 ? '-' : '+'}${Math.abs(sec).toFixed(3)}`;

/** Un giorno come si salva ('2026-12-31') e come si legge ('31/12/2026', o niente se non è un giorno). */
export const today = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
