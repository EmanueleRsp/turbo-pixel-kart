// Banco di prova di una pista: regole di disegno, poi gare di soli bot nelle varie cilindrate, in circa un minuto.
// uso: node tools/track-lab.mjs [id ...] [--semi=10] [--cc=50,100,150,200,specchio] [--processi=6] [--eventi]
// Senza id prova tutte le piste. Dice: lunghezza di ogni stato, che cosa cambia e dove, tempi, cadute e punti in cui si cade,
// uso delle scorciatoie, preavvisi, kart sollevati al cambio, bot fermi. `--eventi` elenca anche i singoli blocchi.
// I punti si guardano con: node tools/render-tracks.mjs <id> --stato=N --crop=x,y,700 --u
// Esce con 1 se una regola non è rispettata, se un bot resta bloccato o se un tempo è fuori misura.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CHARACTERS, FREE_KARTS, MODE, PHASE, TICK, TRACKS } from '../shared/constants.js';
import { Rng } from '../shared/math.js';
import { trackStates } from '../shared/track/index.js';
import { createRace } from '../shared/sim/race.js';
import { respawnProblems, stateNotes, stateProblems } from './track-checks.mjs';

const SKILL = { 50: 0.25, 100: 0.6, 150: 0.88, 200: 0.88 };
const STUCK_S = 4, SPOT_S = 7, SPOT = 60, SLOW = 25;      // fermo; sempre nello stesso cerchio di 60 unità
const LIFT_LIMIT = 0.25;                                  // kart sollevati a ogni cambio, sui dodici: di più vuol dire che il punto è trafficato
const FALL_LIMIT = 1.2;                                   // cadute per kart a gara: oltre, un salto è troppo severo
const WARN_S = [6, 20], WARN_MID = [8, 13];                // preavviso: circa dieci secondi di norma; il singolo si allunga se il primo viene colpito mentre arriva

/** Una gara di dodici bot, con ciò che serve a giudicare la pista. */
export function runLab({ track, cc, mirror, seed }) {
  const rng = new Rng(seed * 7919 + 13), pool = [...CHARACTERS, ...CHARACTERS].map((c) => c.id);
  for (let i = pool.length - 1; i > 0; i--) { const j = rng.int(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const players = Array.from({ length: 12 }, (_, i) => ({ id: `b${i}`, char: pool[i], body: rng.pick(FREE_KARTS).id, bot: true, skill: Math.max(0.05, Math.min(1, SKILL[cc] + (i < 2 ? 0.1 : rng.range(-0.16, 0.06)))) }));
  const race = createRace({ trackId: track, mode: MODE.RACE, cc, mirror, seed, items: true, players });
  const out = { track, cls: mirror ? 'specchio' : String(cc), cc, seed, laps: [], falls: [], lifted: [], stuck: [], warns: [], cuts: [0, 1, 2].map((i) => race.states[i].shortcuts.map(() => 0)), run: [0, 0, 0], changes: [], sparks: [] };
  const still = players.map(() => 0), spots = players.map(() => ({ x: 0, y: 0, t: 0 })), rail = players.map(() => 0);
  const travelled = () => race.karts.reduce((a, k) => a + Math.max(0, k.prog), 0) / race.track.lapUnit;
  let warnAt = 0, ticks = 0, before = 0;
  while (!race.isOver() && ticks++ < 480 * TICK) {
    const was = race.karts.map((k) => k.respawnT), state = race.trackState;
    race.step();
    for (const e of race.events) {
      const k = race.karts[e.k];
      if (e.type === 'fall') out.falls.push([race.trackState, k.x | 0, k.y | 0, +(k.s / race.track.length).toFixed(3)]);
      else if (e.type === 'lap') { out.laps.push([e.lap, e.time / TICK]); }
      else if (e.type === 'driftLevel' && e.lv === 3) out.sparks.push([race.trackState, k.x | 0, k.y | 0, +(k.s / race.track.length).toFixed(3)]);
      else if (e.type === 'trackWarn') warnAt = race.tick;
      else if (e.type === 'trackChange') { out.changes.push(e.state); out.warns.push((race.tick - warnAt) / TICK); }
    }
    if (race.trackState !== state) {
      const now = travelled();
      out.run[state - 1] += now - before; before = now;
      out.lifted.push([race.trackState, race.karts.filter((k) => k.respawnT > 0 && !was[k.idx]).length]);
    }
    if (race.phase !== PHASE.RACING) continue;
    for (const k of race.karts) {
      if (k.ai.rail > 0 && k.ai.rail !== rail[k.idx]) out.cuts[race.trackState - 1][k.ai.rail - 1]++;
      rail[k.idx] = k.ai.rail;
      const busy = k.finished || k.spinT > 0 || k.respawnT > 0 || k.stallT > 0, at = spots[k.idx];
      if (busy || Math.hypot(k.x - at.x, k.y - at.y) > SPOT) Object.assign(at, { x: k.x, y: k.y, t: 0 }); else at.t++;
      still[k.idx] = !busy && Math.abs(k.speed) < SLOW ? still[k.idx] + 1 : 0;
      if (still[k.idx] === STUCK_S * TICK || at.t === SPOT_S * TICK) out.stuck.push([race.trackState, k.x | 0, k.y | 0, k.idx, race.tick]);
    }
  }
  out.run[race.trackState - 1] += travelled() - before;
  const times = race.karts.filter((k) => k.finished).map((k) => (k.finishTick - race.goTick) / TICK).sort((a, b) => a - b);
  return Object.assign(out, { finished: times.length, times, expected: [2, 3].filter((n) => race.states[n - 1] !== race.states[n - 2]) });
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(runLab(job)));

function runAll(jobs, workers) {
  return new Promise((resolve, reject) => {
    const results = [];
    let next = 0, live = 0;
    for (let w = 0; w < Math.min(workers, jobs.length); w++) {
      const worker = new Worker(fileURLToPath(import.meta.url));
      live++;
      const feed = () => { if (next < jobs.length) worker.postMessage(jobs[next++]); else worker.terminate().then(() => { if (!--live) resolve(results); }); };
      worker.on('message', (r) => { results.push(r); feed(); });
      worker.on('error', reject);
      feed();
    }
  });
}

const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-'), sum = (l) => l.reduce((a, b) => a + b, 0), mean = (l) => sum(l) / (l.length || 1);
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };

/** Punti ricorrenti: le voci [stato, x, y, …] raggruppate entro 160 unità, dalle più numerose. */
function clusters(list) {
  const out = [];
  for (const [state, x, y, f] of list) {
    const c = out.find((q) => q.state === state && Math.hypot(q.x - x, q.y - y) < 160);
    if (c) { c.x += (x - c.x) / ++c.n; c.y += (y - c.y) / c.n; } else out.push({ state, x, y, f, n: 1 });
  }
  return out.sort((a, b) => b.n - a.n);
}

function report(id, rs, showAll) {
  const bad = [], states = trackStates(id), L = states.map((t) => Math.round(t.length));
  console.log(`\n=== ${id}: lunghezza ${[...new Set(L)].length === 1 ? L[0] : L.join(' / ')} unità, ${new Set(states).size} stati`);
  for (const mirror of [false, true]) bad.push(...stateProblems(trackStates(id, { mirror })).map((p) => (mirror ? `specchio, ${p}` : p)));
  for (const t of new Set(states)) bad.push(...respawnProblems(t));
  for (const n of stateNotes(states)) console.log(`  · ${n}`);
  if (states.some((t) => t.marks.length)) console.log(`  · segni: ${states.flatMap((t, i) => t.marks.map((m) => `giro ${i + 2} ${m.kind}`)).join(', ')}`);
  console.log('  classe     gara: 1° med   mediana    12° med   distacco |  giro 1 / 2 / 3 (mediane)  migliore | cadute/kart  sollevati al cambio  preavviso (s)');
  for (const [cls, list] of Map.groupBy(rs, (r) => r.cls)) {
    const all = list.flatMap((r) => r.times), lap = (n) => list.flatMap((r) => r.laps.filter((l) => l[0] === n).map((l) => l[1])), falls = sum(list.map((r) => r.falls.length)) / list.length / 12;
    const first = list.map((r) => r.times[0]), last = list.map((r) => r.times.at(-1)), lifted = list.flatMap((r) => r.lifted.map((l) => l[1])), warns = list.flatMap((r) => r.warns);
    console.log(`  ${cls.padEnd(8)} ${f1(median(first)).padStart(14)} ${f1(median(all)).padStart(9)} ${f1(median(last)).padStart(10)} ${f1(mean(last.map((t, i) => t - first[i]))).padStart(10)} | ${[1, 2, 3].map((n) => f1(median(lap(n)))).join(' / ').padStart(20)} ${f1(Math.min(...list.flatMap((r) => r.laps.map((l) => l[1])))).padStart(13)} | ${falls.toFixed(2).padStart(11)} ${`${f1(mean(lifted))} (max ${Math.max(0, ...lifted)})`.padStart(20)} ${warns.length ? `${f1(median(warns))} [${f1(Math.min(...warns))}-${f1(Math.max(...warns))}]` : '-'}`);
    const done = sum(list.map((r) => r.finished));
    if (done !== list.length * 12) bad.push(`${cls}: arrivati ${done} su ${list.length * 12}`);
    if (falls > FALL_LIMIT) bad.push(`${cls}: ${falls.toFixed(2)} cadute per kart a gara (limite ${FALL_LIMIT})`);
    if (mean(lifted) > LIFT_LIMIT * 12) bad.push(`${cls}: al cambio si sollevano in media ${f1(mean(lifted))} kart: il punto è trafficato in quel momento`);
    if (warns.length && (median(warns) < WARN_MID[0] || median(warns) > WARN_MID[1])) bad.push(`${cls}: preavviso di ${f1(median(warns))} s di norma, non di circa dieci`);
    const wrong = warns.filter((w) => w < WARN_S[0] || w > WARN_S[1]);
    if (wrong.length) bad.push(`${cls}: preavvisi fuori da ${WARN_S.join('-')} s: ${wrong.map(f1).join(', ')}`);
    const missed = list.filter((r) => String(r.changes) !== String(r.expected));
    if (missed.length) bad.push(`${cls}: in ${missed.length} gare i cambi non sono stati ${missed[0].expected.join(' e ')} ma ${missed[0].changes.join(' e ') || 'nessuno'}`);
    const stuck = list.flatMap((r) => r.stuck.map((s) => [...s, r.seed]));
    if (stuck.length) { bad.push(`${cls}: ${stuck.length} volte un bot è rimasto bloccato, per esempio stato ${stuck[0][0]} in ${stuck[0][1]},${stuck[0][2]} (seme ${stuck[0][5]})`); if (showAll) for (const s of stuck) console.log(`    bloccato: stato ${s[0]} in ${s[1]},${s[2]} kart ${s[3]} tick ${s[4]} seme ${s[5]}`); }
  }
  const drops = clusters(rs.filter((r) => r.cls !== 'specchio').flatMap((r) => r.falls)), races = rs.filter((r) => r.cls !== 'specchio').length || 1;
  if (drops.length) console.log(`  cade di più in: ${drops.slice(0, 4).map((c) => `giro ${c.state} al ${Math.round(c.f * 100)}% (${Math.round(c.x)},${Math.round(c.y)}) ${(c.n / races).toFixed(1)} a gara`).join(' · ')}`);
  const third = clusters(rs.filter((r) => r.cls !== 'specchio').flatMap((r) => r.sparks));
  if (third.length) console.log(`  terza scintilla: ${third.slice(0, 5).map((c) => `giro ${c.state} al ${Math.round(c.f * 100)}% ${(c.n / races).toFixed(1)} a gara`).join(' · ')}`);
  else bad.push('nessuna curva porta alla terza scintilla: ne serve una lunga almeno mezzo giro');
  states.forEach((t, i) => { if (t.shortcuts.length && (i === 0 || t !== states[i - 1])) { const laps = sum(rs.map((r) => r.run[i])) || 1; console.log(`  scorciatoie, stato ${i + 1}: ${t.shortcuts.map((c, j) => `${c.id ?? j + 1}${c.needsBoost ? ' (serve turbo)' : ''} ${Math.round((100 * sum(rs.map((r) => r.cuts[i][j]))) / laps)}%`).join(', ')} dei passaggi`); } });
  console.log(bad.length ? `  NON BUONA:\n  - ${[...new Set(bad)].join('\n  - ')}` : '  BUONA: tutte le regole sono rispettate.');
  return bad.length;
}

async function main() {
  const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v = 'si'] = a.slice(2).split('='); return [k, v]; }));
  const ids = args.filter((a) => !a.startsWith('--')), wrong = ids.find((id) => !TRACKS.some((t) => t.id === id));
  if (wrong) { console.error(`Pista sconosciuta: ${wrong}. Ci sono: ${TRACKS.map((t) => t.id).join(', ')}`); process.exitCode = 1; return; }
  const list = ids.length ? ids : TRACKS.map((t) => t.id), seeds = Number(opt.semi ?? (ids.length ? 10 : 4)), t0 = performance.now(), jobs = [];
  for (const track of list) for (const cls of (opt.cc ?? '50,100,150,specchio').split(',')) for (let s = 1; s <= seeds; s++) jobs.push({ track, cc: Number(cls) || 150, mirror: cls === 'specchio', seed: s * 101 + (Number(cls) || 7) });
  const results = await runAll(jobs, Number(opt.processi ?? Math.min(6, Math.max(1, availableParallelism() - 2))));
  results.sort((a, b) => jobs.findIndex((j) => j.track === a.track && j.seed === a.seed) - jobs.findIndex((j) => j.track === b.track && j.seed === b.seed));
  let bad = 0;
  for (const id of list) bad += report(id, results.filter((r) => r.track === id), !!opt.eventi);
  console.log(`\n${jobs.length} gare in ${f1((performance.now() - t0) / 1000)} s`);
  process.exitCode = bad ? 1 : 0;
}
if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await main();
