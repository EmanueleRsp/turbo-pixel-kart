// Duelli coi rivali contro persone simulate: quante volte si vince, di quanto, che cosa ferma chi perde.
// uso: node tools/duelli.mjs [--semi=30] [--da=1] [--rivali=id,id,…] [--livelli=principiante,medio,bravo] [--cc=200]
//                            [--rivincita] [--sconfitte=0] [--processi=4]
//                            [--spinta=0.03] [--stacco=900] [--furia=0.2]: al posto di ciò che dice `strengthOf`, per tarare
// Senza --cc ogni livello usa la sua: principiante a 50cc, medio a 100cc, bravo ed esperto a 150cc. Con --sconfitte=N il rivale è quello che si trova dopo N sconfitte di fila.
// `lontano`: parte di gara col rivale fuori tiro, davanti o dietro. `vuoto`: il tratto più lungo senza una mossa annunciata. `aperte`: gare ancora da decidere all'inizio
// dell'ultima parte. `beffe`: gare perse stando davanti lì, senza più colpi del rivale; di solito è un ostacolo della pista. `catene`: colpi a meno di 2 secondi l'uno dall'altro.
// Le gare e tutte le altre prove del Giro si misurano con tools/giro-sim.mjs.
// Esce con 1 se le vittorie sono troppo lontane da GOAL, se il distacco mediano è di 4 secondi o più, se c'è anche una sola catena, o se il rivale sparisce: fuori tiro o in
// silenzio troppo a lungo (AWAY, HUSH).
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { CHARACTERS, FINAL_RIVAL, FREE_KARTS, PHASE, RIVALS, TICK } from '../shared/constants.js';
import { Rng } from '../shared/math.js';
import { createRace } from '../shared/sim/race.js';
import { SPRINT } from '../shared/sim/duel/index.js';
import { duelConfig, strengthOf } from '../shared/sim/duel/setup.js';
import { giroClass } from '../shared/giro/events.js';
import { createDriver } from './drivers.mjs';

const OWN_CC = { principiante: 50, medio: 100, bravo: 150, esperto: 150 };
/** Vittorie attese al primo tentativo, per cilindrata e persona: i quattro rivali nell'ordine di RIVALS, poi il finale nella rivincita. Chi gioca bene a 150cc e 200cc vince circa una volta su due. */
const GOAL = {
  50: { principiante: [0.62, 0.72, 0.72, 0.6, 0.52] },
  100: { medio: [0.3, 0.25, 0.25, 0.2, 0.15], bravo: [0.55, 0.65, 0.65, 0.48, 0.4] },
  150: { bravo: [0.55, 0.55, 0.55, 0.43, 0.4] },
  200: { bravo: [0.55, 0.5, 0.45, 0.45, 0.42] },
};
// Oltre REACH unità il rivale non attacca; entro OPEN, all'inizio dell'ultima parte, è ancora tutto da decidere. AWAY e HUSH sono parti di gara.
const REACH = 900, OPEN = 500, AWAY = 0.5, HUSH = 0.35;
/** Lo scarto che il caso può dare su `n` gare, più un po' di margine: di qua e di là da GOAL. */
const slack = (goal, n) => 0.05 + 2.2 * Math.sqrt((goal * (1 - goal)) / n);
const person = (rng) => ({ id: 'g', name: 'Persona', char: rng.pick(CHARACTERS).id, body: rng.pick(FREE_KARTS).id, bot: false });

/** Secondi tra i due arrivi: la gara si chiude al primo, ma i kart corrono ancora e si aspetta il secondo. */
function gapOf(race, a, b) {
  const goal = race.config.laps * race.track.lapUnit, done = [0, 0], ks = [a, b];
  return { watch() { ks.forEach((k, i) => { if (!done[i] && k.finished) done[i] = race.tick; else if (!done[i] && race.isOver() && k.prog >= goal - 8) done[i] = race.tick; }); return done[0] && done[1] ? (done[1] - done[0]) / TICK : null; } };
}

export function duel({ rival: id, level, seed, rematch, cc, push, hold, fury, losses }) {
  const who = giroClass(cc), rng = new Rng(seed * 7919 + 13);
  const race = createRace(duelConfig({ rival: id, level: rematch ? 2 : 1, cc, skill: rematch ? who.rematch : who.rival, players: [person(rng)], seed: seed * 104729, ...strengthOf({ rival: id, level: rematch ? 2 : 1, cc, losses }), ...(push !== null && { push }), ...(hold !== null && { hold }), ...(fury !== null && { fury }) }));
  const me = race.karts.findIndex((k) => !k.duel), foe = race.karts.findIndex((k) => k.duel), drive = createDriver(level, race, me, seed), gap = gapOf(race, race.karts[me], race.karts[foe]);
  const out = { rival: id, level, hits: {}, taken: 0, chain: 0, moves: 0, swaps: 0, falls: 0, robbed: false, far: 0, still: 0, open: false, slams: 0 }, late = (race.config.laps - SPRINT) * race.track.lapUnit;
  let lead = 0, d = null, won = null, last = -Infinity, ahead = null, cued = race.goTick;
  for (let t = 0; t < 600 * TICK && d === null; t++) {
    drive(); race.step(); d = gap.watch();
    if (race.isOver()) { won ??= race.standings()[0] === me; continue; }
    for (const e of race.events) {
      if ((e.type === 'itemHit' || e.type === 'rivalHit') && e.k === me) {
        const n = e.by === foe ? e.item : 'altro'; out.hits[n] = (out.hits[n] || 0) + 1;
        if (n !== 'altro') { out.taken++; if (race.tick - last < 2 * TICK) out.chain++; last = race.tick; if (ahead !== null) ahead = false; }
      }
      if (e.type === 'rivalMove') out.moves++;
      if (e.type === 'rivalCue') cued = race.tick;
      if (e.type === 'fall' && e.k === me) out.falls++;
    }
    const by = race.karts[me].prog - race.karts[foe].prog, now = Math.sign(by);
    if (ahead === null && race.karts[me].prog > late) { ahead = by > 0; out.open = Math.abs(by) < OPEN; }
    if (race.phase === PHASE.RACING) { if (Math.abs(by) > REACH) out.far++; out.still = Math.max(out.still, race.tick - Math.max(cued, race.goTick)); }
    if (race.entities.some((e) => e.type === 'onda' && e.t === 1)) out.slams++;
    if (now && Math.abs(by) > 30) { if (lead && now !== lead) out.swaps++; lead = now; }
  }
  return { ...out, robbed: !won && ahead === true, won: !!won, gap: d ?? 30, secs: (race.tick - race.goTick) / TICK, far: out.far / (race.tick - race.goTick), still: out.still / TICK };
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(duel(job)));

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
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, pct = (n) => `${Math.round(n * 100)}%`.padStart(5), f1 = (v) => v.toFixed(1).padStart(6);

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v = 'si'] = a.replace(/^--/, '').split('='); return [k, v]; }));
  const rivals = (args.rivali ?? RIVALS.map((r) => r.id).join()).split(','), levels = (args.livelli ?? 'principiante,medio,bravo').split(','), seeds = Number(args.semi ?? 30), from = Number(args.da ?? 1);
  const jobs = [];
  for (const rival of rivals) for (const level of levels) for (let s = from; s < from + seeds; s++) jobs.push({ rival, level, seed: s, rematch: !!args.rivincita, cc: Number(args.cc ?? OWN_CC[level]), push: args.spinta ? Number(args.spinta) : null, hold: args.stacco ? Number(args.stacco) : null, fury: args.furia ? Number(args.furia) : null, losses: Number(args.sconfitte) || 0 });
  const all = await runAll(jobs, Number(args.processi ?? 4));
  let bad = 0;
  for (const level of levels) {
    console.log(`\n${level.toUpperCase()} (${args.cc ?? OWN_CC[level]}cc${args.rivincita ? ', rivincita' : ''})`);
    for (const rival of [...rivals, 'tutti']) {
      const rs = all.filter((r) => r.level === level && (rival === 'tutti' || r.rival === rival));
      const wins = mean(rs.map((r) => +r.won)), gap = median(rs.map((r) => Math.abs(r.gap))), hits = {};
      for (const r of rs) for (const id in r.hits) hits[id] = (hits[id] || 0) + r.hits[id] / rs.length;
      const at = RIVALS.findIndex((r) => r.id === rival), goal = Number(args.sconfitte) ? undefined : GOAL[args.cc ?? OWN_CC[level]]?.[level]?.[args.rivincita ? (rival === FINAL_RIVAL ? 4 : -1) : at];
      const ok = rival === 'tutti' || (gap < 4 && !rs.some((r) => r.chain) && mean(rs.map((r) => r.far)) < AWAY && mean(rs.map((r) => r.still / r.secs)) < HUSH && (goal === undefined || Math.abs(wins - goal) <= slack(goal, rs.length)));
      if (!ok) bad++;
      const avg = (key) => f1(mean(rs.map((r) => r[key]))), count = (test) => rs.filter(test).length;
      console.log(rival.padEnd(6), `vinti${pct(wins)}  distacco${f1(gap)} s  sorpassi${avg('swaps')}  mosse${avg('moves')}  lontano${pct(mean(rs.map((r) => r.far)))}  vuoto${avg('still')} s  aperte${pct(count((r) => r.open) / rs.length)}`
        + `${args.rivincita && rival === FINAL_RIVAL ? `  senza tonfo ${count((r) => !r.slams)}` : ''}  beffe ${count((r) => r.robbed)}  catene ${rs.reduce((n, r) => n + r.chain, 0)}  cadute${avg('falls')}  durata${avg('secs')} s`
        + `  subiti${avg('taken')} (max ${Math.max(...rs.map((r) => r.taken))}, oltre 7 in ${count((r) => r.taken > 7)}): ${Object.entries(hits).map(([id, n]) => `${id} ${n.toFixed(1)}`).join(', ')}${ok ? '' : '   <- fuori misura'}`);
    }
  }
  console.log(bad ? `\nNON BUONO: ${bad} casi fuori misura.` : '\nBUONO: duelli aperti a ogni livello.');
  process.exitCode = bad ? 1 : 0;
}
if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await main();
