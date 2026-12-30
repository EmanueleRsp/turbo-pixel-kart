// Prova nel browser: battaglia a squadre da soli e in due, poi una serata intera fino al podio.
// uso: node test/menu/prova-serata.mjs [cartella-schermate]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { root, run } from './browser-kit.mjs';

const out = process.argv[2] || join(root, '.shots/menu/serata');
await run('Squadre e serata', { port: 4392, out }, async (g) => {
  const race = (fn) => g.page.evaluate(fn);
  await g.begin(() => g.key('Enter'));

  // Da soli: quattro contro quattro, dalla parte della Luna.
  await g.key('Enter'); await g.wait(500);
  for (let i = 0; i < 5; i++) await g.key('ArrowDown');
  await g.shot('01-menu'); await g.key('Enter'); await g.until('class'); await g.key('Enter');
  await g.until('driver'); await g.key('Enter', 'Enter', 'Enter'); await g.until('track');
  await g.key('ArrowDown', 'Enter'); await g.until('rules'); await g.shot('02-regole');
  await g.key('ArrowUp', 'ArrowRight'); await g.shot('03-regole-luna');
  await g.key('ArrowDown', 'Enter'); await g.until('race:run');
  assert.deepEqual(await race(() => { const r = tpk.current.session.race; return [r.karts.length, r.karts.filter((k) => k.team === 0).length, r.karts[tpk.current.session.localIdxs[0]].team]; }), [8, 4, 1]);
  await g.wait(1200); await g.shot('04-via'); await g.wait(4500); await g.shot('05-battaglia');
  await g.fast(25); await g.wait(300); await g.shot('06-battaglia-avanti');
  // Fuori: si segue un compagno.
  await race(() => { const { session: s } = tpk.current, k = s.race.karts[s.localIdxs[0]]; Object.assign(k, { balloons: 0, out: true, outTick: s.race.tick }); });
  await g.wait(3500); await g.shot('07-fuori');
  await g.fast(); await g.until('race:finish'); await g.wait(500); await g.shot('08-arrivo'); await g.key('Enter');
  await g.page.waitForFunction(() => ['replay', 'results'].includes(tpk.current.state)); if (await g.at() === 'race:replay') await g.key('Enter');
  await g.until('race:results'); await g.wait(1500); await g.shot('09-risultati');
  await g.key('ArrowRight', 'ArrowRight', 'Enter'); await g.until('main');

  // In due, uno per squadra.
  await g.page.evaluate(() => { tpk.app.save.profile.teamSize = 2; }); await g.key('ArrowDown', 'Enter'); await g.wait(500);
  for (let i = 0; i < 4; i++) await g.key('ArrowDown');
  await g.key('Enter'); await g.until('players'); await g.key('Space', 'Enter'); await g.wait(500); await g.key('Enter'); await g.until('class'); await g.key('Enter');
  await g.until('driver'); await g.key('Space', 'Space', 'Space', 'Enter', 'Enter', 'Enter'); await g.until('track'); await g.key('Enter'); await g.until('rules');
  await g.key('ArrowUp', 'ArrowRight'); await g.shot('10-regole-in-due'); await g.key('ArrowDown', 'Enter'); await g.until('race:run'); await g.wait(6000); await g.shot('11-in-due');
  await g.fast(); await g.until('race:finish'); await g.wait(500); await g.shot('12-arrivo-in-due');
  await g.page.evaluate(() => tpk.app.go('main', { page: 'solo', sel: 'night' })); await g.until('main');

  // La serata.
  await g.shot('13-menu-serata'); await g.key('Enter'); await g.until('class'); await g.key('Enter'); await g.until('driver'); await g.key('Enter', 'Enter', 'Enter'); await g.until('rules'); await g.shot('14-programma');
  await g.key('Enter');
  const kinds = [], places = [];
  for (let i = 0; i < 4; i++) {
    await g.page.waitForFunction(() => tpk.screen === 'race'); await g.wait(400); await g.shot(`15-prova${i + 1}-carica`);
    await g.page.waitForFunction(() => ['intro', 'run'].includes(tpk.current.state), null, { timeout: 40000 }); await g.wait(500);
    if (await g.at() === 'race:intro') await g.key('Enter');
    await g.until('race:run');
    const [rules, items, track] = await race(() => { const { config } = tpk.current.session.race; return [Object.keys(config.rules || {})[0] || '', config.items, config.trackId]; });
    kinds.push([rules, items]); places.push(track);
    await g.fast(); await g.until('race:finish'); await g.key('Enter');
    await g.wait(400); await g.page.waitForFunction(() => ['replay', 'results'].includes(tpk.current.state), null, { timeout: 20000 }); if (await g.at() === 'race:replay') await g.key('Enter');
    await g.until('race:results'); await g.wait(1200); await g.shot(`16-prova${i + 1}-risultati`);
    await g.key('Enter'); await g.until('standings'); await g.wait(3000); await g.shot(`17-prova${i + 1}-classifica`); await g.key('Enter');
  }
  assert.deepEqual(kinds, [['', true], ['knockout', true], ['', false], ['teams', true]]); assert.equal(new Set(places).size, 4);
  await g.until('podium'); await g.wait(3600); await g.shot('18-podio'); await g.key('Enter'); await g.until('main'); await g.shot('19-ritorno');
});
