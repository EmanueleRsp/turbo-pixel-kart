// Le prove del Grande Giro: quali sono e come si corrono. Chi le apre e chi le vince sta in rules.js. Contratto: docs/CONTRATTI.md, sezione 22.
import { easeOf, rivalPlayer, strengthOf } from '../sim/duel/setup.js';
import { CHARACTERS, CUPS, FINAL_RIVAL, FREE_KARTS, GEMS, GIRO_CLASSES, LANDS, MAX_KARTS, MODE, RELIC, RIVALS, TRACKS } from '../constants.js';
import { Rng, clamp, lerp } from '../math.js';
import { botLook, botName, paint, shuffle } from '../net/roster.js';
import { CRYSTAL_SECONDS, RELIC_TIMES } from './times.js';

/** Trofei della terra che servono per ciascuna delle sue quattro piste, nell'ordine della coppa. */
export const TROPHY_NEED = [0, 0, 1, 2];
const tracksOf = (land) => CUPS.find((c) => c.id === land.cup).tracks;
const landOf = (track) => LANDS.find((l) => tracksOf(l).includes(track)).id;

/**
 * Tutte le prove, nell'ordine in cui si incontrano. `target`: la pista, il rivale, la terra o il colore. `land`: la terra in cui sta,
 * null per ciò che vale per tutte. `need`: quanti trofei, chiavi, gettoni o reliquie chiede.
 */
export const EVENTS = Object.freeze([
  ...LANDS.flatMap((l) => [
    ...tracksOf(l).map((t, i) => ({ kind: 'trofeo', land: l.id, target: t, need: TROPHY_NEED[i] })),
    { kind: 'rivale', land: l.id, target: l.rival, need: tracksOf(l).length },
    ...tracksOf(l).flatMap((t) => [{ kind: 'reliquia', land: l.id, target: t, need: 1 }, { kind: 'gettone', land: l.id, target: t, need: 1 }]),
    { kind: 'cristalli', land: l.id, target: l.id, need: 1 },
  ]),
  ...GEMS.map((g) => ({ kind: 'gemma', land: null, target: g.id, need: g.need })),
  { kind: 'finale', land: null, target: FINAL_RIVAL, need: LANDS.length },
  { kind: 'rivincita', land: null, target: FINAL_RIVAL, need: TRACKS.length },
].map((e) => Object.freeze({ id: `${e.kind}:${e.target}`, ...e })));

const BY_ID = new Map(EVENTS.map((e) => [e.id, e]));
export const eventOf = (id) => BY_ID.get(id) || null;

/** La cilindrata dell'Avventura con ciò che comporta; una che non c'è vale 100. */
export const giroClass = (cc) => GIRO_CLASSES.find((c) => c.cc === cc) || GIRO_CLASSES[1];

/** Tick entro cui stare per zaffiro, oro e platino; null dove una reliquia non c'è. */
export const relicTimes = (trackId, cc) => RELIC_TIMES[trackId]?.[cc] || null;
/** Secondi per i venti cristalli di una terra, a quella cilindrata. */
export const crystalSeconds = (land, cc) => CRYSTAL_SECONDS[LANDS.find((l) => l.id === land).arena][giroClass(cc).cc];

/** Trofei per terra, e quanto cala la bravura degli avversari quando si è perso sei volte di fila. */
const PER_LAND = CUPS[0].tracks.length, EASIER = 0.45;
/** Una coppa sono quattro gare di fila: non arriva mai alla durezza dell'ultima gara, e perderla vale due sconfitte. */
const CUP_ROAD = 0.85, CUP_LOSS = 2;
/**
 * Quanta strada dell'Avventura si è fatta quando si corre questa prova, da 0 (la prima gara) a 1 (l'ultima): contano i trofei vinti, ma mai più di quanti se ne hanno all'ultima
 * gara di quella terra (o dopo averla vinta, per le altre prove), così chi torna indietro non la trova più dura di come l'ha lasciata. Senza `trophies` vale l'ordine naturale.
 */
export function roadOf(id, trophies = Infinity) {
  const e = eventOf(id), n = LANDS.findIndex((l) => l.id === e.land), last = n < 0 ? TRACKS.length : (n + 1) * PER_LAND - (e.kind === 'trofeo' ? 1 : 0);
  const most = e.kind === 'trofeo' && trophies === Infinity ? n * PER_LAND + tracksOf(LANDS[n]).indexOf(e.target) : last;
  return clamp(Math.min(trophies, most) / (TRACKS.length - 1), 0, e.kind === 'gemma' ? CUP_ROAD : 1);
}

/**
 * Undici avversari. I rivali non ci sono: si incontrano solo nei loro duelli. Se i piloti che restano non bastano si ripetono, con un altro nome, un altro colore e un altro kart.
 * `road` (`roadOf`): più si è avanti, più sono bravi e vicini tra loro. `losses`: a ogni sconfitta di fila su questa prova calano un po'.
 */
export function opponents({ cc, players, seed, road = 0, losses = 0 }) {
  const rng = new Rng(seed), { field, least = 0.05 } = giroClass(cc), base = lerp(field[0], field[1], road) - EASIER * easeOf(losses), low = 0.1 * road * base - 0.16, away = new Set([...players.map((p) => p.char), ...RIVALS.map((r) => r.char)]);
  const free = shuffle(CHARACTERS.filter((c) => !away.has(c.id)), rng), names = new Set(players.map((p) => p.name)), bots = [];
  for (let i = 0; i < MAX_KARTS - players.length; i++) {
    const c = free[i % free.length], name = botName(c.id, names);
    names.add(name);
    bots.push({
      id: `b${i + 1}`, name, char: c.id, body: rng.pick(FREE_KARTS.filter((k) => !bots.some((b) => b.char === c.id && b.body === k.id))).id, ...botLook(rng), bot: true,
      // Un paio spiccano sul gruppo, così la vetta è contesa sempre dagli stessi.
      skill: Math.round(Math.max(least, Math.min(1, base + (i < 2 ? 0.1 : rng.range(low, 0.06)))) * 100) / 100,
    });
  }
  return paint([...players, ...bots]).slice(players.length);
}

/** Gli avversari di una prova, a questo punto dell'Avventura (`roadOf`) e dopo `losses` sconfitte di fila. */
export const fieldOf = (id, { trophies, losses = 0, ...more }) => opponents({ ...more, road: roadOf(id, trophies), losses: losses * (eventOf(id).kind === 'gemma' ? CUP_LOSS : 1) });

/** Il rivale come pilota. `level` 2: la rivincita, dove guida anche un po' meglio. */
const rivalDriver = (rival, cc, level) => rivalPlayer(rival.id, { skill: giroClass(cc)[level === 2 ? 'rematch' : 'rival'] });

/** Le quattro gare di una gemma come una coppa di `createCup`. */
export function gemCup(colour) {
  const g = GEMS.find((e) => e.id === colour);
  return { id: `gemma:${g.id}`, name: `Coppa ${g.name}`, tracks: g.tracks };
}

/**
 * La configurazione di createRace per una prova. `players`: la persona, da sola nell'elenco. Per le coppe di gemme `race` è la gara
 * da correre (0..3) e `drivers` la griglia della coppa, che dalla seconda gara segue la classifica. `losses`: sconfitte di fila su questa prova, che ammorbidiscono rivali e avversari; `trophies`: trofei già vinti.
 */
export function eventConfig(id, { cc = 100, players, seed = 1, race = 0, drivers = null, losses = 0, trophies }) {
  const e = eventOf(id), people = players.map((p) => ({ ...p, bot: false }));
  const base = { cc: giroClass(cc).cc, mirror: false, seed: seed >>> 0 || 1, laps: RELIC.laps, mode: MODE.RACE };
  const field = () => drivers?.map((d) => ({ ...d })) ?? [...fieldOf(id, { cc, players: people, seed, trophies, losses }), ...people];
  switch (e.kind) {
    case 'trofeo': return { ...base, trackId: e.target, items: true, rules: null, players: field() };
    case 'gettone': return { ...base, trackId: e.target, items: true, rules: { letters: true }, players: field() };
    case 'gemma': return { ...base, trackId: GEMS.find((g) => g.id === e.target).tracks[race], items: true, rules: null, players: field() };
    // Da soli e sempre uguali: ostacoli e pista devono essere gli stessi a ogni tentativo.
    case 'reliquia': return { ...base, seed: 1, trackId: e.target, items: false, rules: { crates: true }, players: people };
    case 'cristalli': {
      const { arena } = LANDS.find((l) => l.id === e.target), { laps, ...rest } = base;
      return { ...rest, seed: 1, mode: MODE.CRYSTALS, trackId: arena, items: false, rules: { crystals: { seconds: crystalSeconds(e.target, cc) } }, players: people };
    }
    default: {
      const rival = RIVALS.find((r) => r.id === e.target), level = e.kind === 'rivincita' ? 2 : 1;
      return { ...base, trackId: rival.track, items: true, rules: { duel: { rival: rival.id, level, ...strengthOf({ rival: rival.id, level, cc: base.cc, losses }) } }, players: [rivalDriver(rival, cc, level), ...people] };
    }
  }
}
