// Tara i tempi del Giro con le persone simulate di drivers.mjs e riscrive shared/giro/times.js.
// uso: node tools/giro-tempi.mjs [--semi 24] [--processi 3] [--prova] [--solo cristalli|reliquie] [--cc 200]
// Da rilanciare quando cambiano piste, casse, cristalli o velocità dei kart. --prova: mostra i tempi senza scriverli. --solo: rifà una tabella e lascia l'altra com'è. --cc: rifà solo i tempi di quella cilindrata.
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { CHARACTERS, FREE_KARTS, GIRO_CLASSES, LANDS, MODE, RELIC, TICK, TRACKS } from '../shared/constants.js';
import { CRYSTAL_SECONDS, RELIC_TIMES } from '../shared/giro/times.js';
import { Rng } from '../shared/math.js';
import { createRace } from '../shared/sim/race.js';
import { relicClock } from '../shared/sim/rules/crates.js';
import { createDriver, learn } from './drivers.mjs';

const CCS = GIRO_CLASSES.map((c) => c.cc), ORDER = ['principiante', 'medio', 'bravo'];
/** Quanti ce la fanno al primo colpo. Lo zaffiro si misura su chi gioca lì (la persona meno esperta che corre a quella
 *  cilindrata; lo zaffiro mai su un bravo, che lo prende sempre), il platino sul bravo. L'oro chiede al medio di migliorarsi: un quarto della strada che separa il suo tempo di mezzo dal platino. */
const SAPPHIRE = 0.8, GOLD = 0.25, PLATINUM = 0.3;
/** Cristalli: al primo colpo ce la fanno tanti di chi gioca a quella cilindrata. A chi ha imparato il giro (`knows`) deve avanzare almeno `MARGIN` del tempo, di solito, purché al primo colpo non ce la facciano più
 *  di `SLACK` oltre la loro quota. Ogni cilindrata lascia al massimo la parte `HARDER` del tempo di quella prima; a 200cc basta un secondo
 *  in meno, perché il kart è già più difficile da tenere. */
const MARGIN = 0.1, SLACK = 0.2, HARDER = 0.95, CRYSTAL = { 50: 0.8, 100: 0.6, 150: 0.4, 200: 0.4 };
const levelOf = (i) => ORDER[Math.min(i, ORDER.length - 1)];   // a 200cc riparte chi è bravo
/** Il platino chiede tutte le casse. A 200cc i piloti simulati ne lasciano quasi sempre una o due, che una persona invece prende: il loro tempo si conta come se le avessero
 *  prese, con questi tick in più per ciascuna. */
const DETOUR = TICK;
/** Il platino sta tra i pochi più veloci, dove 24 tentativi sbagliano anche di due secondi: il bravo ne fa tante volte di più. */
const SURE = 5;
/** L'oro si prende anche lasciando indietro una cassa: sta almeno tanto sopra al platino quanto costa quella da due secondi, premio compreso. */
const SPARE = RELIC.allBonus + 2 * TICK;
const STEP = 2 * TICK;          // tra un grado e l'altro almeno questi tick
const LIMIT = 420 * TICK;

/** Quanto toglierebbero le casse lasciate indietro, premio compreso, tolto il tempo per andarle a prendere. */
function leftOver({ track, rule }) {
  const missed = track.crates.filter((_, i) => !rule.broken[i]);
  return missed.length ? missed.reduce((sum, c) => sum + c.s * TICK - DETOUR, 0) + RELIC.allBonus : 0;
}
const person = (seed) => { const rng = new Rng(seed * 7919 + 13); return { id: 'g1', name: 'Persona', char: rng.pick(CHARACTERS).id, body: rng.pick(FREE_KARTS).id }; };
function measure({ relic, track, cc, level, seed, route = null }) {
  const race = createRace({ trackId: track, cc, seed: relic ? seed : 1, items: false, players: [person(seed)], ...(relic ? { mode: MODE.RACE, laps: RELIC.laps, rules: { crates: true } } : { mode: MODE.CRYSTALS, rules: { crystals: { seconds: 400 } } }) });
  const drive = createDriver(level, race, 0, seed, { route }), [k] = race.karts;
  for (let t = 0; t < LIMIT && !k.finished && !race.isOver(); t++) { drive(); race.step(); }
  const done = relic ? k.finished : race.rule.left === 0;
  const clock = !done ? Infinity : relic ? relicClock(race, k) : race.tick - race.goTick;
  return { relic, track, cc, level, knows: !!route, clock, full: relic ? clock - leftOver(race) : clock };
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(job.learn ? { ...job, route: learn(job.level, job.track, job.cc) } : measure(job)));
else {
  const { values } = parseArgs({ options: { semi: { type: 'string', default: '24' }, processi: { type: 'string', default: '3' }, prova: { type: 'boolean', default: false }, solo: { type: 'string', default: '' }, cc: { type: 'string', default: '' } } });
  const asked = (cc) => !values.cc || +values.cc === cc, redo = (cc) => values.solo !== 'cristalli' && asked(cc);
  const tries = (n) => Array.from({ length: n }, (_, i) => i + 501), seeds = tries(+values.semi);
  /** Fa tutti i lavori, tra i processi: → esiti, in ordine sparso. */
  const all = async (jobs, done = []) => {
    await Promise.all(Array.from({ length: +values.processi }, () => new Promise((end, fail) => {
      const w = new Worker(new URL(import.meta.url));
      const next = () => { const j = jobs.pop(); if (j) w.postMessage(j); else { w.terminate(); end(); } };
      w.on('message', (r) => { done.push(r); next(); }); w.on('error', fail); next();
    })));
    return done;
  };
  const jobs = [];
  for (const cc of CCS.filter(redo)) for (const level of ORDER) for (const seed of level === 'bravo' ? tries(values.semi * SURE) : seeds) for (const { id } of TRACKS) jobs.push({ relic: true, track: id, cc, level, seed });
  if (values.solo !== 'reliquie') for (const { learn: _, ...who } of await all(LANDS.flatMap((l) => CCS.map((cc, i) => ({ learn: true, relic: false, track: l.arena, cc, level: levelOf(i) })).filter((j) => asked(j.cc)))))
    for (const route of [null, who.route]) for (const seed of seeds) jobs.push({ ...who, route, seed });
  const done = await all(jobs);

  /** Il tempo entro cui sta una parte `part` di quelle persone. */
  const within = (track, cc, level, part, knows = false, what = 'clock') => { const list = done.filter((r) => r.track === track && r.cc === cc && r.level === level && r.knows === knows).map((r) => r[what]).sort((a, b) => a - b); return list[Math.ceil(part * list.length) - 1]; };
  /** Chi corre a quella cilindrata: dai 50cc in su come ORDER, e lo zaffiro di chi è bravo si misura sul medio, che a quella velocità arriva. */
  const playing = (cc) => (cc <= 50 ? 'principiante' : 'medio');
  const half = (ticks) => Math.round(ticks / (TICK / 2)) * (TICK / 2), share = (track, cc, ticks) => ORDER.map((l) => { const list = done.filter((r) => r.track === track && r.cc === cc && r.level === l); return `${Math.round((100 * list.filter((r) => r.clock <= ticks).length) / list.length)}%`.padStart(4); }).join(' ');
  if (values.solo !== 'cristalli') console.log(`reliquie: quote di ${ORDER.join(', ')} per ogni tempo\n`);
  const relics = TRACKS.map(({ id }) => { let slower = null; return `  ${id}: { ${CCS.map((cc) => {
    if (!redo(cc)) return `${cc}: [${(slower = RELIC_TIMES[id][cc]).join(', ')}]`;
    const top = half(within(id, cc, 'bravo', PLATINUM, false, 'full')), gold = Math.max(top + SPARE, half(within(id, cc, 'medio', 0.5) * (1 - GOLD) + top * GOLD)), fair = [Math.max(gold + STEP, half(within(id, cc, playing(cc), SAPPHIRE))), gold, top];
    // Più si va forte meno tempo c'è, anche dove le persone simulate a quella velocità sbandano: chi rallenta ci sta comunque.
    const times = slower = fair.map((t, i) => Math.min(t, slower ? slower[i] - TICK / 2 : t));
    console.log(id.padEnd(10), String(cc).padStart(3), times.map((t) => `${(t / TICK).toFixed(1).padStart(7)} (${share(id, cc, t)})`).join(''));
    return `${cc}: [${times.join(', ')}]`;
  }).join(', ')} },`; });
  if (values.solo !== 'reliquie') console.log('\ncristalli: quanti ce la fanno al primo colpo, quanti conoscendo il giro, e quanto avanza a questi ultimi\n');
  const crystals = LANDS.map(({ arena }) => { let last = Infinity; return `  ${arena}: { ${CCS.map((cc, i) => {
    if (values.solo === 'reliquie' || !asked(cc)) return `${cc}: ${(last = CRYSTAL_SECONDS[arena][cc])}`;
    const at = [arena, cc, levelOf(i)];
    last = Math.min(cc === 200 ? last - 1 : Math.floor(last * HARDER), Math.ceil(Math.min(Math.max(within(...at, CRYSTAL[cc]), within(...at, 0.5, true) / (1 - MARGIN)), within(...at, Math.min(1, CRYSTAL[cc] + SLACK))) / TICK));
    const part = (knows) => { const list = done.filter((r) => r.track === arena && r.cc === cc && r.level === levelOf(i) && r.knows === knows); return `${Math.round((100 * list.filter((r) => r.clock <= last * TICK).length) / list.length)}%`.padStart(4); };
    console.log(arena.padEnd(10), String(cc).padStart(3), `${last} s`.padStart(6), part(false), part(true), `${Math.round(100 * (1 - within(...at, 0.5, true) / TICK / last))}%`.padStart(4));
    return `${cc}: ${last}`;
  }).join(', ')} },`; });
  if (!values.prova) writeFileSync(new URL('../shared/giro/times.js', import.meta.url), `// Scritto da tools/giro-tempi.mjs: non si tocca a mano.
/** Reliquie: tick entro cui stare per zaffiro, oro e platino, per pista e cilindrata. */
export const RELIC_TIMES = Object.freeze({
${relics.join('\n')}
});
/** Cristalli: secondi a disposizione, per arena e cilindrata. */
export const CRYSTAL_SECONDS = Object.freeze({
${crystals.join('\n')}
});
`);
}
