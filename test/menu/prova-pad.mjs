// Tutto il gioco col solo gamepad, dal titolo ai risultati: nessun tasto, nessun clic.
// uso: node test/menu/prova-pad.mjs [standard|grezza] [cartella-schermate]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';

const kind = process.argv[2] === 'grezza' ? 'grezza' : 'standard', out = process.argv[3] || join(root, '.shots/locale', `pad-${kind}`);

await run(`Solo gamepad, disposizione ${kind}`, { port: kind === 'grezza' ? 4322 : 4321, out }, async (g) => {
  const { page } = g, pad = (...b) => g.pad(0, ...b), sel = () => page.evaluate(() => tpk.app.input.device);
  await g.until('title', 60000);
  await page.evaluate((raw) => pads.plug(0, undefined, raw), kind === 'grezza');
  await g.begin(() => pad('START')); assert.equal(await sel(), 'pad'); await g.shot('01-menu');

  // Ogni voce del menu si apre e si lascia
  await pad('DOWN', 'DOWN', 'DOWN', 'A'); await g.until('garage'); await pad('B'); await g.until('main'); await pad('RIGHT', 'A'); await g.until('passport'); await pad('B'); await g.until('main'); await pad('LEFT');
  await pad('DOWN', 'A'); await g.until('options'); await pad('RIGHT'); await g.shot('02-opzioni');
  await page.evaluate(() => { tpk.current.enter({ sel: 'keys' }); }); await g.wait(200); await pad('A'); await g.wait(200); await pad('A'); await g.wait(250); await g.shot('03-tasto-in-attesa');
  assert.equal(await page.evaluate(() => tpk.app.input.capturing), true); await pad('B'); assert.equal(await page.evaluate(() => tpk.app.input.capturing), false, 'B annulla la cattura del tasto');
  await pad('B'); await g.wait(200); await pad('DOWN', 'A'); await g.until('howto'); await g.shot('04-schema'); await pad('B'); await g.until('options'); await pad('B'); await g.until('main');
  await pad('RIGHT', 'A'); await g.until('howto');
  await pad('UP', 'A'); await g.until('school'); await page.waitForFunction(() => tpk.current.state === 'run'); await g.wait(400); await pad('START'); await g.wait(200); await pad('UP', 'A'); await g.until('howto'); await pad('B'); await g.until('main');
  await pad('LEFT', 'DOWN', 'A'); await g.until('records'); await pad('RIGHT', 'B'); await g.until('main');
  await pad('RIGHT', 'A'); await g.until('extra'); await pad('B'); await g.until('main');
  await pad('UP', 'UP', 'UP', 'UP', 'UP');

  // Gara singola
  await pad('A'); await g.wait(400); await pad('DOWN', 'A'); await g.until('class'); await pad('RIGHT', 'A'); await g.until('driver');
  await pad('RIGHT', 'A', 'RIGHT', 'A'); await g.shot('05-pilota'); await pad('A'); await g.until('track'); await pad('DOWN', 'A'); await g.until('rules'); await g.shot('06-regole');
  await pad('A'); await g.until('race:intro'); await g.wait(500); await g.shot('07-sorvolo'); await pad('A'); await g.until('race:run');
  await g.wait(2600); await g.hold(0, 'RT'); await g.wait(1700);
  assert.ok(await page.evaluate(() => { const s = tpk.current.session; return s.race.karts[s.localIdxs[0]].speed; }) > 80, 'RT fa correre il kart');
  await page.evaluate(() => pads.axis(0, 0, 0.8)); await g.hold(0, 'RB'); await g.wait(450); await g.shot('08-derapata');
  const k = await page.evaluate(() => { const s = tpk.current.session, v = s.race.karts[s.localIdxs[0]]; return v.drift; });
  assert.equal(k, 1, 'RB tenuto con lo stick a destra è una derapata a destra');
  await g.hold(0, 'RB', false); await page.evaluate(() => pads.axis(0, 0, 0));

  // Lancio indietro con lo stick destro
  await page.evaluate(() => { const s = tpk.current.session, v = s.race.karts[s.localIdxs[0]]; v.items = [{ id: 'buccia', charges: 1 }, null]; v.roulette = [0, 0]; });
  const ry = kind === 'grezza' ? 4 : 3;
  await page.evaluate((a) => pads.axis(0, a, 1), ry); await g.wait(200); assert.equal(await page.evaluate(() => { const s = tpk.current.session; return s.race.karts[s.localIdxs[0]].held?.id; }), 'buccia', 'tenuto fa da scudo');
  await page.evaluate((a) => pads.axis(0, a, 0), ry); await g.wait(200);
  assert.ok(await page.evaluate(() => { const s = tpk.current.session, i = s.localIdxs[0]; return s.race.entities.some((e) => e.type === 'buccia' && e.owner === i) && !s.race.karts[i].held; }), 'al rilascio parte');
  await g.hold(0, 'Y'); await g.wait(300); await g.shot('09-dietro'); await g.hold(0, 'Y', false);

  // Pausa, poi gamepad scollegato e ricollegato
  await g.hold(0, 'RT', false); await pad('START'); await g.wait(250); await g.shot('10-pausa'); assert.equal(await page.evaluate(() => tpk.current.session.paused), true);
  await pad('START'); await g.wait(150); assert.equal(await page.evaluate(() => tpk.current.session.paused), false);
  await page.evaluate(() => pads.unplug(0)); await g.wait(400); await g.shot('11-scollegato');
  assert.deepEqual(await page.evaluate(() => [tpk.current.session.paused, tpk.app.input.missing]), [true, [0]]);
  await page.evaluate((raw) => pads.plug(1, undefined, raw), kind === 'grezza'); await g.wait(300); await g.shot('12-ricollegato'); assert.deepEqual(await page.evaluate(() => tpk.app.input.missing), []);
  await g.pad(1, 'A'); await g.wait(200); assert.equal(await page.evaluate(() => tpk.current.session.paused), false);

  assert.equal(await g.fast(), 'finished'); await g.until('race:results'); await g.wait(800); await g.shot('13-risultati');
  await g.pad(1, 'RIGHT', 'RIGHT', 'A'); await g.until('main');

  // Prova a tempo e battaglia fino in fondo
  // Da qui la pagina risulta mai cliccata, come per chi usa solo il gamepad: la gara deve partire lo stesso.
  await page.evaluate(() => { document.hasFocus = () => false; });
  await g.pad(1, 'A'); await g.wait(400); await g.pad(1, 'DOWN', 'DOWN', 'DOWN', 'A'); await g.until('class'); await g.pad(1, 'A'); await g.until('driver'); await g.pad(1, 'A', 'A', 'A'); await g.until('track'); await g.pad(1, 'A');
  await g.until('race:intro'); await g.pad(1, 'A'); await g.until('race:run'); assert.equal(await page.evaluate(() => tpk.current.session.paused), false, 'niente pausa alla partenza'); assert.equal(await g.fast(), 'finished'); await g.until('race:results'); await g.wait(600); await g.shot('14-prova'); await g.pad(1, 'RIGHT', 'RIGHT', 'A'); await g.until('main');
  await g.pad(1, 'A'); await g.wait(400); await g.pad(1, 'DOWN', 'DOWN', 'DOWN', 'DOWN', 'A'); await g.until('class'); await g.pad(1, 'A'); await g.until('driver'); await g.pad(1, 'A', 'A', 'A'); await g.until('track'); await g.pad(1, 'A'); await g.until('rules'); await g.pad(1, 'A');
  await g.until('race:run'); assert.equal(await g.fast(), 'finished'); await g.until('race:results'); await g.wait(600); await g.shot('15-battaglia');
});
