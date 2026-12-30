// Medaglie a tempo e fantasmi del maestro: tutto da guidatori simulati, niente scritto a mano.
// uso: node tools/medals.mjs [--scrivi] [--semi=18] [--piste=prato,neon] [--processi=6]
// Bronzo e argento sono il tempo tipico di un avversario Normale e di uno Difficile che corrono da soli. Il maestro è la prova
// tipica, non quella fortunata, di un guidatore senza errori che va veloce quanto una persona: ciò che fa lui lo può fare
// chiunque. L'oro sta a metà strada tra l'argento e il maestro.
// Si rilancia con --scrivi quando cambiano guida, kart o piste: rifà shared/data/medals.js e client/data/maestro/.
import '../test/menu/loader.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { FREE_KARTS, MEDALS, MEDAL_CC, MODE, PHASE, TICK, TRACKS, PLAIN_CHAR } from '../shared/constants.js';
import { createRace } from '../shared/sim/race.js';
import { initBot, thinkBot } from '../shared/sim/ai.js';
import { Rng } from '../shared/math.js';
const { createRecorder } = await import('../client/game/ghost.js');

const LEVELS = [0.6, 0.88], MASTER = 1;          // bravura di Normali e Difficili nei menu; l'ultima è il maestro
const CHAR = PLAIN_CHAR;                         // c'è in tutti e due i giochi, con le stesse statistiche: medie
const LIMIT = 300 * TICK;

/** Una prova a tempo intera. Il seme della gara è quello del gioco: la pista si comporta come per chi gioca. A cambiare è chi guida. */
function run({ track, skill, seed, body, pack = false }) {
  const master = skill === MASTER, player = { id: 'g1', name: 'Maestro', char: CHAR, body, bot: !master, skill };
  const race = createRace({ trackId: track, mode: MODE.TRIAL, cc: MEDAL_CC, seed: 1, items: false, players: [player] }), [k] = race.karts, rec = pack ? createRecorder() : null;
  race.rng = new Rng(seed * 7919 + 13);
  initBot(race, k);
  for (let t = 0; t < LIMIT && !k.finished; t++) {
    // Il maestro usa i comandi di una persona, senza il freno sull'andatura che hanno gli avversari.
    if (master) race.setInput(0, thinkBot(race, k));
    race.step();
    if (race.phase !== PHASE.COUNTDOWN) rec?.sample(k, race.tick - race.goTick);
  }
  const ticks = k.finished ? k.finishTick - race.goTick : null;
  return { track, skill, seed, body, ticks, ...(pack ? { ghost: rec.pack({ char: CHAR, body, total: ticks }) } : {}) };
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(run(job)));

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
const clock = (t) => `${Math.floor(t / TICK / 60)}:${(t / TICK % 60).toFixed(2).padStart(5, '0')}`;

async function main() {
  const opt = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), seeds = Number(opt.semi) || 18;
  const tracks = opt.piste ? opt.piste.split(',') : TRACKS.map((t) => t.id), jobs = [];
  for (const track of tracks) for (const skill of [...LEVELS, MASTER]) for (let seed = 1; seed <= seeds; seed++) jobs.push({ track, skill, seed, body: FREE_KARTS[seed % FREE_KARTS.length].id });
  const runs = await runAll(jobs, Number(opt.processi) || 6), table = {}, bad = [];
  for (const track of tracks) {
    const of = (skill) => runs.filter((r) => r.track === track && r.skill === skill && r.ticks).sort((a, b) => a.ticks - b.ticks || a.seed - b.seed);
    const mid = (list) => list[(list.length - 1) >> 1], [bronze, silver] = LEVELS.map((s) => mid(of(s))?.ticks), masters = of(MASTER), best = mid(masters);
    const row = [bronze, silver, Math.round((silver + best?.ticks) / 2), best?.ticks];
    if (row.some((t, i) => !t || (i && t >= row[i - 1]))) bad.push(track);
    table[track] = row;
    console.log(track.padEnd(9), row.map((t) => clock(t || 0)).join('  '), `  maestro: ${best?.body}, da ${clock(masters[0]?.ticks || 0)} a ${clock(masters.at(-1)?.ticks || 0)}, arrivati ${masters.length}/${seeds}`);
    if ('scrivi' in opt) {
      const { ghost } = run({ ...best, pack: true }), dir = new URL('../client/data/maestro/', import.meta.url);
      if (ghost.total !== best.ticks) throw new Error(`${track}: la prova rifatta dà un altro tempo`);
      mkdirSync(dir, { recursive: true }); writeFileSync(new URL(`${track}.json`, dir), `${JSON.stringify(ghost)}\n`);
    }
  }
  if (bad.length) { console.error(`NON BUONA: soglie mancanti o fuori ordine su ${bad.join(', ')}`); process.exitCode = 1; return; }
  if (!('scrivi' in opt)) { console.log('BUONA. Per salvarle: --scrivi'); return; }
  const lines = Object.entries(table).map(([id, row]) => `  ${id}: [${row.join(', ')}],`);
  mkdirSync(new URL('../shared/data/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../shared/data/medals.js', import.meta.url), `// Generato da tools/medals.mjs: non si scrive a mano. Tempi in tick di tre giri a ${MEDAL_CC}cc: ${MEDALS.join(', ')}.\nexport const MEDAL_TIMES = Object.freeze({\n${lines.join('\n')}\n});\n`);
  console.log('Scritti shared/data/medals.js e client/data/maestro/');
}
if (isMainThread) await main();
