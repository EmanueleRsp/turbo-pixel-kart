// Bilanciamento: gare complete di soli bot su tutte le piste e arene, in parallelo, con tabella dei risultati.
// uso: node tools/sim-races.mjs [--semi=6] [--piste=prato,neon] [--cc=50,100,150,200,specchio] [--bravura=mista|0.6]
//                               [--oggetti=no] [--battaglie=no] [--vittorie=1500] [--equilibrio=2400] [--json=file] [--processi=N]
// --bravura=mista usa la stessa griglia dei menu (difficile a 150/200cc, normale a 100, facile a 50).
// --vittorie=N aggiunge N gare a 150cc con bravura identica e piloti e kart a caso, per misurare le quote di vittoria.
// --equilibrio=N fa solo le gare che pareggiano i kart: N a 100cc e N a 150cc, con la bravura dei menu e ogni kart presente lo
// stesso numero di volte; se ci sono kart da vincere, altre N per cilindrata con tutti insieme. Ognuno deve stare tra 0,85 e 1,15.
// Con 2400 gare l'errore tipico è 0,05 per riga di cilindrata: per un verdetto ne servono almeno 6000.
// Esce con 1 se una condizione di bilanciamento non è rispettata.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { ARENAS, CHARACTERS, FREE_KARTS, KARTS, MODE, TICK, TRACKS } from '../shared/constants.js';
import { Rng } from '../shared/math.js';
import { createRace } from '../shared/sim/race.js';

const CLASS_SKILL = { 50: 0.25, 100: 0.6, 150: 0.88, 200: 0.88 };
const STILL_SPEED = 25, SAME_SPOT = 60, WARM_UP = 8 * TICK;

/** Dodici piloti a caso. `same`: tutti con la stessa bravura e accoppiamenti liberi, per confrontare i mezzi. */
function grid(seed, skill, same, n = 12, bodies = null) {
  const rng = new Rng(seed * 7919 + 13), chars = [...CHARACTERS, ...CHARACTERS].map((c) => c.id);
  for (let i = chars.length - 1; i > 0; i--) { const j = rng.int(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  if (bodies) for (let i = bodies.length - 1; i > 0; i--) { const j = rng.int(i + 1); [bodies[i], bodies[j]] = [bodies[j], bodies[i]]; }
  return Array.from({ length: n }, (_, i) => ({
    id: `b${i}`, name: `Bot ${i}`, char: same ? rng.pick(CHARACTERS).id : chars[i], body: bodies?.[i] ?? rng.pick(FREE_KARTS).id, bot: true,
    skill: same ? skill : Math.max(0.05, Math.min(1, skill + (i < 2 ? 0.1 : rng.range(-0.16, 0.06)))),
  }));
}

/** Una gara (o battaglia) dall'inizio alla fine, con le misure che servono. */
export function runRace(job) {
  const players = grid(job.seed, job.skill, job.same, job.n, job.bodies?.slice());
  const race = createRace({ trackId: job.track, mode: job.battle ? MODE.BATTLE : MODE.RACE, cc: job.cc, mirror: !!job.mirror, seed: job.seed, items: job.items !== false, players });
  const still = race.karts.map(() => 0), spots = race.karts.map(() => ({ x: 0, y: 0, t: 0 })), out = { ...job, falls: 0, hits: 0, walls: 0, uses: 0, mini: [0, 0, 0], tricks: 0, rockets: 0, passes: 0, still: 0, stillAt: null, spot: 0, spotAt: null, laps: [], used: {}, hitBy: {} };
  let ranks = race.karts.map((k) => k.rank), ticks = 0;
  const t0 = performance.now();
  while (!race.isOver() && !(job.quick && race.finishOrder.length) && ticks++ < 420 * TICK) {
    race.step();
    for (const e of race.events) {
      if (e.type === 'fall') out.falls++; else if (e.type === 'itemHit') { out.hits++; const by = e.item ?? 'schiacciato'; out.hitBy[by] = (out.hitBy[by] || 0) + 1; } else if (e.type === 'wall') out.walls++;
      else if (e.type === 'itemUse') { out.uses++; out.used[e.item] = (out.used[e.item] || 0) + 1; } else if (e.type === 'miniTurbo') out.mini[e.lv - 1]++; else if (e.type === 'trick') out.tricks++;
      else if (e.type === 'rocketStart') out.rockets++;
    }
    if (race.phase === 'countdown') continue;
    for (const k of race.karts) {
      // Due misure: fermo (quasi senza velocità) e «sul posto» (si muove, ma da un pezzo non esce da un cerchio di 60 unità).
      const busy = k.finished || k.out || k.spinT > 0 || k.respawnT > 0 || k.stallT > 0, at = spots[k.idx];
      if (busy || Math.hypot(k.x - at.x, k.y - at.y) > SAME_SPOT) { at.x = k.x; at.y = k.y; at.t = 0; } else at.t++;
      still[k.idx] = !busy && Math.abs(k.speed) < STILL_SPEED ? still[k.idx] + 1 : 0;
      if (at.t > out.spot) { out.spot = at.t; out.spotAt = [k.x | 0, k.y | 0, k.idx, race.tick]; }
      if (still[k.idx] > out.still) { out.still = still[k.idx]; out.stillAt = [k.x | 0, k.y | 0, k.idx, race.tick]; }
      if (!job.battle && race.tick - race.goTick > WARM_UP && k.rank < ranks[k.idx]) out.passes += ranks[k.idx] - k.rank;
    }
    ranks = race.karts.map((k) => k.rank);
  }
  out.ms = (performance.now() - t0) / ticks;
  out.over = race.isOver();
  out.seconds = (race.tick - race.goTick) / TICK;
  out.finished = race.karts.filter((k) => k.finished).length;
  out.n = race.karts.length;
  if (job.battle) {
    out.left = race.karts.filter((k) => !k.out).length;
    out.byTime = race.timeLeft === 0;
  } else {
    const times = race.karts.filter((k) => k.finished).map((k) => (k.finishTick - race.goTick) / TICK).sort((a, b) => a - b);
    out.first = times[0]; out.spread = times[times.length - 1] - times[0];
    out.duel = times[1] - times[0];
    out.laps = race.karts.flatMap((k) => k.lapTimes.map((t) => t / TICK));
  }
  out.order = race.standings().map((i) => ({ char: race.karts[i].char, body: race.karts[i].body, skill: race.karts[i].skill, grid: i }));
  return out;
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(runRace(job)));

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

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const f1 = (v) => v.toFixed(1), pad = (v, n) => String(v).padStart(n);
const problems = [];
const check = (ok, text) => { if (!ok) problems.push(text); };

function raceTable(results) {
  console.log('\nGARE            giri (s) min/media/max   distacco 1°-12° med [min-max]  sorpassi cadute colpi/kart muri  mini 1/2/3   fermo max  sul posto  arrivati  ms/tick');
  const groups = Map.groupBy(results, (r) => `${r.track}|${r.mirror ? 'specchio' : r.cc}`);
  for (const [key, rs] of groups) {
    const [track, cls] = key.split('|'), laps = rs.flatMap((r) => r.laps), spreads = rs.map((r) => r.spread), still = Math.max(...rs.map((r) => r.still)) / TICK;
    const done = rs.reduce((n, r) => n + r.finished, 0), all = rs.reduce((n, r) => n + r.n, 0);
    console.log(
      track.padEnd(9), cls.padStart(8), pad(f1(Math.min(...laps)), 6), pad(f1(mean(laps)), 5), pad(f1(Math.max(...laps)), 6),
      pad(f1(mean(spreads)), 12), `[${f1(Math.min(...spreads))}-${f1(Math.max(...spreads))}]`.padEnd(13), pad(Math.round(mean(rs.map((r) => r.passes))), 8),
      pad(f1(mean(rs.map((r) => r.falls))), 6), pad(f1(mean(rs.map((r) => r.hits / r.n))), 8), pad(f1(mean(rs.map((r) => r.walls))), 7),
      [0, 1, 2].map((i) => Math.round(mean(rs.map((r) => r.mini[i])))).join('/').padStart(11), pad(f1(still), 9), pad(f1(Math.max(...rs.map((r) => r.spot)) / TICK), 10), pad(`${done}/${all}`, 10), pad(mean(rs.map((r) => r.ms)).toFixed(3), 8),
    );
    check(done === all && rs.every((r) => r.over), `${key}: arrivati ${done} su ${all}`);
    check(still <= 4, `${key}: un bot fermo oltre 4 s in ${rs.filter((r) => r.still > 4 * TICK).length} partite su ${rs.length}, al massimo ${f1(still)} s in ${rs.find((r) => r.still / TICK === still)?.stillAt}, seme ${rs.find((r) => r.still / TICK === still)?.seed}`);
    if (Number(cls) === 150) check(mean(laps) >= 25 && mean(laps) <= 45, `${key}: giro medio ${f1(mean(laps))} s`);
    check(mean(spreads) >= 15 && mean(spreads) <= 40, `${key}: distacco medio ${f1(mean(spreads))} s`);
  }
}

/** Quante volte si usa e quante volte colpisce ogni oggetto, in media a partita. */
function itemTable(title, results) {
  const sum = (key) => { const t = {}; for (const r of results) for (const id in r[key]) t[id] = (t[id] || 0) + r[key][id] / results.length; return t; };
  const used = sum('used'), hit = sum('hitBy'), ids = [...new Set([...Object.keys(used), ...Object.keys(hit)])].sort((a, b) => (hit[b] || 0) - (hit[a] || 0) || (used[b] || 0) - (used[a] || 0));
  console.log(`\n${title}: a segno/usati a partita\n ${ids.map((id) => `${id} ${f1(hit[id] || 0)}/${f1(used[id] || 0)}`).join('  ')}`);
}

function battleTable(results) {
  console.log('\nBATTAGLIE  partecipanti  durata med [min-max]   finite per tempo  colpi/kart  rimasti  fermo max  sul posto max  oltre 4 s sul posto');
  for (const [key, rs] of Map.groupBy(results, (r) => `${r.track}|${r.n}`)) {
    const [track, n] = key.split('|'), secs = rs.map((r) => r.seconds), still = Math.max(...rs.map((r) => r.still)) / TICK;
    console.log(track.padEnd(10), pad(n, 12), pad(f1(mean(secs)), 10), `[${f1(Math.min(...secs))}-${f1(Math.max(...secs))}]`.padEnd(15), pad(`${rs.filter((r) => r.byTime).length}/${rs.length}`, 11),
      pad(f1(mean(rs.map((r) => r.hits / r.n))), 11), pad(f1(mean(rs.map((r) => r.left))), 8), pad(f1(still), 9), pad(f1(Math.max(...rs.map((r) => r.spot)) / TICK), 14), pad(`${rs.filter((r) => r.spot > 4 * TICK).length}/${rs.length} partite`, 22));
    check(rs.every((r) => r.over), `${key}: battaglia non conclusa`);
    check(still <= 4, `${key}: un bot fermo oltre 4 s in ${rs.filter((r) => r.still > 4 * TICK).length} partite su ${rs.length}, al massimo ${f1(still)} s in ${rs.find((r) => r.still / TICK === still)?.stillAt}, seme ${rs.find((r) => r.still / TICK === still)?.seed}`);
  }
}

/** Quota di vittorie rispetto all'attesa (1 = giusta), con il numero di presenze. */
function shares(results, keyOf) {
  const seen = new Map();
  for (const r of results) r.order.forEach((o, i) => {
    const s = seen.get(keyOf(o)) ?? { n: 0, wins: 0, place: 0 };
    s.n++; s.wins += i === 0 ? 1 : 0; s.place += i + 1;
    seen.set(keyOf(o), s);
  });
  return [...seen].map(([key, s]) => ({ key, ratio: (s.wins * results[0].n) / s.n, place: s.place / s.n, n: s.n, wins: s.wins })).sort((a, b) => b.ratio - a.ratio);
}

function winTable(results) {
  console.log(`\nVITTORIE a pari bravura su ${results.length} gare a 150cc (1,00 = quota attesa; tra parentesi il piazzamento medio, atteso 6,5)`);
  const show = (list) => list.map((s) => `${s.key} ${s.ratio.toFixed(2)} (${s.place.toFixed(1)})`).join('  ');
  console.log('piloti  ', show(shares(results, (o) => o.char)));
  console.log('kart    ', show(shares(results, (o) => o.body)));
  console.log('griglia ', show(shares(results, (o) => `${o.grid + 1}°`).sort((a, b) => parseInt(a.key) - parseInt(b.key))));
  const pairs = shares(results, (o) => `${o.char}+${o.body}`);
  console.log('coppie migliori ', show(pairs.slice(0, 6)));
  console.log('coppie peggiori ', show(pairs.slice(-6)));
  check(pairs[0].ratio <= 2, `coppia ${pairs[0].key}: ${pairs[0].ratio.toFixed(2)} volte la quota attesa (${pairs[0].wins} vittorie su ${pairs[0].n} presenze)`);
}

/** Quote di vittoria dei kart, per cilindrata e in tutto. */
function balanceTable(results) {
  const order = KARTS.map((k) => k.id), row = (rs) => shares(rs, (o) => o.body).sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  console.log('\nEQUILIBRIO DEI KART: vittorie su quelle attese (tra parentesi il piazzamento medio, atteso 6,5)');
  for (const [set, all] of Map.groupBy(results, (r) => r.set)) for (const [name, rs] of [...[...Map.groupBy(all, (r) => r.cc)].map(([cc, rs]) => [`${cc}cc`, rs]), ['insieme', all]]) {
    const list = row(rs);
    console.log(`${set}, ${name}, ${rs.length} gare: `.padEnd(34), list.map((s) => `${s.key} ${s.ratio.toFixed(2)} (${s.place.toFixed(1)})`).join('  '));
    for (const s of list) check(s.ratio >= 0.85 && s.ratio <= 1.15, `${set}, ${name}: ${s.key} vince ${s.ratio.toFixed(2)} volte l'atteso`);
  }
}

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v = 'si'] = a.replace(/^--/, '').split('='); return [k, v]; }));
  const seeds = Number(args.semi ?? 6), classes = (args.cc ?? '50,100,150,200,specchio').split(','), workers = Number(args.processi ?? Math.max(1, availableParallelism() - 4));
  const wanted = args.piste?.split(','), tracks = TRACKS.map((t) => t.id).filter((id) => !wanted || wanted.includes(id)), arenas = ARENAS.map((t) => t.id).filter((id) => !wanted || wanted.includes(id));
  const jobs = [];
  for (const cls of classes) for (const track of tracks) for (let s = 1; s <= seeds; s++) {
    const mirror = cls === 'specchio', cc = mirror ? 150 : Number(cls), fixed = Number(args.bravura);
    jobs.push({ kind: 'gara', track, cc, mirror, seed: s * 101 + cc, skill: Number.isFinite(fixed) ? fixed : CLASS_SKILL[cc], items: args.oggetti !== 'no' });
  }
  if (args.equilibrio) {
    jobs.length = 0;
    const free = FREE_KARTS.map((k) => k.id), sets = [['di tutti', [...free, ...free]]];
    if (KARTS.length > free.length) sets.push(['tutti e dodici', KARTS.map((k) => k.id)]);
    for (const [set, bodies] of sets) for (const cc of [100, 150]) for (let i = 0; i < Number(args.equilibrio); i++) jobs.push({ kind: 'equilibrio', set, bodies: bodies.slice(0, 12), track: tracks[i % tracks.length], cc, seed: 20000 + i, skill: CLASS_SKILL[cc], quick: true });
  } else if (args.battaglie !== 'no') for (const track of arenas) for (const n of [4, 8, 12]) for (let s = 1; s <= seeds * 2; s++) jobs.push({ kind: 'battaglia', battle: true, track, cc: 100, seed: s * 37 + n, skill: 0.6, n });
  for (let i = 0; i < Number(args.equilibrio ? 0 : args.vittorie ?? 0); i++) jobs.push({ kind: 'vittorie', track: tracks[i % tracks.length], cc: 150, seed: 5000 + i, skill: Number(args.bravura) || 0.7, same: true });
  const t0 = performance.now(), results = await runAll(jobs, workers), by = (kind) => results.filter((r) => r.kind === kind);
  const order = new Map(jobs.map((j, i) => [`${j.kind}${j.track}${j.cc}${j.mirror}${j.seed}${j.n}`, i]));
  results.sort((a, b) => (order.get(`${a.kind}${a.track}${a.cc}${a.mirror}${a.seed}${a.battle ? a.n : undefined}`) ?? 0) - (order.get(`${b.kind}${b.track}${b.cc}${b.mirror}${b.seed}${b.battle ? b.n : undefined}`) ?? 0));
  if (by('gara').length) { raceTable(by('gara')); itemTable('OGGETTI in gara', by('gara')); }
  if (by('battaglia').length) { battleTable(by('battaglia')); itemTable('OGGETTI in battaglia', by('battaglia')); }
  if (by('vittorie').length) winTable(by('vittorie'));
  if (by('equilibrio').length) balanceTable(by('equilibrio'));
  if (args.json) writeFileSync(args.json, JSON.stringify(results));
  console.log(`\n${results.length} simulazioni in ${f1((performance.now() - t0) / 1000)} s`);
  console.log(problems.length ? `NON BUONO:\n- ${problems.join('\n- ')}` : 'BUONO: tutte le condizioni sono rispettate.');
  process.exitCode = problems.length ? 1 : 0;
}
if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await main();
