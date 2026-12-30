// Una terra dal vivo: portali che tirano dentro da soli, scheda, partenza, ritorno, pausa col salto, porte, gamepad.
// uso: node test/menu/prova-terre.mjs [cartella-schermate]
import { BOSS } from '../own.js';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';
const [B1, B2, B3, BF] = BOSS;

const out = process.argv[2] || join(root, '.shots/terre');
await run('Terre da guidare', { port: 4365, out }, async (g) => {
  const { page } = g;
  await g.begin(() => g.key('Enter'));
  await page.evaluate(async (boss) => {
    const { createGuide } = await import('/game/land-guide.js'), { giroDiProva, regoleDiProva } = await import('/test/menu/giro-prova.js');
    const st = giroDiProva({ trophies: { prato: true, spiaggia: true, fabbrica: true, bosco: true }, rivals: { [boss]: true } }), log = [];
    globalThis.prova = { st, log, open(land, { at } = {}) {
      tpk.app.go('land', { land, at, rider: { id: 'g1', name: 'Lia', ...tpk.app.flow.rider(0) }, guide: () => createGuide(st, regoleDiProva), start: (id) => { log.push(id); tpk.app.go('main'); }, remember: (a) => { st.at = a; }, setCc: (p) => { st.cc = p; }, exit: () => { log.push('exit'); tpk.app.go('main'); } });
    } };
  }, B1);
  const open = async (land, o) => { await page.evaluate(([l, p]) => prova.open(l, p), [land, o]); await ready(); };
  const ready = async () => { await page.waitForFunction(() => tpk.screen === 'land' && tpk.current.state === 'run', null, { timeout: 60000 }); await g.wait(700); };
  const stand = (id) => page.evaluate((n) => { const s = tpk.current.session, v = s.track.gates.find((x) => (x.id ?? x.to) === n).stand; Object.assign(s.race.karts[0], { x: v.x, y: v.y, ang: v.ang + Math.PI, vx: 0, vy: 0 }); }, id);
  const near = () => page.evaluate(() => tpk.current.session.race.rule.near[0]);
  const log = () => page.evaluate(() => prova.log), st = () => page.evaluate(() => prova.st);

  const ring = () => page.evaluate(() => tpk.current.session.race.rule.ring[0]);
  const menuOpen = () => page.waitForFunction(() => tpk.current.menu?.open, null, { timeout: 8000 });

  // Si guida, ci si ferma davanti, l'anello si carica da solo e si sceglie fra le tre prove della pista
  await open('terracasa');
  const y0 = await page.evaluate(() => tpk.current.session.race.karts[0].y);
  await page.keyboard.down('KeyW'); await g.wait(900); await page.keyboard.up('KeyW');
  assert.ok(await page.evaluate((y) => Math.abs(tpk.current.session.race.karts[0].y - y), y0) > 40, 'il kart si muove');
  assert.equal(await near(), -1);
  await stand('prato'); await g.wait(400); assert.ok(await near() >= 0); await g.shot('scheda');
  await menuOpen(); await g.wait(300); assert.equal(await page.evaluate(() => tpk.current.menu.page), 'gate'); await g.shot('scelta');
  await g.key('Escape'); await g.wait(200); assert.equal(await page.evaluate(() => tpk.current.menu.open), false, 'Esc torna a guidare');
  await g.wait(2500); assert.deepEqual([await page.evaluate(() => tpk.current.menu.open), await ring()], [false, 0], 'chiusa la scelta il portale resta spento'); await g.shot('spento');
  await g.key('KeyE'); await g.wait(300); await g.key('Enter'); await g.until('main'); assert.deepEqual(await log(), ['reliquia:prato'], 'si propone la prossima ancora da prendere');

  // Al ritorno si riparte davanti a quel portale
  const at = (await st()).at; await open('terracasa', { at });
  assert.deepEqual(await page.evaluate(() => { const k = tpk.current.session.race.karts[0]; return [Math.round(k.x), Math.round(k.y)]; }), [Math.round(at.x), Math.round(at.y)]);

  await g.wait(2500); assert.equal(await page.evaluate(() => [tpk.screen, tpk.current.menu.open, tpk.current.session.race.rule.ring[0]].join()), 'land,false,0', 'al ritorno il portale non riprende');

  // Una pausa a metà anello: riprendendo, il portale lì davanti resta spento.
  await open('terracasa'); await stand(B1); await g.wait(600); assert.ok(await ring() > 0.2);
  await g.key('Escape'); await g.wait(300); await g.key('Escape'); await g.wait(2500);
  assert.equal(await page.evaluate(() => [tpk.screen, tpk.current.menu.open, tpk.current.leaving, tpk.current.session.race.rule.ring[0]].join()), 'land,false,,0', 'dopo la pausa il portale non prende');

  // Tenere il freno basta a fermarsi: il kart non riparte in retromarcia
  await page.evaluate(() => { const s = tpk.current.session, v = s.track.gates.find((x) => x.id === 'cristalli'); Object.assign(s.race.karts[0], { x: v.x + Math.cos(v.ang) * 300, y: v.y + Math.sin(v.ang) * 300, ang: v.ang + Math.PI, vx: 0, vy: 0 }); });
  await page.keyboard.down('KeyW'); await page.waitForFunction(() => { const s = tpk.current.session; return s.track.gates[s.race.rule.near[0]]?.id === 'cristalli'; }, null, { timeout: 8000 }); await page.keyboard.up('KeyW'); await page.keyboard.down('KeyS');
  await page.waitForFunction(() => tpk.screen === 'main', null, { timeout: 8000 }); await page.keyboard.up('KeyS'); await g.until('main'); assert.equal((await log()).at(-1), 'cristalli:terracasa');
  await open('terracasa', { at });

  // Un varco chiuso non tira, non parte e lo dice; la porta aperta porta di là e davanti a quella per tornare
  await stand(BF); await g.wait(400); assert.ok(await near() >= 0); await g.key('KeyE'); await g.wait(150); await g.shot('chiuso'); assert.equal(await page.evaluate(() => [tpk.current.menu.open, tpk.current.state].join()), 'false,run');
  await stand('terramobile'); await g.wait(2500); assert.equal(await ring(), 0); await g.key('KeyE'); await g.wait(800); assert.equal(await page.evaluate(() => tpk.current.land), 'terracasa');
  await stand('terraestrema');
  await page.waitForFunction(() => tpk.current.land === 'terraestrema' && tpk.current.state === 'run', null, { timeout: 60000 }); await g.wait(500); await g.shot('arrivo');
  assert.equal((await st()).at.land, 'terraestrema');
  await g.wait(2500); assert.equal(await page.evaluate(() => tpk.current.land), 'terraestrema', 'la porta da cui si arriva non riporta indietro');

  // Pausa: cilindrata, elenco, salto a una prova aperta di un'altra terra; una chiusa resta ferma
  await g.key('Escape'); await g.wait(200); await g.key('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight'); assert.equal((await st()).cc, 150);
  await g.key('ArrowUp', 'ArrowUp', 'Enter'); await g.wait(300); assert.equal(await page.evaluate(() => tpk.current.menu.page), 'prove'); await g.shot('elenco');
  await g.key('Escape'); await g.wait(200); assert.deepEqual(await page.evaluate(() => [tpk.current.menu.open, tpk.current.menu.page]), [true, 'main'], 'Esc dall\'elenco torna alla pausa'); await g.key('Enter'); await g.wait(300);
  await g.key('Enter'); await g.until('main'); assert.equal((await log()).at(-1), 'trofeo:ghiaccio');
  assert.equal((await st()).at.land, 'terraestrema');

  // Uscita
  await open('terramobile'); await g.key('Escape'); await g.wait(200); await g.key('ArrowUp', 'Enter'); await g.until('main'); assert.equal((await log()).at(-1), 'exit');

  // Con meno scosse e lampi si parte lo stesso, senza giravolta
  await page.evaluate(() => { tpk.app.save.options.calm = true; }); await open('terracasa'); await stand(B1);
  await page.waitForFunction(() => tpk.current.leaving, null, { timeout: 8000 }); assert.equal(await page.evaluate(() => tpk.current.leaving.pulled), null); await g.until('main');
  await page.evaluate(() => { tpk.app.save.options.calm = false; });

  // Solo gamepad: guida, scheda, pausa e partenza
  await page.evaluate(() => pads.plug(0)); await g.pad(0, 'DOWN'); await open('terracasa');
  await g.hold(0, 'RT'); await g.wait(800); await g.hold(0, 'RT', false); assert.ok(await page.evaluate(() => { const k = tpk.current.session.race.karts[0]; return Math.hypot(k.vx, k.vy); }) > 20, 'RT fa correre');
  await g.pad(0, 'START'); await g.wait(200); assert.equal(await page.evaluate(() => tpk.current.menu.open), true); await g.pad(0, 'B'); await g.wait(200); assert.equal(await page.evaluate(() => tpk.current.menu.open), false);
  await stand(B1); await g.wait(300); await g.shot('pad');
  await g.until('main'); assert.equal((await log()).at(-1), `rivale:${B1}`);
});
