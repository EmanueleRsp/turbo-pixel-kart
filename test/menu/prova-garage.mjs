// Monete e Garage nel gioco vero: coppe arretrate, prova addosso, acquisto, giro di prova, ricevuta all'arrivo, scheda del pilota, gamepad.
// uso: node test/menu/prova-garage.mjs [cartella-schermate]
import { ADOTTATI, ALTRO, VECCHIO } from '../own.js';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';
import { KINDS } from '../../shared/garage.js';

const out = process.argv[2] || join(root, '.shots/garage'), port = 4330;
const old = {
  v: 1, driving: 2, options: { music: 0 }, extra: { nomeLan: 'Lia' }, profile: { cc: '100', skill: 'facile', trackId: 'prato', bots: 7, picks: [{ char: ALTRO, body: 'classico', ...VECCHIO }] },
  trophies: { 'saetta:150': { rank: 1, stars: 3, points: 60 }, 'saetta:50': { rank: 2, stars: 0, points: 40 } },
};
/** La gara in corso va in fondo guidata coi comandi delle persone: solo così conta come giocata. `stop`: ci si ferma a tanti secondi dall'arrivo, per vederlo. */
const drive = (g, stop = 0) => g.page.evaluate(async (early) => {
  const { initBot, thinkBot } = await import('/shared/sim/ai.js');
  const s = tpk.current.session, r = s.race, me = s.localIdxs.map((i) => r.karts[i]), step = r.step.bind(r);
  for (const k of me) initBot(r, k);
  r.step = () => { for (const k of me) if (!k.finished) r.setInput(k.idx, thinkBot(r, k)); step(); };
  let t = performance.now(); s.update(t);
  const near = () => early && me[0].prog > (r.track.lapUnit ?? r.track.length) * r.config.laps - early * 300;
  for (let n = 0; n < 6000 && !r.isOver() && !near(); n++) s.update((t += 100));
  s.update(performance.now());
}, stop);

await run('Garage', { port, out, save: old }, async (g) => {
  const { page } = g, ev = (f, a) => page.evaluate(f, a), me = () => ev(() => { const a = tpk.app.save.active; return { coins: a.wallet.coins, owned: a.garage.owned, look: tpk.app.save.riderAt(0), rarity: a.garage.rarity }; });
  await g.begin(() => g.key('Enter')); await g.wait(300); await g.shot('01-menu-coppe-pagate');
  let now = await me(); assert.equal(now.coins, 30, 'un oro e un argento'); assert.deepEqual(now.owned, ADOTTATI); for (const k in VECCHIO) assert.equal(now.look[k], VECCHIO[k]);
  await ev(() => tpk.current.enter({ sel: 'garage' })); await g.key('Enter'); await g.until('garage'); await g.shot('02-rarita');

  // Senza monete si prova tutto e non si compra nulla
  await g.key('ArrowRight', 'ArrowDown', 'ArrowDown'); await g.wait(500); await g.shot('03-leggendaria-provata'); await g.key('Enter'); await g.wait(200); assert.equal((await me()).coins, 30); assert.equal((await me()).look.rarity, 0);
  await g.key('ArrowRight'); await g.wait(300); await g.shot('04-shiny');
  await ev(() => tpk.app.save.update(tpk.app.save.active.code, (a) => ({ wallet: { ...a.wallet, coins: 1000 } })));
  await g.key('ArrowUp', 'ArrowUp', 'Enter'); await g.wait(250); await g.shot('05-conferma'); await g.key('Escape'); await g.wait(150); assert.equal((await me()).coins, 1000, 'annullare non compra');
  await g.key('Enter'); await g.wait(200); await g.key('Enter'); await g.wait(200); await g.shot('06-comprata'); now = await me(); assert.equal(now.coins, 920); assert.equal(now.look.rarity, 1);

  // Le schede: ogni casella provata è addosso, il resto resta com'era
  for (const [i, tab] of ['hat', 'eyes', 'paint', 'livery', 'charm', 'horn', 'party'].filter((k) => KINDS[k]?.list.length).entries()) {
    await ev(() => tpk.current.enter({ from: 'main' }));
    for (let n = 0; n <= i; n++) await g.key('ArrowDown');
    await g.key('ArrowRight', 'ArrowDown'); await g.wait(900); await g.shot(`07-${i}-${tab}`);
  }
  // Una festa provata si vede anche in pista, senza comprarla, e il giro non paga
  await g.key('ArrowLeft', 'ArrowLeft'); await g.wait(200); await g.shot('08-pulsante-prova'); await g.key('Enter'); await g.until('race:run', 60000); assert.equal(await ev(() => tpk.current.session.race.karts.length), 1);
  await g.wait(4500); await g.shot('09-giro-di-prova'); await drive(g, 2); await g.wait(2600); await g.shot('10-arrivo-della-prova'); await g.until('garage', 20000);
  now = await me(); assert.equal(now.coins, 920, 'la prova non paga'); assert.equal(now.look.party, ''); await g.shot('11-di-nuovo-in-garage');
  await g.key('Escape'); await g.until('main');

  // La scheda del pilota resta semplice e porta al Garage
  await ev(() => tpk.app.flow.start('single')); await g.until('class'); await g.key('Enter'); await g.until('driver'); await g.wait(400); await g.shot('12-scheda-pilota');
  await g.key('Enter', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight'); await g.wait(200); await g.shot('13-verso-il-garage'); await g.key('Enter'); await g.until('garage'); await g.key('Escape'); await g.until('driver'); await g.shot('14-di-ritorno');
  await g.key('ArrowRight', 'Enter'); await g.until('track'); await ev(() => tpk.app.flow.launch()); await g.until('race:intro', 60000); await g.key('Enter'); await g.until('race:run');
  await drive(g); await g.until('race:results', 20000); await g.wait(700); await g.shot('15-ricevuta'); const paid = (await me()).coins; assert.ok(paid > 920 && paid <= 950, `${paid}`);
  await g.wait(2500); await g.shot('16-ricevuta-dopo');

  // Tutto anche col gamepad
  await ev(() => { pads.plug(0); tpk.app.go('main'); }); await g.until('main'); await ev(() => tpk.app.go('garage', { from: 'main' })); await g.until('garage');
  await g.pad(0, 'DOWN', 'RIGHT', 'DOWN', 'A'); await g.wait(300); await g.shot('17-gamepad'); await g.pad(0, 'A'); await g.wait(200); assert.ok((await me()).coins < paid, 'comprato col gamepad'); await g.pad(0, 'B'); await g.until('main');
  assert.deepEqual(g.problems, []);
});
