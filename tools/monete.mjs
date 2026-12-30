// Quante monete rende una gara su ogni pista: gare intere di guidatori simulati, contate come le conta il gioco (tally e raceCoins).
// uso: node tools/monete.mjs [--semi=4] [--piste=prato,neon] [--cc=100,150] [--bravura=0.25,0.6,0.88] [--processi=N]
// Il guidatore misurato parte ultimo contro undici avversari della bravura dei menu; `da solo` è la stessa pista vuota.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CHARACTERS, COIN_PAY, FREE_KARTS, MODE, TICK, TRACKS } from '../shared/constants.js';
import { Rng } from '../shared/math.js';
import { createRace } from '../shared/sim/race.js';
import { createTally } from '../shared/progress/tally.js';
import { raceCoins } from '../shared/progress/coins.js';

const FOES = { 50: 0.3, 100: 0.6, 150: 0.88, 200: 0.88 };

function measure({ track, cc, seed, skill, alone }) {
  const rng = new Rng(seed * 7919 + 13), one = (i, s) => ({ id: `b${i}`, name: `Bot ${i}`, char: rng.pick(CHARACTERS).id, body: rng.pick(FREE_KARTS).id, bot: true, skill: Math.max(0.05, Math.min(1, s)) });
  const foes = alone ? [] : Array.from({ length: 11 }, (_, i) => one(i, FOES[cc] + (i < 2 ? 0.1 : rng.range(-0.16, 0.06)))), players = [...foes, one(11, skill)], me = players.length - 1;
  const race = createRace({ trackId: track, mode: alone ? MODE.TRIAL : MODE.RACE, cc, seed, items: !alone, players }), tally = createTally(race);
  for (let t = 0; !race.isOver() && !race.karts[me].finished && t < 420 * TICK; t++) { race.step(); tally.step(); }
  // Il conto si chiude quando arriva lui, come sullo schermo di chi gioca.
  const o = { ...tally.outcome({ id: 'x', kind: 'solo' }), complete: true }, row = o.rows.find((r) => r.idx === me), pay = raceCoins(o, me);
  return { track, cc, skill, alone, raw: row.coins, rank: row.rank, finished: row.finished, seconds: (race.tick - race.goTick) / TICK, ...pay };
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(measure(job)));

function runAll(jobs, workers) {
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
const mean = (list, key) => list.reduce((s, r) => s + r[key], 0) / list.length, f1 = (v) => v.toFixed(1), pad = (v, n) => String(v).padStart(n);

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v = 'si'] = a.replace(/^--/, '').split('='); return [k, v]; }));
  const list = (v, dflt) => (v ?? dflt).split(',').map(Number), seeds = Number(args.semi ?? 4), wanted = args.piste?.split(',');
  const jobs = [];
  for (const { id: track } of TRACKS) if (!wanted || wanted.includes(track)) for (const cc of list(args.cc, '100,150')) for (const skill of list(args.bravura, '0.25,0.6,0.88')) for (let s = 1; s <= seeds; s++) {
    jobs.push({ track, cc, skill, seed: s * 101 + cc, alone: false }); if (s === 1) jobs.push({ track, cc, skill, seed: s * 101 + cc, alone: true });
  }
  const all = await runAll(jobs, Number(args.processi ?? Math.max(1, availableParallelism() - 4))), races = all.filter((r) => !r.alone), empty = all.filter((r) => r.alone);
  const line = (name, rs) => console.log(name.padEnd(22), pad(f1(mean(rs, 'raw')), 9), pad(f1(mean(rs, 'picked')), 9), pad(f1(mean(rs, 'rank')), 7), pad(f1(mean(rs, 'place')), 7), pad(f1(mean(rs, 'total')), 8), pad(f1((mean(rs, 'total') * 60) / mean(rs, 'seconds')), 9), pad(`${Math.min(...rs.map((r) => r.total))}-${Math.max(...rs.map((r) => r.total))}`, 8));
  console.log(`${'MONETE A GARA'.padEnd(22)}   in pista  contate  posto  premio  totale  al minuto  min-max`);
  for (const [track, rs] of Map.groupBy(races.sort((a, b) => jobs.findIndex((j) => j.track === a.track) - jobs.findIndex((j) => j.track === b.track)), (r) => r.track)) line(track, rs);
  for (const [key, rs] of Map.groupBy(races.sort((a, b) => a.cc - b.cc || a.skill - b.skill), (r) => `${r.cc}cc bravura ${r.skill}`)) line(key, rs);
  line('tutte', races); line('da solo', empty);
  const bad = all.filter((r) => !r.finished).length, half = mean(empty, 'total') < mean(races, 'total') / 2;
  console.log(`\n${races.length} gare e ${empty.length} prove a pista vuota. Non arrivati: ${bad}. Tetto di ${COIN_PAY.cap} raggiunto nel ${Math.round((races.filter((r) => r.raw >= COIN_PAY.cap).length / races.length) * 100)}% delle gare.`);
  console.log(half && !bad ? 'BUONO: una pista vuota rende meno della metà di una gara.' : 'NON BUONO: guidatori non arrivati, o una pista vuota rende troppo.');
  process.exitCode = half && !bad ? 0 : 1;
}
if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await main();
