// Passaporto e medaglie nel gioco vero: account nuovo, account pieno, titolo, corsa per la medaglia col maestro, gamepad.
// uso: node test/menu/prova-passaporto.mjs [cartella-schermate]
import { ALTRO, IO, PILOTI } from '../own.js';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';

const out = process.argv[2] || join(root, '.shots/passaporto'), port = 4331;
const old = { v: 1, driving: 2, options: { music: 0 }, extra: { nomeLan: 'Lia' }, profile: { cc: '100', skill: 'facile', trackId: 'prato', bots: 7, picks: [{ char: ALTRO, body: 'classico', hat: 'crown', eyes: 'star' }] }, trophies: { 'saetta:150': { rank: 1, stars: 3, points: 60 }, 'saetta:50': { rank: 2, stars: 0, points: 40 } } };
/** La prova va in fondo guidata coi comandi di una persona: solo così conta. */
const drive = (g) => g.page.evaluate(async () => {
  const { initBot, thinkBot } = await import('/shared/sim/ai.js'), s = tpk.current.session, r = s.race, k = r.karts[s.localIdxs[0]], step = r.step.bind(r);
  k.skill = 1; initBot(r, k);
  r.step = () => { if (!k.finished) r.setInput(k.idx, thinkBot(r, k)); step(); };
  let t = performance.now(); s.update(t);
  for (let n = 0; n < 6000 && !r.isOver(); n++) s.update((t += 100));
  s.update(performance.now());
});

await run('Passaporto', { port, out, save: old }, async (g) => {
  const { page } = g, ev = (f, a) => page.evaluate(f, a), title = () => ev(() => tpk.app.save.active.title);
  await g.begin(() => g.key('Enter')); await g.wait(300); await ev(() => { tpk.current.enter({ sel: 'passport' }); }); await g.wait(500); await g.shot('01-menu');
  await g.key('Enter'); await g.until('passport');
  for (const p of ['io', 'numeri', 'imprese', 'medaglie', 'bacheca']) { await g.wait(500); await g.shot(`02-vuoto-${p}`); await g.key('ArrowRight'); }

  await ev(async ([who, io, altro]) => {
    const { FEATS } = await import('/shared/progress/feats.js'), { TRACKS } = await import('/shared/constants.js'), { save } = tpk.app;
    save.update(save.active.code, (a) => ({
      feats: Object.fromEntries(FEATS.slice(0, 7).map((f) => [f.id, true])), title: 'equilibrista', medals: Object.fromEntries(TRACKS.slice(0, 9).map((t, i) => [t.id, (i % 4) + 1])), wallet: { ...a.wallet, coins: 1200, earned: 12840 },
      trophies: { ...a.trophies, 'peperoncino:100': { rank: 3, stars: 0, points: 33 }, 'peperoncino:150': { rank: 2, stars: 0, points: 43 } }, shiny: { [who]: TRACKS.map((t) => t.id), [io]: ['prato', 'neon'] },
      giro: { rivals: { [who]: true, [altro]: true }, gems: { verde: true, rossa: true }, trophies: { prato: true, bosco: true, neon: true }, relics: {}, tokens: {}, crystals: {}, final: 0 },
      stats: { ...a.stats, races: 1284, wins: 312, podiums: 740, ticks: 60 * 3600 * 41, lanRaces: 34, lanWins: 9, coins: 9000, byChar: { [who]: { n: 700, w: 200 }, [io]: { n: 584, w: 112 } }, byBody: { classico: { n: 900, w: 212 }, bolla: { n: 384, w: 100 } }, byTrack: { prato: { n: 400, w: 200, sum: 800 }, stelle: { n: 300, w: 12, sum: 2310 }, crinale: { n: 584, w: 100, sum: 1700 } },
        comeback: { from: 11, trackId: 'fabbrica' }, battles: { n: 40, w: 11 }, knockouts: { n: 12, w: 1 }, duels: { k1: { name: 'Bruno', w: 12, l: 9 }, k2: { name: 'Mariasofiaaa', w: 3, l: 14 }, k3: { name: 'Ada', w: 2, l: 2 } } },
    }));
    tpk.app.go('passport');
  }, [ALTRO, IO, PILOTI[6]]); await g.wait(1300);
  for (const p of ['io', 'numeri', 'imprese', 'medaglie', 'bacheca']) {
    await g.wait(500); await g.shot(`03-pieno-${p}`);
    const ms = await ev(() => { const { ctx } = tpk.app, t0 = performance.now(); for (let i = 0; i < 20; i++) tpk.current.draw(ctx); return (performance.now() - t0) / 20; }); assert.ok(ms < 12, `${p}: ${ms.toFixed(1)} ms a disegno`);
    await g.key('ArrowRight');
  }
  const long = await ev(async () => (await import('/shared/progress/feats.js')).FEATS.filter((f) => tpk.app.art.measure(f.text, { font: 'small' }) > 440).map((f) => f.id)); assert.deepEqual(long, [], 'il testo di un\'impresa sta su una riga');
  // Il titolo: dalla prima pagina e dalle imprese.
  await g.key('ArrowDown', 'ArrowRight'); await g.wait(200); await g.shot('04-titolo'); assert.equal(await title(), 'pacifista');
  await g.key('ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowDown'); await g.wait(200); await g.shot('05-impresa'); await g.key('Enter'); assert.equal(await title(), 'equilibrista'); await g.key('Enter'); assert.equal(await title(), '');
  await g.key('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter'); await g.wait(200); await g.shot('06-impresa-da-compiere'); assert.equal(await title(), '', 'un titolo non guadagnato non si porta');
  await g.key('Escape', 'ArrowRight', 'ArrowRight', 'ArrowDown'); await g.wait(200); await g.shot('07-bacheca-coppa');
  for (let i = 0; i < 4; i++) await g.key('ArrowRight'); await g.wait(150); await g.shot('08-bacheca-chiave'); await g.key('ArrowDown'); await g.wait(150); await g.shot('09-bacheca-kart'); await g.key('ArrowDown'); await g.wait(150); await g.shot('10-bacheca-shiny');

  // Medaglie: si sceglie una pista, si corre, e la medaglia arriva.
  await g.key('Escape'); await g.wait(200); await g.key('ArrowLeft', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'); await g.wait(200); await g.shot('11-medaglia'); await g.key('Escape'); await g.wait(200); await g.key('ArrowDown');
  await ev(() => { const { save } = tpk.app; save.update(save.active.code, () => ({ medals: {}, feats: {} })); save.profile.chase = 'maestro'; });
  await g.key('Enter'); await g.until('race:intro', 60000); await g.key('Enter'); await g.until('race:run'); await g.shot('11b-maestro-in-griglia'); assert.equal(await ev(() => tpk.current.session.ghost?.total), await ev(async () => (await import('/shared/data/medals.js')).MEDAL_TIMES.prato[3])); await g.wait(5500); await g.shot('12-col-maestro');
  await drive(g); await g.until('race:results', 30000); await g.wait(900); await g.shot('13-arrivo-con-medaglia'); const got = await ev(() => tpk.app.save.active.medals.prato); assert.ok(got >= 2, `medaglia ${got}`); await g.wait(2600); await g.shot('14-ricevuta');
  await g.key('ArrowRight', 'Enter'); await g.until('track'); await g.wait(400); await g.shot('15-scelta-pista'); await g.key('ArrowRight'); await g.wait(200); await g.shot('16-fantasma'); await g.key('ArrowRight'); assert.equal(await ev(() => tpk.app.save.options.ghost), false); await g.key('ArrowRight'); assert.deepEqual(await ev(() => [tpk.app.save.options.ghost, tpk.app.save.profile.chase]), [true, 'mio']);
  await ev(() => { tpk.app.save.profile.cc = '100'; tpk.app.go('track'); }); await g.wait(1200); await g.shot('17-altra-cilindrata');

  // Col gamepad si fa tutto lo stesso giro.
  await ev(() => { pads.plug(0); const { save } = tpk.app; save.update(save.active.code, () => ({ feats: { fulmine: true, pacifista: true }, title: '' })); tpk.app.go('passport'); }); await g.until('passport');
  await g.pad(0, 'A', 'RIGHT'); assert.equal(await title(), 'pacifista'); await g.pad(0, 'B', 'RIGHT', 'RIGHT', 'A', 'RIGHT', 'A'); await g.wait(200); assert.equal(await title(), '', 'OK su un titolo già portato lo toglie'); await g.shot('18-gamepad'); await g.pad(0, 'LEFT', 'DOWN', 'DOWN'); await g.pad(0, 'A'); assert.equal(await title(), 'fulmine'); await g.pad(0, 'B', 'B'); await g.until('main');
  assert.deepEqual(g.problems, []);
});
