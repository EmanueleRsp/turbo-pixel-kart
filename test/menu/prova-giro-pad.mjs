// Il Grande Giro col gamepad, arrivandoci da una partita in compagnia: un trofeo, poi tre sconfitte di fila e la proposta di scendere di cilindrata.
// uso: node test/menu/prova-giro-pad.mjs [cartella-schermate]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';

await run('Il Grande Giro col gamepad', { port: 4367, out: process.argv[2] || join(root, '.shots/giro-pad') }, async (g) => {
  const { page } = g, pad = (...b) => g.pad(0, ...b), giro = () => page.evaluate(() => tpk.app.flow.giro.giro);
  const landed = async () => { await page.waitForFunction(() => tpk.screen === 'land' && tpk.current.state === 'run', null, { timeout: 60000 }); await g.wait(700); };
  const drive = async (gate) => { assert.ok(await page.evaluate((x) => pilota.driveTo(x), gate) >= 0, gate); await g.wait(300); };
  const taken = () => page.waitForFunction(() => pilota.taken(), null, { timeout: 8000 });
  const race = async (level) => {
    await page.waitForFunction(() => tpk.screen === 'race' && ['intro', 'run'].includes(tpk.current.state), null, { timeout: 60000 }); await g.wait(800);
    if (await g.at() === 'race:intro') await pad('A');
    await g.until('race:run'); await g.shot(`gara-${level}`);
    // Chi deve perdere parte venti secondi dopo gli altri: guidando male e basta, ogni tanto vince lo stesso.
    if (level === 'principiante') await page.evaluate(() => { const s = tpk.current.session; let t = performance.now(); for (let n = 0; n < 200; n++) s.update(t += 100); });
    const place = await page.evaluate((l) => pilota.driveRace(l), level); await g.until('race:results'); await g.wait(900);
    return place;
  };
  await page.evaluate(async () => { globalThis.pilota = await import('/test/menu/giro-pilota.js'); pads.plug(0); });
  await g.begin(() => pad('START'));
  // Chi arriva da una partita in compagnia ha i posti presi, che qui non contano: guida uno solo, e valgono sia il gamepad sia la tastiera.
  await page.evaluate(() => tpk.app.flow.start('single', { local: true })); await g.until('players'); await pad('A'); await g.key('Enter'); await g.wait(300);
  assert.equal(await page.evaluate(() => tpk.app.input.seats.list.length), 2); await g.key('Escape'); await g.until('main'); await g.key('Escape'); await g.wait(300);
  await page.evaluate(() => tpk.current.enter({ sel: 'giro' })); await pad('A'); await g.until('giro'); await g.shot('01-inizio');
  assert.deepEqual(await page.evaluate(() => [tpk.app.input.seated, tpk.app.flow.local, tpk.app.flow.players]), [false, false, 1]);
  await pad('A'); await g.until('driver'); await g.shot('02-pilota'); await pad('A', 'A', 'A'); await g.until('giro-intro'); await g.shot('03-presentazione');
  await pad('A', 'A', 'A'); await landed(); assert.equal(await page.evaluate(() => tpk.current.session.race.karts.length), 1); await g.shot('04-terra');
  await page.evaluate(() => { const [k] = tpk.current.session.race.karts; globalThis.primaDi = [k.x, k.y]; }); await page.keyboard.down('KeyW'); await g.wait(700); await page.keyboard.up('KeyW');
  assert.ok(await page.evaluate(() => { const [k] = tpk.current.session.race.karts; return Math.hypot(k.x - primaDi[0], k.y - primaDi[1]); }) > 15, 'guida anche la tastiera');
  await drive('prato'); await g.shot('05-scheda'); await taken();
  // Chi guida bene ogni tanto perde lo stesso: si riprova.
  for (let n = 0; n < 4 && !(await giro()).trophies.prato; n++) { if (n) await pad('A'); await race('bravo'); }
  assert.ok((await giro()).trophies.prato); await g.shot('06-esito');
  for (let i = 0; i < 12 && await page.evaluate(() => tpk.screen) !== 'land'; i++) { await pad('A'); await g.wait(1400); if (!i) await g.shot('07-premio'); }
  await landed(); await pad('START'); await g.wait(300); await g.shot('08-pausa');

  // Si guida male tre volte di fila.
  await pad('DOWN', 'DOWN', 'DOWN', 'RIGHT'); assert.equal((await giro()).cc, 150); await pad('START'); await g.wait(400);
  await drive('spiaggia'); await taken();
  for (let n = 1; n <= 3; n++) {
    assert.ok(await race('principiante') > 1, 'così piano non si vince'); assert.equal((await giro()).losses['trofeo:spiaggia'], n);
    const choices = await page.evaluate(() => tpk.current.choices); await g.shot(`09-persa-${n}`);
    assert.deepEqual(choices, n < 3 ? ['again', 'land'] : ['again', 'slow', 'land']);
    await pad(...(n < 3 ? ['A'] : ['RIGHT', 'A']));
  }
  await race('bravo'); assert.equal((await giro()).cc, 100); assert.ok((await giro()).trophies.spiaggia); await g.shot('10-vinta');
});
