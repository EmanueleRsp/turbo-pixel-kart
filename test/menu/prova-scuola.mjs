// Prova di «Impara a guidare» nel browser: l'invito, le dieci lezioni guidate da una persona simulata coi comandi veri, la schermata finale.
// uso: node test/menu/prova-scuola.mjs [cartella] [tasti|frecce|pad|ps|tocco] [errori]. `ps`: un gamepad PlayStation, coi suoi simboli. Con `errori` sbaglia ogni lezione una volta. Porta 4660, o PORTA nell'ambiente.
import assert from 'node:assert/strict';
import { run } from './browser-kit.mjs';
import { LESSONS } from '../../shared/sim/school/lessons.js';

const out = process.argv[2] || '.shots/scuola', ps = process.argv[3] === 'ps', how = ps ? 'pad' : process.argv[3] || 'tasti', wrong = process.argv[4] === 'errori', touch = how === 'tocco';

/** Nella pagina: la persona simulata guarda la gara a ogni fotogramma e preme o lascia i comandi. `pupil.wait`: legge ancora il riquadro. */
async function installPupil([device, mistakes]) {
  const { createPupil } = await import('/tools/school-driver.mjs'), think = createPupil({ wrong: (id, tries) => mistakes && tries < 1 });
  const KEYS = { tasti: { accel: 'KeyW', left: 'KeyA', right: 'KeyD', drift: 'Space', item: 'KeyE' }, frecce: { accel: 'ArrowUp', left: 'ArrowLeft', right: 'ArrowRight', drift: 'Space', item: 'Comma' } };
  const SPOT = { drift: [436, 216], item: [378, 178] }, down = {}, canvas = document.querySelector('#stage canvas') ?? document.querySelector('canvas');
  const finger = (type, id, x, y) => { const r = canvas.getBoundingClientRect(); canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: id, clientX: r.x + (x / 480) * r.width, clientY: r.y + (y / 270) * r.height })); };
  const set = (action, on) => {
    if (!!down[action] === on) return;
    down[action] = on;
    if (device === 'pad') pads.set(0, { accel: 'A', drift: 'RB', item: 'LB' }[action], on);
    else if (device === 'tocco') { if (SPOT[action]) finger(on ? 'pointerdown' : 'pointerup', { drift: 11, item: 12 }[action], ...SPOT[action]); } else window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: KEYS[device][action], bubbles: true, cancelable: true }));
  };
  let thumb = false;
  const steer = (v) => {
    if (device === 'pad') pads.axis(0, 0, v);
    else if (device !== 'tocco') { set('left', v < -0.25); set('right', v > 0.25); } else if (!v) { if (thumb) finger('pointerup', 10, 92, 178); thumb = false; } else { if (!thumb) finger('pointerdown', 10, 92, 178); thumb = true; finger('pointermove', 10, 92 + v * 30, 178); }
  };
  globalThis.pupil = { wait: true };
  (function look() {
    requestAnimationFrame(look);
    const s = tpk.screen === 'school' && tpk.current.state === 'run' && tpk.current.session;
    if (!s) return;
    const { rule } = s.race, idle = rule.phase === 'card' && globalThis.pupil.wait, c = idle ? { steer: 0 } : think(s.race);
    if (device === 'tocco') { if (rule.n === 0 && rule.hold && !idle && rule.armed) c.steer = 0.6; if (s.race.phase === 'countdown') c.drift = c.accel; }
    steer(c.steer || 0);
    for (const a of ['accel', 'drift', 'item']) set(a, !!c[a]);
  }());
}

const mobile = { hasTouch: true, isMobile: true };
await run('Lezioni', { port: 4660, out, ...(touch ? { viewport: { width: 844, height: 390 }, context: mobile } : {}) }, async (g) => {
  const { page } = g, rule = () => page.evaluate(() => { const { n, rep, phase, hold, tries, passed } = tpk.current.session.race.rule; return { n, rep, phase, hold, tries, passed }; });
  const books = () => page.evaluate(() => { const a = tpk.app.save.active; return JSON.stringify([a.stats, a.wallet, a.trophies, a.medals, a.feats, a.profile]); });
  await g.until('title', 60000);
  if (how === 'pad') await page.evaluate((id) => pads.plug(0, id), ps ? 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)' : undefined);
  // Dal titolo a mano: l'invito che di solito si salta qui è la prima cosa da guardare.
  for (let i = 0; i < 20 && (await g.at()) !== 'main'; i++) { if (touch) await page.touchscreen.tap(420, 200); else if (how === 'pad') await g.pad(0, 'A'); else await g.key('Enter'); await g.wait(1500); }
  await g.until('main');
  assert.equal(await page.evaluate(() => tpk.current.invite.open), true, 'chi non ha mai corso trova l\'invito');
  await g.shot('00-invito');
  const before = await books();
  if (touch) { const p = await page.evaluate(() => { const r = document.querySelector('canvas#game, #stage canvas, canvas').getBoundingClientRect(); return [r.x + r.width / 2, r.y + ((81 - 6 + 51 + 11) / 270) * r.height]; }); await page.touchscreen.tap(...p); } else if (how === 'pad') await g.pad(0, 'A'); else await g.key('Enter');
  await page.waitForFunction(() => tpk.screen === 'school' && tpk.current.state === 'run', null, { timeout: 30000 });
  await page.evaluate(installPupil, [how, wrong]);

  const t0 = Date.now();
  for (let n = 0; n < LESSONS.length; n++) {
    const name = `${String(n + 1).padStart(2, '0')}-${LESSONS[n].id}`;
    for (let turn = 0; turn < 4; turn++) {
      await page.waitForFunction((k) => { const r = tpk.current.session.race.rule; return r.n > k || (r.n === k && r.phase === 'card' && r.hold) || r.phase === 'end'; }, n, { timeout: 40000 });
      const now = await rule();
      if (now.n > n || now.phase === 'end') break;
      await g.wait(500);
      if (!turn) await g.shot(`${name}-a-fermo`);
      await page.evaluate(() => { pupil.wait = false; });
      await page.waitForFunction(() => tpk.current.session.race.rule.phase !== 'card');
      await page.evaluate(() => { pupil.wait = true; });
      await g.wait(LESSONS[n].id === 'scatole' || LESSONS[n].id === 'banana' ? 250 : LESSONS[n].id === 'viola' ? 1700 : 700);
      if (!turn || wrong) await g.shot(`${name}-b-prova${turn ? turn + 1 : ''}`);
      await page.waitForFunction(() => ['done', 'again', 'end'].includes(tpk.current.session.race.rule.phase), null, { timeout: 20000 });
      await g.wait(250);
      await g.shot(`${name}-c-esito${turn ? turn + 1 : ''}`);
      if ((await rule()).phase === 'done' && LESSONS[n].reps) { await page.waitForFunction((k) => { const r = tpk.current.session.race.rule; return r.rep === 1 && r.phase === 'try' && (r.t > 25 || tpk.current.session.race.phase === 'countdown') || r.n > k || r.phase === 'end'; }, n, { timeout: 20000 }); await g.wait(200); await g.shot(`${name}-d-da-solo`); }
    }
  }
  await page.waitForFunction(() => tpk.current.state === 'end', null, { timeout: 40000 });
  console.log(`lezioni finite in ${Math.round((Date.now() - t0) / 1000)} s, comprese le foto`);
  await g.wait(900);
  await g.shot('11-fine');
  assert.deepEqual((await rule()).passed, LESSONS.map(() => true));
  assert.equal(await books(), before, 'le lezioni non toccano monete, statistiche, trofei e scelte');
  if (touch || how === 'pad') return;

  await g.key('Enter');
  await page.waitForFunction(() => tpk.screen === 'race', null, { timeout: 15000 });
  assert.deepEqual(await page.evaluate(() => { const p = tpk.app.save.profile; return [p.cc, p.skill]; }), ['100', 'normale'], 'la gara facile non cambia le scelte');
  await page.waitForFunction(() => tpk.current.state !== 'load', null, { timeout: 30000 });
  await page.evaluate(() => tpk.app.go('main')); await g.until('main');
  assert.equal(await page.evaluate(() => tpk.current.invite.open), false, 'l\'invito non torna');
  await g.shot('12-menu');

  // Dal manuale, poi la pausa: si salta una lezione, si salta tutto il resto, si esce.
  const open = async () => { await page.evaluate(() => tpk.app.go('school', { from: 'main' })); await page.waitForFunction(() => tpk.screen === 'school' && tpk.current.state === 'run', null, { timeout: 30000 }); await g.wait(400); };
  await page.evaluate(() => { globalThis.pupil.wait = true; });
  await page.evaluate(() => tpk.app.go('howto')); await g.until('howto'); await g.wait(300); await g.key('ArrowUp', 'Enter');
  await page.waitForFunction(() => tpk.screen === 'school' && tpk.current.state === 'run', null, { timeout: 30000 }); await g.wait(400);
  await g.key('Escape'); await g.wait(300); await g.shot('13-pausa');
  await g.key('ArrowDown', 'Enter'); await g.wait(300);
  assert.equal((await rule()).n, 1, 'saltata la prima'); await g.shot('14-dopo-il-salto');
  for (let i = 1; i < LESSONS.length; i++) { await g.key('Escape'); await g.wait(200); await g.key('ArrowDown', 'Enter'); await g.wait(200); }
  await page.waitForFunction(() => tpk.current.state === 'end', null, { timeout: 5000 }); await g.wait(700); await g.shot('15-fine-saltando');
  await g.key('Escape'); await g.until('main');
  await open(); await g.key('Escape'); await g.wait(300); await g.key('ArrowUp', 'Enter'); await g.until('main');
  assert.equal(await books(), before, 'neanche saltando');
  await page.evaluate(async () => { const { NEWS } = await import('/shared/news.js'); tpk.app.go('news', { news: [{ ...NEWS[0], cards: NEWS[0].cards.filter((c) => c.figure === 'lezioni') }], next: () => tpk.app.go('main') }); });
  await g.until('news'); await g.wait(2600); await g.shot('16-novita');
});
