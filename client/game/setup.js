// Dalle scelte dei menu alla configurazione di createRace. Funzioni pure, provate in Node.
import { CHARACTERS, KARTS, MODE, MAX_KARTS } from '/shared/constants.js';
import { Rng } from '/shared/math.js';

export const CLASSES = Object.freeze([
  { id: '50', cc: 50, mirror: false, name: '50cc', desc: 'Tranquilla, per imparare le curve' },
  { id: '100', cc: 100, mirror: false, name: '100cc', desc: 'Il ritmo giusto per tutti' },
  { id: '150', cc: 150, mirror: false, name: '150cc', desc: 'Veloce e senza sconti' },
  { id: '200', cc: 200, mirror: false, name: '200cc', desc: 'Qui si usa anche il freno' },
  { id: 'specchio', cc: 150, mirror: true, name: 'Specchio', desc: '150cc a piste ribaltate' },
]);
export const classOf = (id) => CLASSES.find((c) => c.id === id) || CLASSES[1];

export const SKILLS = Object.freeze([
  { id: 'facile', name: 'Facile', value: 0.3 },
  { id: 'normale', name: 'Normale', value: 0.6 },
  { id: 'difficile', name: 'Difficile', value: 0.88 },
]);
const CUP_SKILL = { 50: 'facile', 100: 'normale', 150: 'difficile', 200: 'difficile', specchio: 'difficile' };

// Con 12 kart e 8 piloti alcuni tornano due volte: il secondo ha un altro nome e un'altra livrea.
const TWINS = {
  gatto: ['Briciola', '#5a6b8c'], rana: ['Girino', '#e0b93a'], robot: ['Rondella', '#c98a3a'], volpe: ['Tizzone', '#4a5a78'],
  polpo: ['Ventosa', '#e0607a'], orso: ['Miele', '#d9b27a'], drago: ['Brace', '#3aa88a'], pinguino: ['Brina', '#7a5ab8'],
};

/** Colori dei giocatori G1..G4 in menu, HUD e risultati. */
export const PLAYER_COLORS = Object.freeze(['#ff7a2e', '#2fd3c4', '#ff7ab8', '#c6e34b']);

/** Livrea di ciascuno: chi sceglie un pilota già preso da un giocatore prima di lui corre nel proprio colore. */
export const liveries = (picks) => picks.map((p, i) => (picks.slice(0, i).some((q) => q.char === p.char) ? PLAYER_COLORS[i] : undefined));

/** Avversari nella battaglia: da soli ne serve almeno uno, in compagnia si può fare anche senza. */
export const battleBots = (wanted, players) => Math.max(players > 1 ? 0 : 1, Math.min(wanted, MAX_KARTS - players));

function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = rng.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Umani + bot. I bot prendono prima i piloti liberi, poi i sosia. */
export function buildDrivers({ picks, players, bots, skill = 'normale', seed = 1 }) {
  const rng = new Rng(seed);
  const team = picks.slice(0, players), colors = liveries(team);
  const humans = team.map((p, i) => ({
    id: `g${i + 1}`, name: players > 1 ? `G${i + 1} ${nameOf(p.char)}` : nameOf(p.char), char: p.char, body: p.body, bot: false,
    ...(colors[i] ? { color: colors[i] } : {}),
  }));
  const used = new Set(humans.map((h) => h.char));
  const all = CHARACTERS.map((c) => c.id);
  const free = shuffle(all.filter((c) => !used.has(c)), rng);
  const twins = shuffle(all, rng).filter((c) => team.filter((p) => p.char === c).length < 2);
  const base = (SKILLS.find((s) => s.id === skill) || SKILLS[1]).value;
  const n = Math.max(0, Math.min(MAX_KARTS - humans.length, bots));
  const out = [...humans];
  for (let i = 0; i < n; i++) {
    const twin = i >= free.length, char = twin ? twins[(i - free.length) % twins.length] : free[i];
    // Un paio di rivali spiccano sul gruppo, così la vetta è contesa sempre dagli stessi.
    const value = Math.max(0.05, Math.min(1, base + (i < 2 ? 0.1 : rng.range(-0.16, 0.06))));
    out.push({
      id: `b${i + 1}`, name: twin ? TWINS[char][0] : nameOf(char), char, body: rng.pick(KARTS).id, bot: true,
      skill: Math.round(value * 100) / 100, ...(twin ? { color: TWINS[char][1] } : {}),
    });
  }
  return out;
}
const nameOf = (id) => CHARACTERS.find((c) => c.id === id)?.name || id;

export const cupSkill = (cls) => CUP_SKILL[cls] || 'normale';

/** `drivers` già in ordine di griglia. */
export function raceConfig({ trackId, mode = MODE.RACE, cls, drivers, laps, items = true, seed }) {
  const c = classOf(cls);
  return {
    trackId, mode, cc: c.cc, mirror: c.mirror && mode !== MODE.BATTLE, seed: seed >>> 0 || 1, items,
    ...(laps ? { laps } : {}), players: drivers.map((d) => ({ ...d })),
  };
}

/** Gara singola: gli umani partono in fondo, così c'è qualcuno da sorpassare. */
export const gridLast = (drivers) => [...drivers.filter((d) => d.bot), ...drivers.filter((d) => !d.bot)];

export const humanIdxs = (config) => config.players
  .map((p, i) => [p, i]).filter(([p]) => !p.bot).sort((a, b) => (a[0].id < b[0].id ? -1 : 1)).map(([, i]) => i);
