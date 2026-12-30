// Dai giocatori della stanza alla griglia di partenza: bot di riempimento, un'altra livrea per chi ha lo stesso pilota, coppa.
import { BOT_NAMES, CHARACTERS, FREE_KARTS, HATS, EYES, MAX_KARTS, POINTS } from '../constants.js';
import { Rng } from '../math.js';
import { cleanLook } from '../look.js';
import { compareCup } from '../progress/cups.js';
import { LIMITS, NET_SKILLS } from './protocol.js';

// Lo stesso pilota scelto da più persone: dal secondo in poi cambia colore, così in pista si distinguono.
const LIVERIES = ['#5a6b8c', '#e0b93a', '#3aa88a', '#e0607a', '#7a5ab8', '#c98a3a', '#4a4a58', '#d9d2c0', '#2f7fd0', '#9ac23a', '#b03030'];
const nameOf = (id) => CHARACTERS.find((c) => c.id === id)?.name || id;
/** Nome di un bot col pilota `char`: il suo, il secondo se è già preso, poi col numero della copia. Una persona può chiamarsi come un pilota. */
export function botName(char, names) {
  const name = nameOf(char), other = BOT_NAMES[char], free = [name, other].find((x) => x && !names.has(x));
  if (free) return free;
  for (let n = other ? 3 : 2; ; n++) {
    const x = `${name.slice(0, LIMITS.name - 1 - String(n).length)} ${n}`;
    if (!names.has(x)) return x;
  }
}

export function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = rng.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Aspetto di un bot: di solito quello naturale del pilota, ogni tanto un cappello o occhi strani, dove il gioco ne ha. */
export const botLook = (rng) => ({
  ...(HATS.length && { hat: rng.next() < 0.35 ? HATS[1 + rng.int(HATS.length - 1)].id : '' }), ...(EYES.length && { eyes: rng.next() < 0.25 ? EYES[1 + rng.int(EYES.length - 1)].id : 'dot' }),
});

/**
 * I bot già in coppa, con gli stessi punti. Se nel frattempo una persona ha scelto il pilota di uno di loro, è il bot a cambiare: prende
 * un pilota che nessuno usa, col suo nome. Se non ne resta nessuno libero si tiene il suo.
 */
function keepBots(keep, humans, rng) {
  const taken = new Set(humans.map((p) => p.char)), used = new Set([...taken, ...keep.map((b) => b.char)]), names = new Set([...humans, ...keep].map((p) => p.name));
  const free = shuffle(CHARACTERS.map((c) => c.id).filter((c) => !used.has(c)), rng);
  return keep.map((b) => {
    if (!taken.has(b.char) || !free.length) return { ...b };
    const char = free.shift(), name = botName(char, names);
    names.add(name);
    return { ...b, char, name };
  });
}

/** Bot che servono per arrivare a `fill` kart. `keep`: bot già in coppa, riusati per primi con lo stesso nome. */
export function makeBots({ humans, fill, skill, seed, keep = [] }) {
  const n = Math.max(0, Math.min(MAX_KARTS, fill) - humans.length);
  const rng = new Rng(seed);
  const out = keepBots(keep.slice(0, n), humans, rng);
  const base = (NET_SKILLS.find((s) => s.id === skill) || NET_SKILLS[1]).value;
  const names = new Set([...humans, ...out].map((p) => p.name));
  const used = new Set([...humans, ...out].map((p) => p.char));
  const all = CHARACTERS.map((c) => c.id), queue = shuffle(all.filter((c) => !used.has(c)), rng);
  const ids = new Set(out.map((b) => b.id));
  for (let i = 1; out.length < n; i++) {
    if (ids.has(`b${i}`)) continue;
    // Se i piloti sono meno dei kart, finiti quelli liberi si ripetono.
    if (!queue.length) queue.push(...shuffle(all, rng));
    const char = queue.shift(), name = botName(char, names);
    names.add(name);
    const value = base + (out.length < 2 ? 0.1 : rng.range(-0.16, 0.06));
    out.push({ id: `b${i}`, name, char, body: rng.pick(FREE_KARTS).id, ...botLook(rng), bot: true, skill: Math.round(Math.max(0.05, Math.min(1, value)) * 100) / 100 });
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

export const sortTable = (rows) => rows.sort(compareCup);

/** Somma una gara alla classifica. `order`: [{id,name,char,body,color,bot, ...aspetto}] in ordine d'arrivo. */
export function addPoints(table, order) {
  const rows = new Map(table.map((r) => [r.id, { ...r, gained: 0 }]));
  order.forEach((d, i) => {
    const gained = d.quit ? 0 : POINTS[i] || 0, r = rows.get(d.id) || { id: d.id, points: 0, places: [] };
    rows.set(d.id, { ...r, name: d.name, char: d.char, body: d.body, ...cleanLook(d), bot: !!d.bot, color: d.color, gained, points: r.points + gained, places: [...r.places, i + 1] });
  });
  // Un bot che ha ceduto il posto a una persona esce dalla classifica; una persona assente conserva i suoi punti.
  const racing = new Set(order.map((d) => d.id));
  return sortTable([...rows.values()].filter((r) => !r.bot || racing.has(r.id)));
}
