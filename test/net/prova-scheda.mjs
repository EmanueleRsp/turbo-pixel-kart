// Il passaporto degli altri in una stanza vera: due browser e un client finto. Titoli, scheda, chi non ha un passaporto, togliere una persona,
// classifica tra le gare di coppa e «Tra voi due» dopo averla corsa. uso: node test/net/prova-scheda.mjs [cartella-schermate]
import { TERZO, IO, PILOTI } from '../own.js';
import './browser-paths.js';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from '../../tools/shot.mjs';
import { createGameServer } from '../../server/app.js';
import { createRace } from '../../shared/sim/race.js';
import { initBot, thinkBot } from '../../shared/sim/ai.js';
import { createTestClient, stopAll } from './client.js';

const root = fileURLToPath(new URL('../../', import.meta.url)), out = process.argv[2] || `${root}.shots/scheda`, port = Number(process.env.PORTA) || 4334, problems = [];
mkdirSync(out, { recursive: true });
const app = createGameServer({ root, sim: { createRace }, log: () => {} }); await app.listen(port, '127.0.0.1');
const browser = await launch();

/** Un browser con un account che ha già compiuto le prime `feats` imprese. */
async function user(name, char, feats) {
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  page.on('pageerror', (e) => problems.push(`${name}: ${e.stack}`)); page.on('console', (m) => { if (m.type() === 'error') problems.push(`${name}: ${m.text()}`); });
  await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => globalThis.tpk?.screen === 'title', null, { timeout: 60000 });
  await page.evaluate(async ([n, c, k]) => {
    const { save } = tpk.app, { FEATS } = await import('/shared/progress/feats.js'); save.rename(save.active.code, n);
    save.update(save.active.code, (a) => ({ feats: Object.fromEntries(FEATS.slice(0, k).map((f) => [f.id, true])), title: FEATS[k - 1].id, medals: { prato: 4, neon: 2 }, stats: { ...a.stats, races: 120, wins: 31, lanRaces: 33, lanWins: 8 } }));
    Object.assign(save.profile.picks[0], { char: c, body: 'bolla' }); save.persist(); tpk.app.go('lobby');
  }, [name, char, feats]);
  await page.waitForFunction(() => tpk.screen === 'lobby' && tpk.current.room, null, { timeout: 30000 }); await page.waitForTimeout(900);
  return {
    ev: (f, a) => page.evaluate(f, a), wait: (ms) => page.waitForTimeout(ms), until: (f) => page.waitForFunction(f, null, { timeout: 60000 }), shot: (n) => page.screenshot({ path: `${out}/${n}.png` }),
    async key(...codes) { for (const c of codes) { await page.keyboard.press(c, { delay: 50 }); await page.waitForTimeout(160); } },
  };
}

try {
  const a = await user('Lia', IO, 9), b = await user('Bruno', PILOTI[2], 5); await createTestClient(port, { name: 'Ada', char: TERZO }).join(); await a.wait(700);
  const members = () => a.ev(() => tpk.current.room.members.map((m) => [m.name, m.title]));
  assert.deepEqual(await members(), [['Lia', 'padrone'], ['Bruno', 'fulmine'], ['Ada', '']]); await a.shot('1-stanza');
  await a.key('ArrowUp', 'ArrowRight', 'Enter'); await a.wait(600); await a.shot('2-la-mia');
  await a.key('Escape', 'ArrowRight', 'Enter'); await a.wait(600); await a.shot('3-di-un-altro');
  await a.key('Escape', 'ArrowRight', 'Enter'); await a.wait(600); await a.shot('4-senza-passaporto');
  await a.key('ArrowLeft', 'Enter'); await a.wait(400); await a.shot('5-togliere'); await a.key('ArrowLeft', 'Enter'); await a.wait(700);
  assert.deepEqual((await members()).map((m) => m[0]), ['Lia', 'Bruno']);

  // Una coppa: la prima gara si corre sul server, coi comandi di una persona: una gara guidata dal computer non conterebbe.
  await a.ev(() => { const c = tpk.current.connection; c.send({ t: 'settings', s: { mode: 'coppa', cc: '150' } }); c.send({ t: 'start', force: true }); });
  for (const p of [a, b]) await p.until(() => tpk.screen === 'race' && tpk.current.state === 'run');
  const { race, tally } = app.room.match, people = race.karts.filter((k) => !k.bot); people.forEach((k) => initBot(race, k));
  for (let n = 0; n < 60 * 240 && !race.isOver(); n++) { for (const k of people) if (!k.finished) race.setInput(k.idx, thinkBot(race, k)); race.step(); tally.step(); }
  await a.until(() => tpk.current.state === 'results' || tpk.screen !== 'race'); await a.wait(2500); await a.shot('6-arrivo');
  for (let i = 0; i < 12 && (await a.ev(() => tpk.screen)) === 'race'; i++) { await a.key('Enter'); await a.wait(900); }
  await a.shot('7-classifica');
  await a.key('ArrowUp', 'Enter'); await a.wait(600); await a.shot('8-tra-le-gare'); await a.key('Escape', 'ArrowUp', 'Enter'); await a.wait(600); await a.shot('9-tra-le-gare');
  const duels = await a.ev(() => Object.values(tpk.app.save.active.stats.duels)); assert.equal(duels.length, 1); assert.equal(duels[0].name, 'Bruno'); assert.equal(duels[0].w + duels[0].l, 1);
  assert.deepEqual(problems, []);
  console.log(`Passaporto degli altri: riuscita. Schermate in ${out}`);
} catch (e) { console.error('Passaporto degli altri: fallita.', e.stack, problems.slice(0, 4)); process.exitCode = 1; }
stopAll(); await browser.close(); await app.close(); process.exit();
