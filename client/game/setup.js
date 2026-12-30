// Dalle scelte dei menu alla configurazione di createRace. Funzioni pure, provate in Node.
import { CHARACTERS, FREE_KARTS, MODE, MAX_KARTS } from '/shared/constants.js';
import { Rng } from '/shared/math.js';
import { shuffle, botLook, botName, paint } from '/shared/net/roster.js';
import { NET_SKILLS } from '/shared/net/protocol.js';
import { cleanLook } from '/shared/look.js';
import { TEAM_MAX, dealTeams } from '/shared/net/teams.js';
import { nightKarts } from '/shared/night.js';

export const CLASSES = Object.freeze([
  { id: '50', cc: 50, mirror: false, name: '50cc', desc: 'La più lenta, per imparare le piste' },
  { id: '100', cc: 100, mirror: false, name: '100cc', desc: 'Velocità media, adatta a tutti' },
  { id: '150', cc: 150, mirror: false, name: '150cc', desc: 'Veloce: in curva conviene derapare' },
  { id: '200', cc: 200, mirror: false, name: '200cc', desc: 'La più veloce: in curva serve il freno' },
  { id: 'specchio', cc: 150, mirror: true, name: 'Specchio', desc: '150cc a piste speculari' },
]);
export const classOf = (id) => CLASSES.find((c) => c.id === id) || CLASSES[1];

// La bravura è la stessa della LAN: cambia solo il nome, qui al singolare.
export const SKILLS = NET_SKILLS;
const CUP_SKILL = { 50: 'facile', 100: 'normale', 150: 'difficile', 200: 'difficile', specchio: 'difficile' };

/** Avversari nella serata: in tutto un numero pari di kart, perché alla fine ci si divide in due squadre. */
export const nightBots = (wanted, players) => nightKarts(Math.min(MAX_KARTS, wanted + players), players) - players;

/** Kart per squadra: almeno due, e quanti ne servono a chi sta tutto da una parte. `sides`: squadra scelta da ciascun giocatore. */
export const teamSize = (wanted, sides) => Math.max(2, ...[0, 1].map((t) => sides.filter((s) => s === t).length), Math.min(wanted, TEAM_MAX));
/** Umani dove hanno scelto e bot a completare le due squadre. */
export const teamDrivers = (drivers, sides) => {
  const people = drivers.filter((d) => !d.bot).map((d, i) => ({ ...d, want: sides[i] }));
  return dealTeams(people, drivers.filter((d) => d.bot));
};

/** Colori dei giocatori G1..G4 in menu, HUD e risultati. */
export const PLAYER_COLORS = Object.freeze(['#ff7a2e', '#2fd3c4', '#ff7ab8', '#c6e34b']);

/** Livrea di ciascuno: chi sceglie un pilota già preso da un giocatore prima di lui corre nel proprio colore. */
export const liveries = (picks) => picks.map((p, i) => (picks.slice(0, i).some((q) => q.char === p.char) ? PLAYER_COLORS[i] : undefined));

/** Avversari nella battaglia: da soli ne serve almeno uno, in compagnia si può fare anche senza. */
export const battleBots = (wanted, players) => Math.max(players > 1 ? 0 : 1, Math.min(wanted, MAX_KARTS - players));

/** Avversari nell'eliminazione: sotto i quattro kart sarebbe un taglio solo. */
export const knockoutBots = (wanted, players) => Math.max(4 - players, Math.min(wanted, MAX_KARTS - players));

/** Umani + bot. I bot prendono i piloti liberi; se sono meno dei posti si ripetono, con un altro nome, colore e kart. */
export function buildDrivers({ picks, players, bots, skill = 'normale', seed = 1 }) {
  const rng = new Rng(seed);
  const team = picks.slice(0, players), colors = liveries(team);
  const humans = team.map((p, i) => ({
    id: `g${i + 1}`, name: players > 1 ? `G${i + 1} ${nameOf(p.char)}` : nameOf(p.char), char: p.char, body: p.body, ...cleanLook(p), bot: false,
    ...(colors[i] ? { color: colors[i] } : {}),
  }));
  const used = new Set(humans.map((h) => h.char));
  const all = CHARACTERS.map((c) => c.id), queue = shuffle(all.filter((c) => !used.has(c)), rng), names = new Set(humans.map((h) => h.name));
  const base = (SKILLS.find((s) => s.id === skill) || SKILLS[1]).value;
  const n = Math.max(0, Math.min(MAX_KARTS - humans.length, bots));
  const out = [...humans];
  for (let i = 0; i < n; i++) {
    // Un paio di rivali spiccano sul gruppo, così la vetta è contesa sempre dagli stessi.
    const value = Math.max(0.05, Math.min(1, base + (i < 2 ? 0.1 : rng.range(-0.16, 0.06))));
    if (!queue.length) queue.push(...shuffle(all, rng));
    const char = queue.shift(), name = botName(char, names);
    names.add(name);
    out.push({
      id: `b${i + 1}`, name, char, body: rng.pick(FREE_KARTS.filter((k) => !out.some((d) => d.char === char && d.body === k.id))).id, ...botLook(rng), bot: true,
      skill: Math.round(value * 100) / 100,
    });
  }
  return [...humans, ...paint(out).slice(humans.length)];
}
const nameOf = (id) => CHARACTERS.find((c) => c.id === id)?.name || id;

export const cupSkill = (cls) => CUP_SKILL[cls] || 'normale';

/** `drivers` già in ordine di griglia. */
export function raceConfig({ trackId, mode = MODE.RACE, cls, drivers, laps, items = true, rules = null, seed }) {
  const c = classOf(cls);
  return {
    trackId, mode, cc: c.cc, mirror: c.mirror && mode !== MODE.BATTLE, seed: seed >>> 0 || 1, items,
    ...(laps ? { laps } : {}), ...(rules ? { rules } : {}), players: drivers.map((d) => ({ ...d })),
  };
}

/** Gara singola: gli umani partono in fondo, così c'è qualcuno da sorpassare. */
export const gridLast = (drivers) => [...drivers.filter((d) => d.bot), ...drivers.filter((d) => !d.bot)];

export const humanIdxs = (config) => config.players
  .map((p, i) => [p, i]).filter(([p]) => !p.bot).sort((a, b) => (a[0].id < b[0].id ? -1 : 1)).map(([, i]) => i);
