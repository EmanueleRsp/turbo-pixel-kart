// Le feste dell'anno, dalla data di questo computer. Cambiano solo titolo e menu, mai le piste; è l'unico file che legge il calendario, e mai la gara.
// Contratto: docs/CONTRATTI.md, sezione 19.

/** Domenica di Pasqua (calendario gregoriano) → [mese 1..12, giorno]. */
export function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, h = (19 * a + b - (b >> 2) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return [Math.floor(n / 31), (n % 31) + 1];
}
/** Giorni tra due date del calendario: si contano in tempo universale, così l'ora legale non ne mangia uno. */
const dayOf = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;

/** Vince la prima che comprende il giorno. `when(m*100+g, giorni da Pasqua)`; `greet`: il saluto sul titolo. */
export const SEASONS = Object.freeze([
  { id: 'capodanno', name: 'Capodanno', greet: 'Buon anno!', when: (d) => d === 1231 || d === 101 },
  { id: 'natale', name: 'Natale', greet: 'Buone feste!', when: (d) => d >= 1208 || d <= 106 },
  { id: 'sanvalentino', name: 'San Valentino', greet: 'Buon San Valentino!', when: (d) => d === 214 },
  { id: 'carnevale', name: 'Carnevale', greet: 'Buon Carnevale!', when: (d, e) => e >= -52 && e <= -47 },   // da giovedì a martedì grasso
  { id: 'pasqua', name: 'Pasqua', greet: 'Buona Pasqua!', when: (d, e) => e >= -2 && e <= 1 },               // da venerdì a pasquetta
  { id: 'ferragosto', name: 'Ferragosto', greet: 'Buon Ferragosto!', when: (d) => d >= 810 && d <= 816 },
  { id: 'halloween', name: 'Halloween', greet: 'Dolcetto o derapata?', when: (d) => d >= 1025 && d <= 1101 },
]);

/** La festa di quel giorno → id, o '' in un giorno qualunque (o con una data senza senso). */
export function seasonOf(date) {
  const y = date?.getFullYear?.(), m = date?.getMonth?.() + 1, d = date?.getDate?.();
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return '';
  const away = dayOf(y, m, d) - dayOf(y, ...easter(y));
  return SEASONS.find((s) => s.when(m * 100 + d, away))?.id ?? '';
}
