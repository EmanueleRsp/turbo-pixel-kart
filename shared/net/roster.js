// Dai giocatori della stanza alla griglia di partenza: bot di riempimento, sosia con un'altra livrea, coppa.
import { CHARACTERS, KARTS, MAX_KARTS, POINTS } from '../constants.js';
import { Rng } from '../math.js';
import { NET_SKILLS } from './protocol.js';

// Lo stesso pilota scelto da più persone: dal secondo in poi cambia colore, così in pista si distinguono.
const LIVERIES = ['#5a6b8c', '#e0b93a', '#3aa88a', '#e0607a', '#7a5ab8', '#c98a3a', '#4a4a58', '#d9d2c0', '#2f7fd0', '#9ac23a', '#b03030'];
const BOT_NAMES = {
  gatto: 'Briciola', rana: 'Girino', robot: 'Rondella', volpe: 'Tizzone', polpo: 'Ventosa', orso: 'Miele', drago: 'Brace', pinguino: 'Brina',
};
const nameOf = (id) => CHARACTERS.find((c) => c.id === id)?.name || id;

export function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = rng.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Bot che servono per arrivare a `fill` kart. `keep`: bot già in coppa, riusati per primi con lo stesso nome. */
export function makeBots({ humans, fill, skill, seed, keep = [] }) {
  const n = Math.max(0, Math.min(MAX_KARTS, fill) - humans.length);
  const out = keep.slice(0, n).map((b) => ({ ...b }));
  const rng = new Rng(seed);
  const base = (NET_SKILLS.find((s) => s.id === skill) || NET_SKILLS[1]).value;
  const names = new Set([...humans, ...out].map((p) => p.name));
  const used = new Set([...humans, ...out].map((p) => p.char));
  const all = CHARACTERS.map((c) => c.id);
  const queue = [...shuffle(all.filter((c) => !used.has(c)), rng), ...shuffle(all, rng), ...shuffle(all, rng)];
  const ids = new Set(out.map((b) => b.id));
  for (let i = 1, q = 0; out.length < n; i++) {
    if (ids.has(`b${i}`)) continue;
    const char = queue[q++ % queue.length];
    const name = [nameOf(char), BOT_NAMES[char]].find((x) => !names.has(x)) || `${nameOf(char).slice(0, 9)} ${i}`;
    names.add(name);
    const value = base + (out.length < 2 ? 0.1 : rng.range(-0.16, 0.06));
    out.push({ id: `b${i}`, name, char, body: rng.pick(KARTS).id, bot: true, skill: Math.round(Math.max(0.05, Math.min(1, value)) * 100) / 100 });
  }
  return out;
}

/** Livree diverse per chi ha lo stesso pilota. Restituisce copie. */
export function paint(drivers) {
  const seen = {};
  return drivers.map((d) => {
    const n = seen[d.char] || 0;
    seen[d.char] = n + 1;
    const { color, ...rest } = d;
    return n ? { ...rest, color: LIVERIES[(n - 1 + CHARACTERS.findIndex((c) => c.id === d.char)) % LIVERIES.length] } : rest;
  });
}

/** Griglia: in coppa segue la classifica; altrimenti bot davanti e umani in fondo, mescolati tra loro. */
export function gridOrder(humans, bots, seed, table = null) {
  if (table) {
    const pos = new Map(table.map((r, i) => [r.id, i]));
    return [...humans, ...bots].sort((a, b) => (pos.get(a.id) ?? 99) - (pos.get(b.id) ?? 99));
  }
  return [...bots, ...shuffle(humans, new Rng(seed ^ 0x5bd1e995))];
}

const best = (r) => (r.places.length ? Math.min(...r.places) : 99);
/** A pari punti vale il miglior piazzamento, poi il più recente. */
export const sortTable = (rows) => rows.sort((a, b) => b.points - a.points || best(a) - best(b) || (a.places.at(-1) ?? 99) - (b.places.at(-1) ?? 99));

/** Somma una gara alla classifica. `order`: [{id,name,char,body,color,bot}] in ordine d'arrivo. */
export function addPoints(table, order) {
  const rows = new Map(table.map((r) => [r.id, { ...r, gained: 0 }]));
  order.forEach((d, i) => {
    const r = rows.get(d.id) || { id: d.id, points: 0, places: [] };
    rows.set(d.id, { ...r, name: d.name, char: d.char, bot: !!d.bot, color: d.color, gained: POINTS[i] || 0, points: r.points + (POINTS[i] || 0), places: [...r.places, i + 1] });
  });
  // Un bot che ha ceduto il posto a una persona esce dalla classifica; una persona assente conserva i suoi punti.
  const racing = new Set(order.map((d) => d.id));
  return sortTable([...rows.values()].filter((r) => !r.bot || racing.has(r.id)));
}
