// Mischia: quante botte si prendono nel gruppo, e quanto sono a catena.
// uso: node tools/brawl.mjs [--kart=12] [--cc=150] [--bravura=0.88|facile|normale|difficile|mista] [--semi=6] [--piste=prato,neon] [--persona=mezzo|davanti]
//                           [--oggetti=no] [--da=1] [--processi=2] [--dettagli]
// --persona aggiunge un guidatore non bot: «davanti» guida al massimo e scappa, «mezzo» alza il gas per restare in mezzo al gruppo.
// --bravura: un numero uguale per tutti, un livello dei menu con la sua griglia, «mista» quattro livelli da principiante a maestro, con le quote di vittoria.
// --da: il primo seme. --dettagli: da che cosa vengono i colpi, se i bot usano le armi e dopo quanto, quanto è mossa la gara.
// Guai = colpi, cadute e urti forti; un guaio è a catena se arriva entro 5 s dal precedente dello stesso kart.
// Obiettivi con 12 kart Difficili a 150cc: circa 4 colpi (da 3,5 a 4,5: meno non è meglio), urti forti non oltre 5, catena sotto il 30%,
// distacco finale non oltre il 15% in più di quello senza tregua (12,9 s). Valgono sulla media di tutte le piste (da sole,
// quelle piene di ostacoli danno mezzo colpo in più). Sei semi danno un'idea; per decidere ne servono una ventina.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { CHARACTERS, FREE_KARTS, TICK, TRACKS } from '../shared/constants.js';
import { Rng } from '../shared/math.js';
import { initBot, thinkBot } from '../shared/sim/ai.js';
import { createRace } from '../shared/sim/race.js';
import { NET_SKILLS } from '../shared/net/protocol.js';
import { watchWeapons } from './weapon-watch.mjs';

const LEVELS = [0.3, 0.55, 0.8, 0.95], CHAIN = 5 * TICK, STRONG = 0.35, SAME_BUMP = 30, SPREAD_MAX = 12.9 * 1.15;

function skills(kind, n, seed) {
  if (kind === 'mista') return Array.from({ length: n }, (_, i) => LEVELS[(i + seed) % LEVELS.length]);
  const base = NET_SKILLS.find((s) => s.id === kind)?.value;
  if (!base) return Array(n).fill(Number(kind));
  const rng = new Rng(seed * 7919 + 13);
  return Array.from({ length: n }, (_, i) => Math.max(0.05, Math.min(1, base + (i < 2 ? 0.1 : rng.range(-0.16, 0.06)))));
}

function run({ track, seed, n, cc, skill, person, items }) {
  const level = skills(skill, n, seed), me = person ? 5 % n : -1;
  const race = createRace({
    trackId: track, mode: 'race', cc, laps: 3, seed, items,
    players: level.map((s, i) => ({ id: `k${i}`, name: 'Prova', char: CHARACTERS[(i * 5 + seed) % CHARACTERS.length].id, body: FREE_KARTS[(i + seed) % FREE_KARTS.length].id, bot: i !== me, skill: s })),
  });
  if (me >= 0) initBot(race, race.karts[me]);
  const rows = race.karts.map((k) => ({ skill: k.skill, me: k.idx === me, hits: 0, bumps: 0, strong: 0, falls: 0, boxes: 0, still: 0, ticks: 0, troubles: [], from: {}, last: -99 }));
  const weapons = watchWeapons(race), order = race.karts.map((k) => ({ rank: k.rank, seen: k.rank, t: 0 }));
  let passes = 0, leads = 0;
  while (!race.isOver() && race.tick < 400 * TICK) {
    const k = race.karts[me];
    if (k && !k.finished) {
      const cmd = thinkBot(race, k), field = race.karts.filter((o) => o !== k).map((o) => o.prog).sort((a, b) => a - b);
      if (person === 'mezzo' && race.phase === 'racing' && k.prog > field[field.length >> 1] + 40) cmd.accel = race.tick % 3 === 0;
      race.setInput(me, cmd);
    }
    race.step();
    weapons.step();
    for (const e of race.events) {
      if (e.type === 'bump') {
        for (const i of [e.k, e.k2]) {
          const r = rows[i];
          if (!r || race.karts[i].finished || race.tick - r.last <= SAME_BUMP) continue;
          r.last = race.tick; r.bumps++;
          if (e.pow > STRONG) { r.strong++; r.troubles.push(race.tick); }
        }
        continue;
      }
      const r = rows[e.k];
      if (!r || race.karts[e.k].finished) continue;
      if (e.type === 'itemHit') { r.hits++; r.troubles.push(race.tick); const by = e.item ?? 'schiacciato'; r.from[by] = (r.from[by] || 0) + 1; }
      else if (e.type === 'fall') { r.falls++; r.troubles.push(race.tick); }
      else if (e.type === 'boxHit') r.boxes++;
    }
    if (race.phase === 'racing') for (const o of race.karts) if (!o.finished) {
      rows[o.idx].ticks++; if (o.spinT > 0 || o.respawnT > 0) rows[o.idx].still++;
      // Un sorpasso conta se il posto si tiene un secondo; la confusione del via no.
      const p = order[o.idx];
      if (p.seen !== o.rank) { p.seen = o.rank; p.t = 0; } else if (++p.t === TICK) {
        if (o.rank < p.rank && race.tick - race.goTick > 8 * TICK) { passes += p.rank - o.rank; if (o.rank === 1) leads++; }
        p.rank = o.rank;
      }
    }
  }
  // Chi non ha tagliato il traguardo prima della bandiera si stima dalla sua media.
  const now = race.tick - race.goTick, goal = race.track.length * 3;
  const times = race.karts.map((k) => (k.finished ? k.finishTick - race.goTick : (now * goal) / Math.max(1, k.prog)) / TICK).sort((a, b) => a - b);
  rows.forEach((r, i) => { r.rank = race.karts[i].rank; });
  return { rows, spread: times[n - 1] - times[0], median: times[n >> 1], weapons: weapons.done(), passes, leads };
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(run(job)));
else {
  const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? 'sì']));
  const n = Number(arg.kart ?? 12), cc = Number(arg.cc ?? 150), skill = arg.bravura ?? '0.88', seeds = Number(arg.semi ?? 6);
  const jobs = (arg.piste?.split(',') ?? TRACKS.map((t) => t.id))
    .flatMap((track) => Array.from({ length: seeds }, (_, i) => ({ track, seed: i + Number(arg.da ?? 1), n, cc, skill, person: arg.persona, items: arg.oggetti !== 'no' })));
  const out = await new Promise((resolve, reject) => {
    const got = [], left = [...jobs];
    let live = 0;
    for (let w = 0; w < Math.min(Number(arg.processi ?? 2), jobs.length); w++) {
      const worker = new Worker(fileURLToPath(import.meta.url)), next = () => { if (left.length) worker.postMessage(left.shift()); else worker.terminate().then(() => { if (!--live) resolve(got); }); };
      live++;
      worker.on('message', (r) => { got.push(r); next(); }); worker.on('error', reject);
      next();
    }
  });
  const rows = out.flatMap((r) => r.rows), mean = (list, f) => list.reduce((s, r) => s + f(r), 0) / list.length;
  console.log(`${n} kart, ${cc}cc, bravura ${skill}, ${jobs.length} gare: tempo mediano ${mean(out, (r) => r.median).toFixed(1)} s, distacco finale ${mean(out, (r) => r.spread).toFixed(1)} s`);
  const measure = (name, list) => {
    if (!list.length) return null;
    const gaps = list.flatMap((r) => r.troubles.slice(1).map((t, i) => t - r.troubles[i])), m = {
      hits: mean(list, (r) => r.hits), strong: mean(list, (r) => r.strong), still: mean(list, (r) => (100 * r.still) / r.ticks), chain: (100 * gaps.filter((g) => g < CHAIN).length) / (gaps.length || 1),
    };
    console.log(`${name}: posto ${mean(list, (r) => r.rank).toFixed(1)}, colpi ${m.hits.toFixed(2)}, urti ${mean(list, (r) => r.bumps).toFixed(1)} di cui forti ${m.strong.toFixed(1)}, a catena ${m.chain.toFixed(0)}%, fermo ${m.still.toFixed(1)}%, cadute ${mean(list, (r) => r.falls).toFixed(2)}, scatole ${mean(list, (r) => r.boxes).toFixed(1)}`);
    return m;
  };
  const pack = measure('gruppo ', rows.filter((r) => !r.me));
  measure('persona', rows.filter((r) => r.me));
  if (skill === 'mista') console.log(`vittorie rispetto all'attesa: ${LEVELS.map((s) => { const l = rows.filter((r) => r.skill === s); return `bravura ${s} ${(n * mean(l, (r) => (r.rank === 1 ? 1 : 0))).toFixed(2)} (posto ${mean(l, (r) => r.rank).toFixed(1)})`; }).join(', ')}`);
  if (arg.dettagli) {
    const from = {};
    for (const r of rows) for (const id in r.from) from[id] = (from[id] || 0) + r.from[id] / rows.length;
    console.log(`colpi per causa: ${Object.entries(from).sort((a, b) => b[1] - a[1]).map(([id, v]) => `${id} ${v.toFixed(2)}`).join(', ')}`);
    const used = out.flatMap((r) => r.weapons.used).sort((a, b) => a - b), lost = out.reduce((s, r) => s + r.weapons.lost, 0), left = out.reduce((s, r) => s + r.weapons.left, 0), at = (f) => (used[Math.floor(used.length * f)] / TICK).toFixed(1);
    if (used.length) console.log(`armi dei bot: usate ${((100 * used.length) / (used.length + lost + left)).toFixed(0)}%, metà entro ${at(0.5)} s e tre su quattro entro ${at(0.75)} s; altre ${lost} parate o perse, ${left} in mano all'arrivo`);
    console.log(`sorpassi a gara ${mean(out, (r) => r.passes).toFixed(0)}, cambi di primo ${mean(out, (r) => r.leads).toFixed(1)}`);
  }
  if (n === 12 && cc === 150 && skill === '0.88' && arg.oggetti !== 'no') {
    const ok = pack.hits >= 3.5 && pack.hits <= 4.5 && pack.strong <= 5 && pack.chain < 30 && mean(out, (r) => r.spread) <= SPREAD_MAX;
    console.log(ok ? 'BUONA: dentro gli obiettivi' : 'NON BUONA: fuori dagli obiettivi');
    process.exitCode = ok ? 0 : 1;
  }
}
