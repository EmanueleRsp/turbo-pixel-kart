// Shiny e feste nel gioco vero: scritta prima del via, casella presa, ultima casella, e
// in stanza LAN con due pagine: scritta, gara vinta sul serio e premio che arriva dal server.
// uso: node test/menu/prova-shiny.mjs [cartella-schermate] [solo|lan]
import { PESANTE, PILOTI, SAVE_BASE, TERZO } from '../own.js';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';
import { launch } from '../../tools/shot.mjs';
import { createGameServer } from '../../server/app.js';
import { SHINY_TRACKS } from '../../shared/progress/shiny.js';
import { createRace } from '../../shared/sim/race.js';
import { initBot, thinkBot } from '../../shared/sim/ai.js';

const out = process.argv[2] || join(root, '.shots/shiny'), only = process.argv[3] || '', port = 4334;
const all = [...SHINY_TRACKS];
const save = { v: 1, options: { music: 0 }, profile: { cc: '150', skill: 'difficile', trackId: 'prato', bots: 7, laps: 3, picks: [{ char: PILOTI[6], body: 'classico' }, { char: PESANTE, body: 'carro' }, { char: PILOTI[4], body: 'moto' }, { char: TERZO, body: 'bolla' }] } };

/** Porta in fondo la gara guidando al posto della persona, con gli avversari frenati: la vittoria è vera, solo più facile. */
const win = (g) => g.page.evaluate(async () => {
  const { initBot, thinkBot } = await import('/shared/sim/ai.js');
  const s = tpk.current.session, r = s.race, me = r.karts[s.localIdxs[0]], step = r.step.bind(r); initBot(r, me);
  r.step = () => { if (!me.finished) r.setInput(me.idx, thinkBot(r, me)); step(); for (const k of r.karts) if (k !== me) { k.vx *= 0.985; k.vy *= 0.985; k.speed *= 0.985; } };
  let t = performance.now(); s.update(t); for (let n = 0; n < 6000 && !r.isOver(); n++) s.update((t += 100)); s.update(performance.now());
  return me.rank;
});
const single = async (g) => { await g.page.evaluate(() => { const { flow } = tpk.app; flow.mode = 'single'; flow.local = false; flow.launch(); }); await g.until('race:intro', 60000); await g.key('Enter'); await g.until('race:run'); };

if (only !== 'lan') await run('Shiny', { port, out, save }, async (g) => {
  const { page } = g, ev = (f, a) => page.evaluate(f, a), tiles = () => ev((who) => tpk.app.save.active.shiny[who] || [], PILOTI[6]);
  await g.begin(() => g.key('Enter'));
  await ev(() => { tpk.app.flow.mode = 'single'; tpk.app.flow.local = false; tpk.app.go('rules'); }); await g.until('rules'); await g.shot('01-regole-vale');
  await single(g); assert.equal(await win(g), 1); await g.until('race:results', 20000); await g.wait(1700); await g.shot('02-casella'); assert.deepEqual(await tiles(), ['prato']);
  await g.wait(3600); await g.shot('03-dopo'); await g.key('ArrowRight'); await g.wait(200);

  // L'ultima: si finisce col pilota acceso
  await ev(([who, list]) => tpk.app.save.update(tpk.app.save.active.code, () => ({ shiny: { [who]: list } })), [PILOTI[6], all.slice(1)]); await ev(() => tpk.app.go('main')); await g.until('main');
  await single(g); await win(g); await g.until('race:results', 20000); await g.wait(1300); await g.shot('04-tutte-prima'); await g.wait(800); await g.shot('05-tutte-svolta'); await g.wait(1500); await g.shot('06-tutte');
  assert.equal(await ev(() => tpk.app.save.riderAt(0).shiny), false); await g.key('Enter'); await g.wait(500); await g.shot('07-acceso'); assert.equal(await ev(() => tpk.app.save.riderAt(0).shiny), true);
  assert.equal(await g.at(), 'race:results', 'il tasto chiude la festa, non la tabella');
});

if (only !== 'solo') {
  const sim = { createRace(config) {
    const r = createRace(config), step = r.step.bind(r), people = r.karts.filter((k) => !k.bot), me = people.find((k) => config.players[k.idx].char === PILOTI[6]); for (const k of people) initBot(r, k);
    r.step = () => { for (const k of people) if (!k.finished) r.setInput(k.idx, thinkBot(r, k)); step(); for (const k of r.karts) if (k !== me) { k.vx *= 0.985; k.vy *= 0.985; k.speed *= 0.985; } }; return r;
  } };
  const game = createGameServer({ root, sim, log: () => {} }), at = await game.listen(Number(process.env.PORTA_LAN) || 4335, '127.0.0.1'), browser = await launch(), problems = [], pages = [];
  try {
    for (const [i, name] of ['Lia', 'Bea'].entries()) {
      const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage(); pages.push(page);
      page.on('pageerror', (e) => problems.push(e.stack || e.message));
      await page.addInitScript(([s, n, key]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ ...s, extra: { nomeLan: n } })); }, [{ ...save, profile: { ...save.profile, picks: [save.profile.picks[i], ...save.profile.picks] } }, name, `${SAVE_BASE}:v1`]);
      await page.goto(`http://127.0.0.1:${at}/`); await page.waitForFunction(() => globalThis.tpk?.screen === 'title', null, { timeout: 60000 });
      // Bea ha tutto addosso: lo si deve vedere dall'altra parte
      if (i) await page.evaluate(([who, list]) => tpk.app.save.update(tpk.app.save.active.code, (a) => ({ shiny: { [who]: list }, garage: { ...a.garage, owned: ['charm:ciambella', 'horn:verso', 'party:palloncini', 'hat:vichingo'], rarity: { [who]: 4 }, looks: { [who]: { shiny: true, rarity: 4, charm: 'ciambella', horn: 'verso', party: 'palloncini', hat: 'vichingo' } } } })), [PESANTE, all]);
      await page.evaluate(() => tpk.app.go('lobby', { link: { remote: null, pass: '' } })); await page.waitForFunction(() => tpk.screen === 'lobby' && tpk.current.room, null, { timeout: 20000 });
    }
    const [lia, bea] = pages, shot = (p, n) => p.screenshot({ path: join(out, `${n}.png`) });
    await lia.evaluate(() => tpk.current.connection.send({ t: 'settings', s: { track: 'prato', cc: 150, skill: 'difficile', fill: 8 } })); await lia.waitForTimeout(900); await shot(lia, '10-stanza-vale'); await shot(bea, '11-stanza-bea');
    await lia.evaluate(() => tpk.current.connection.send({ t: 'settings', s: { mode: 'coppa', cup: 'saetta' } })); await lia.waitForTimeout(500); await shot(lia, '12-stanza-coppa');
    await lia.evaluate(() => tpk.current.connection.send({ t: 'settings', s: { mode: 'gara', fill: 6 } })); await lia.waitForTimeout(500); await shot(lia, '13-stanza-non-vale');
    await lia.evaluate(() => { tpk.current.connection.send({ t: 'settings', s: { fill: 8 } }); tpk.current.connection.send({ t: 'start', force: true }); });
    for (const p of pages) await p.waitForFunction(() => tpk.screen === 'race' && tpk.current.state === 'run', null, { timeout: 60000 });
    await lia.waitForTimeout(3000); await shot(bea, '14-gara-bea'); await shot(lia, '14-gara-lia');
    await lia.waitForFunction(() => tpk.screen === 'race' && tpk.current.state === 'results', null, { timeout: 240000 }); await lia.waitForTimeout(1900); await shot(lia, '15-casella-dalla-rete');
    assert.deepEqual(await lia.evaluate((who) => tpk.app.save.active.shiny[who], PILOTI[6]), ['prato'], 'la casella arriva dal server');
    assert.deepEqual(problems, []); console.log('Shiny in LAN: riuscita');
  } catch (e) { console.error('Shiny in LAN: fallita.', e.stack, problems.slice(0, 4)); for (const [i, p] of pages.entries()) await p.screenshot({ path: join(out, `errore-${i}.png`) }).catch(() => {}); process.exitCode = 1; } finally { await browser.close(); await game.close(); }
}
