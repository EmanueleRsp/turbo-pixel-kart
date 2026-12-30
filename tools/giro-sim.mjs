// Quanto è duro il Grande Giro: tutte le prove, corse da persone simulate di tre livelli (tools/drivers.mjs) con la configurazione vera.
// uso: node tools/giro-sim.mjs [--semi=20] [--da=1] [--livelli=principiante,medio,bravo] [--cilindrate=50,100,150,200] [--proprie]
//                              [--prove=trofeo,gettone,reliquia:neon] [--sconfitte=0] [--processi=3] [--dettaglio] [--json=file]
// --proprie: ogni livello solo alla sua cilindrata (principiante 50cc, medio 100cc, bravo 150cc). Esce con 1 se lì qualcosa è fuori misura.
// `sconfitte`: quante di fila se ne sono già prese su quella prova; gli avversari si addolciscono, e le attese, che sono del primo tentativo, non si guardano. I trofei sono quelli dell'ordine naturale.
// `semi`: tentativi per prova. Chi guida cambia pilota e kart a ogni tentativo, come farebbero persone diverse.
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { CHARACTERS, FREE_KARTS, GIRO_CLASSES, LANDS, POINTS, RIVALS, TICK } from '../shared/constants.js';
import { Rng } from '../shared/math.js';
import { EVENTS, eventConfig, eventOf, gemCup, relicTimes } from '../shared/giro/events.js';
import { compareCup } from '../shared/progress/cups.js';
import { arrivalOrder } from '../shared/sim/arrival.js';
import { createRace } from '../shared/sim/race.js';
import { relicClock } from '../shared/sim/rules/crates.js';
import { createDriver } from './drivers.mjs';

export const OWN_CC = Object.freeze({ principiante: 50, medio: 100, bravo: 150 });
const LIMIT = 600 * TICK, POOR = 0.2, GIFT = 0.95;
/** Fra quali quote sta davvero una prova riuscita `v` volte su uno, in `n` tentativi (Wilson, 90%): con pochi non si accusa nessuno. Le singole prove sono
 *  decine, e qualcuna esce sempre strana per caso: lì si chiede il 99%. */
const span = (v, n, z = 1.64) => { const c = v + (z * z) / (2 * n), w = z * Math.sqrt((v * (1 - v)) / n + (z * z) / (4 * n * n)), d = 1 + (z * z) / n; return [(c - w) / d, (c + w) / d]; };
/**
 * Le quote giuste per chi gioca alla sua cilindrata: [minimo, massimo] sulla media del gruppo. Il minimo di gare e duelli del principiante e
 * tutto l'intervallo delle gare del medio vengono dalla specifica. Sono quote del primo tentativo: perdendo, avversari e boss calano. La singola prova può scostarsi, ma non può essere quasi impossibile (POOR) né regalata (GIFT); solo la rivincita, che è facoltativa, può restare durissima.
 */
const GOAL = Object.freeze({
  principiante: { trofeo: [0.6, 0.85], gettone: [0.3, 0.75], rivale: [0.5, 0.8], finale: [0.35, 0.7], rivincita: [0.15, 0.6], cristalli: [0.7, 0.92], gemma: [0.4, 0.9], zaffiro: [0.6, 1] },
  medio: { trofeo: [0.15, 0.4], gettone: [0.1, 0.4], rivale: [0.1, 0.4], finale: [0.05, 0.35], rivincita: [0.03, 0.35], cristalli: [0.45, 0.75], gemma: [0.1, 0.6], zaffiro: [0.6, 1], oro: [0, 0.4], platino: [0, 0.1] },
  bravo: { trofeo: [0.35, 0.75], gettone: [0.3, 0.7], rivale: [0.2, 0.55], finale: [0.1, 0.45], rivincita: [0.05, 0.4], cristalli: [0.3, 0.6], gemma: [0.35, 0.92], oro: [0.6, 1], platino: [0.1, 0.5] },
});
const GRADES = ['zaffiro', 'oro', 'platino'];

const person = (seed) => { const rng = new Rng(seed * 7919 + 13); return { id: 'g1', name: 'Persona', char: rng.pick(CHARACTERS).id, body: rng.pick(FREE_KARTS).id }; };

/** Una gara fino all'arrivo della persona, o fino in fondo → {race, me}. */
function run(config, level, seed, whole = false) {
  const race = createRace(config), me = config.players.findIndex((p) => !p.bot), drive = createDriver(level, race, me, seed);
  for (let t = 0; t < LIMIT && !race.isOver() && (whole || !race.karts[me].finished); t++) { drive(); race.step(); }
  return { race, me };
}
const first = ({ race, me }) => race.karts[me].finished && (race.isOver() ? race.standings()[0] : race.finishOrder[0]) === me;

/** Un tentativo → {ok, ...}. */
function attempt({ id, level, cc, seed, losses }) {
  const e = eventOf(id), players = [person(seed)], salt = (seed * 104729) >>> 0, conf = (more) => eventConfig(id, { cc, players, seed: salt, losses, ...more });
  switch (e.kind) {
    case 'gettone': { const r = run(conf(), level, seed), letters = r.race.rule.got.filter(Boolean).length; return { ok: first(r) && letters === 3, first: first(r), letters }; }
    case 'cristalli': { const { race } = run(conf(), level, seed); return { ok: race.rule.left === 0, left: race.rule.left, spare: race.timeLeft / TICK }; }
    case 'reliquia': {
      // La prova vera ha sempre lo stesso caso; qui serve quello di chi guida, che è una persona diversa a ogni tentativo.
      const { race, me } = run({ ...conf(), seed: salt }, level, seed), clock = race.karts[me].finished ? relicClock(race, race.karts[me]) : Infinity;
      const grade = relicTimes(e.target, race.config.cc).filter((t) => clock <= t).length;
      return { ok: grade > 0, grade, clock, broken: race.rule.broken.filter(Boolean).length };
    }
    case 'gemma': {
      const rows = new Map(conf().players.map((driver) => [driver.id, { driver, points: 0, places: [] }])), table = () => [...rows.values()].sort(compareCup), places = [];
      for (let n = 0; n < gemCup(e.target).tracks.length; n++) {
        const { race } = run(conf({ seed: salt + n, race: n, drivers: n ? table().map((r) => r.driver) : null }), level, seed + n * 1000, true);
        arrivalOrder(race).forEach((idx, i) => { const r = rows.get(race.config.players[idx].id); r.points += POINTS[i] || 0; r.places.push(i + 1); if (!r.driver.bot) places.push(i + 1); });
      }
      return { ok: !table()[0].driver.bot, places };
    }
    default: { const r = run(conf(), level, seed); return { ok: first(r), rank: r.race.karts[r.me].finished ? r.race.finishOrder.indexOf(r.me) + 1 : 12 }; }
  }
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage({ ...job, ...attempt(job) }));

export function runAll(jobs, workers) {
  return new Promise((resolve, reject) => {
    const out = [];
    let next = 0, live = 0;
    for (let w = 0; w < Math.min(workers, jobs.length); w++) {
      const worker = new Worker(fileURLToPath(import.meta.url)); live++;
      const feed = () => { if (next < jobs.length) worker.postMessage(jobs[next++]); else worker.terminate().then(() => { if (!--live) resolve(out); }); };
      worker.on('message', (r) => { out.push(r); feed(); }); worker.on('error', reject); feed();
    }
  });
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), pct = (n) => `${Math.round(100 * n)}%`;
const KINDS = ['trofeo', 'gettone', 'rivale', 'finale', 'rivincita', 'cristalli', 'gemma'];

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v = 'si'] = a.replace(/^--/, '').split('='); return [k, v]; }));
  const levels = (args.livelli ?? Object.keys(OWN_CC).join()).split(','), classes = (args.cilindrate ?? GIRO_CLASSES.map((c) => c.cc).join()).split(',').map(Number), wanted = args.prove?.split(',');
  const events = EVENTS.filter((e) => !wanted || wanted.includes(e.id) || wanted.includes(e.kind)), seeds = Number(args.semi ?? 20), from = Number(args.da ?? 1), jobs = [];
  for (const level of levels) for (const cc of args.proprie ? [OWN_CC[level]] : classes) for (const e of events) for (let s = from; s < from + seeds; s++) jobs.push({ id: e.id, level, cc, seed: s, losses: Number(args.sconfitte ?? 0) });
  jobs.sort((a, b) => (b.id.startsWith('gemma') ? 1 : 0) - (a.id.startsWith('gemma') ? 1 : 0));   // le coppe durano quattro volte tanto: prima loro
  const all = await runAll(jobs, Number(args.processi ?? 3)), bad = [];
  if (args.json) writeFileSync(args.json, JSON.stringify(all));

  for (const level of levels) for (const cc of classes) {
    const mine = all.filter((r) => r.level === level && r.cc === cc);
    if (!mine.length) continue;
    const own = OWN_CC[level] === cc && !Number(args.sconfitte), goal = own ? GOAL[level] : {}, line = [];
    const judge = (name, v, ids) => {
      const [lo, hi] = goal[name] ?? [0, 1], [least, most] = span(v, ids.length * seeds), out = most < lo || least > hi, odd = own && ![...GRADES, 'rivincita'].includes(name) ? ids.filter(([, w]) => { const [lo, hi] = span(w, seeds, 2.6); return hi < POOR || lo > GIFT; }) : [];
      if (out) bad.push(`${level}: ${name} al ${pct(v)}, atteso ${pct(lo)}-${pct(hi)}`);
      for (const [id, w] of odd) bad.push(`${level}: ${id} al ${pct(w)}`);
      line.push(`${name} ${pct(v)}${out ? '!' : ''}`);
    };
    const share = (list, ok = (r) => r.ok) => mean(list.map((r) => +ok(r))), ids = (kind) => [...new Set(events.filter((e) => e.kind === kind).map((e) => e.id))];
    for (const kind of KINDS) if (ids(kind).length) judge(kind, share(mine.filter((r) => eventOf(r.id).kind === kind)), ids(kind).map((id) => [id, share(mine.filter((r) => r.id === id))]));
    if (ids('reliquia').length) GRADES.forEach((g, i) => judge(g, share(mine.filter((r) => eventOf(r.id).kind === 'reliquia'), (r) => r.grade > i), ids('reliquia')));
    console.log(`\n${level.toUpperCase()} a ${cc}cc: ${line.join(', ')}`);
    if (args.dettaglio) for (const e of events) {
      const list = mine.filter((r) => r.id === e.id);
      const more = e.kind === 'gettone' ? `primo ${pct(share(list, (r) => r.first))}, tre lettere ${pct(share(list, (r) => r.letters === 3))}` : e.kind === 'cristalli' ? `ne restano ${mean(list.map((r) => r.left)).toFixed(1)}`
        : e.kind === 'reliquia' ? `${GRADES.map((g, i) => `${g} ${pct(share(list, (r) => r.grade > i))}`).join(', ')}, casse ${mean(list.map((r) => r.broken)).toFixed(1)}` : e.kind === 'gemma' ? `posti ${mean(list.flatMap((r) => r.places)).toFixed(1)}` : `posto ${mean(list.map((r) => r.rank)).toFixed(1)}`;
      console.log(`  ${e.id.padEnd(22)}${pct(share(list)).padStart(5)}   ${more}`);
    }
    // Quante gare servono per arrivare al finale e vincerlo: un tentativo dopo l'altro, ogni prova finché non riesce.
    const road = events.filter((e) => ['trofeo', 'rivale', 'finale'].includes(e.kind)).map((e) => 1 / Math.max(1 / (2 * seeds), share(mine.filter((r) => r.id === e.id))));
    if (road.length === LANDS.length * 4 + RIVALS.length) console.log(`  Fino a vincere il finale: ${Math.round(road.reduce((a, b) => a + b, 0))} gare in media; il finale da solo ${road.at(-1).toFixed(1)}.`);
  }
  if (!Number(args.sconfitte) && levels.some((l) => args.proprie || classes.includes(OWN_CC[l]))) console.log(bad.length ? `\nNON BUONO:\n  ${bad.join('\n  ')}` : '\nBUONO: nessuna prova regalata né impossibile per chi la gioca alla sua cilindrata.');
  process.exitCode = bad.length ? 1 : 0;
}
if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await main();
