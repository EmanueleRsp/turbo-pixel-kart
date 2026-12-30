// Prova nel browser: la tabella d'arrivo che si completa. Da soli in coppa, in due sullo stesso schermo e in LAN con due computer.
// uso: node test/menu/prova-arrivi.mjs [cartella-schermate]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { root, run } from './browser-kit.mjs';

const out = process.argv[2] || join(root, '.shots/menu/arrivi');
const PORT = Number(process.env.PORTA) || 4394;
/** La tabella com'è, letta dalla pagina. */
const rows = (page) => page.evaluate(() => tpk.current.table.rows.map((r) => ({ id: r.id, name: r.name, pos: r.pos, ticks: r.ticks, racing: r.racing, local: r.local, points: r.points })));
const rising = (list) => { const times = list.filter((r) => r.ticks).map((r) => r.ticks); assert.deepEqual(times, [...times].sort((a, b) => a - b)); assert.ok(list.slice(times.length).every((r) => !r.ticks)); return times.length; };
async function toTable(g) {
  await g.until('race:finish'); await g.key('Enter'); await g.wait(400);
  await g.page.waitForFunction(() => ['replay', 'results'].includes(tpk.current.state), null, { timeout: 20000 }); if (await g.at() === 'race:replay') await g.key('Enter');
  await g.page.waitForFunction(() => tpk.current.state === 'results');
}
const intro = async (g) => { await g.page.waitForFunction(() => tpk.screen === 'race' && ['intro', 'run'].includes(tpk.current.state), null, { timeout: 60000 }); await g.wait(700); if (await g.at() === 'race:intro') await g.key('Enter'); await g.until('race:run'); };
/** Chi gioca arriva subito, gli altri sono sparsi nell'ultimo giro. */
const spread = (page, gap) => page.evaluate((d) => {
  const { race: r } = tpk.current.session, f = r.track.finish, L = r.track.length; let n = 0;
  if (r.phase === 'countdown') r.countdown = 1;
  r.step();
  for (const k of r.karts) {
    // I bot vanno in fila indietro lungo la pista, presi dalla traiettoria.
    const back = k.bot ? 500 + n++ * d : 120, p = r.track.path[Math.max(0, Math.round((r.track.path.length * (L - back)) / L) - 1)];
    Object.assign(k, { x: p.x, y: p.y, ang: p.ang, vx: Math.cos(p.ang) * 300, vy: Math.sin(p.ang) * 300, speed: 300, lap: r.config.laps, invT: 300, lapTimes: [1500, 1480], lapStart: r.tick - 1400 });
    r.goTick = r.tick - 4380; k.s = k.safeS = L - back; k.prog = r.config.laps * L - back;
  }
  return f.x;
}, gap);

await run('Tabella viva', { port: PORT, out }, async (g) => {
  await g.begin(() => g.key('Enter'));
  // In coppa, da soli.
  await g.page.evaluate(() => { const { flow, save } = tpk.app; flow.mode = 'gp'; flow.local = false; save.profile.cc = '150'; flow.launch(); });
  await intro(g); await spread(g.page, 420); await toTable(g); await g.wait(900);
  const first = await rows(g.page), n1 = rising(first); assert.ok(first.some((r) => r.racing)); await g.shot('01-coppa-aperta');
  await g.page.waitForFunction((n) => tpk.current.table.rows.filter((r) => r.ticks).length > n, n1, { timeout: 15000 }); await g.wait(180); await g.shot('02-coppa-arriva');
  const paid = await g.page.evaluate(() => [tpk.app.save.active?.wallet?.coins ?? 0, tpk.app.save.active?.stats?.races ?? 0]);
  await g.page.waitForFunction(() => tpk.current.table.rows.filter((r) => r.racing).length <= 3, null, { timeout: 40000 }); await g.wait(300); await g.shot('03-coppa-quasi'); await g.wait(1500);
  const last = await rows(g.page); rising(last); assert.deepEqual(last.filter((r) => r.local).map((r) => r.pos), first.filter((r) => r.local).map((r) => r.pos));
  await g.page.evaluate(() => { globalThis.shown = tpk.current.table; }); await g.key('Enter'); await g.until('standings');
  assert.deepEqual(await g.page.evaluate(() => Object.fromEntries(tpk.app.flow.cup.standings().map((r) => [r.driver.id, r.points]))), await g.page.evaluate(() => Object.fromEntries(shown.rows.map((r) => [r.id, r.points]))), 'i punti sono quelli mostrati');
  assert.deepEqual(await g.page.evaluate(() => [tpk.app.save.active?.wallet?.coins ?? 0, tpk.app.save.active?.stats?.races ?? 0]), paid, 'i premi si scrivono una volta sola');

  // Ultima gara, coppa in bilico: un bot a metà fila ha dodici punti in più, e il primo posto ne vale quindici. Una volta si aspetta, una si va avanti subito.
  for (const early of [false, true]) {
    await g.page.evaluate(() => { const { cup } = tpk.app.flow, ids = cup.standings().map((r) => r.driver.id); while (cup.raceN < 3) cup.addResults(ids); });
    await g.key('Enter'); await g.wait(200); await g.key('Enter'); await intro(g);
    await g.page.evaluate(() => {
      const { cup } = tpk.app.flow, foe = tpk.current.session.race.karts.filter((k) => k.bot)[7].id;
      for (const r of cup.standings()) r.points = { g1: 40, [foe]: 52 }[r.driver.id] ?? 0;
    });
    await spread(g.page, 420); await toTable(g); await g.wait(900);
    assert.deepEqual(await g.page.evaluate(() => [tpk.current.table.pending, !!tpk.current.session.earned]), [true, false], 'il trofeo aspetta'); await g.shot(`04-coppa-in-bilico${early ? '-2' : ''}`);
    await g.page.evaluate(() => { globalThis.sess = tpk.current.session; });   // col Giro nascosto Avanti porta subito in classifica
    if (early) await g.key('Enter');
    await g.page.waitForFunction(() => sess.earned, null, { timeout: 40000 }); await g.wait(500); await g.shot(`05-coppa-${early ? 'subito' : 'decisa'}`);
    const cupped = await g.page.evaluate(() => { const o = sess.earned.outcome; return o.rows.find((r) => r.id === 'g1').cup; });
    if (!early) { await g.wait(4000); await g.key('Enter'); }   // prima passa l'eventuale festa
    await g.until('standings'); assert.deepEqual(await g.page.evaluate(() => { const l = tpk.app.flow.cup.standings(), i = l.findIndex((r) => r.driver.id === 'g1'); return { place: i + 1, points: l[i].points }; }), cupped, 'premio e classifica finale uguali');
    if (early) break;
    await g.page.evaluate(() => { const { flow } = tpk.app; tpk.app.go('main'); flow.launch(); }); await intro(g); await spread(g.page, 420); await toTable(g); await g.wait(4000); await g.key('Enter'); await g.until('standings');
  }

  // In due sullo stesso schermo.
  await g.page.evaluate(() => { const { flow, input } = tpk.app; tpk.app.go('main'); flow.start('single', { local: true }); }); await g.until('players'); await g.key('Space', 'Enter'); await g.wait(400);
  await g.page.evaluate(() => { const { flow, save } = tpk.app; Object.assign(save.profile, { bots: 6, laps: 3 }); flow.launch(); });
  await intro(g); await spread(g.page, 500); await toTable(g); await g.wait(900); const two = await rows(g.page); assert.equal(two.filter((r) => r.local).length, 2); rising(two); await g.shot('06-in-due');
  await g.page.waitForFunction(() => tpk.current.table.rows.every((r) => r.ticks), null, { timeout: 40000 }); await g.wait(2000); const all = await rows(g.page); rising(all); await g.shot('07-in-due-tutti');
  assert.deepEqual(all.filter((r) => r.local).map((r) => r.pos), two.filter((r) => r.local).map((r) => r.pos));

  // In LAN: tre computer, la stessa tabella.
  const app = createGameServer({ root, sim: { createRace } }), port = await app.listen(PORT + 1, '127.0.0.1'), { room } = app, seats = [];
  try {
    for (const name of ['Anna', 'Bruno', 'Carla']) {
      const page = await (await g.page.context().browser().newContext({ viewport: { width: 960, height: 540 } })).newPage(); seats.push(page);
      page.on('pageerror', (e) => g.problems.push(e.stack));
      await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => globalThis.tpk?.screen === 'title', null, { timeout: 60000 });
      await page.evaluate((n) => { const { save } = tpk.app; save.rename(save.active.code, n); tpk.app.go('lobby', { link: { remote: null, pass: '' } }); }, name);
    }
    await seats[1].waitForFunction(() => tpk.app.screens?.lobby?.room?.members.length === 3 || tpk.current.room?.members.length === 3, null, { timeout: 20000 });
    room.settings = { ...room.settings, mode: 'coppa', cup: 'saetta', fill: 10, cc: 150 }; room.begin(true, [...room.members.values()][0]);
    for (const p of seats) await p.waitForFunction(() => tpk.screen === 'race' && tpk.current.state === 'run', null, { timeout: 60000 });
    const { race } = room.match, L = race.track.length, path = race.track.path; race.phase = 'racing'; race.goTick = race.tick - 4380; let n = 0;
    for (const k of race.karts) {
      const back = k.bot ? 500 + n++ * 900 : 150 + 40 * (k.idx % 3), p = path[Math.round((path.length * (L - back)) / L) - 1];
      Object.assign(k, { x: p.x, y: p.y, ang: p.ang, vx: Math.cos(p.ang) * 300, vy: Math.sin(p.ang) * 300, speed: 300, lap: race.config.laps, invT: 300, lapTimes: [1500, 1480], lapStart: race.tick - 1400, s: L - back, safeS: L - back, prog: race.config.laps * L - back });
    }
    const hold = (p, down) => p.keyboard[down ? 'down' : 'up']('ArrowUp'); for (const p of seats) await hold(p, true);
    for (const p of seats) await p.waitForFunction(() => tpk.current.state === 'finish', null, { timeout: 60000 });
    for (const p of seats) { await hold(p, false); await p.waitForTimeout(1200); await p.keyboard.press('Enter', { delay: 60 }); await p.waitForTimeout(400); if (await p.evaluate(() => tpk.current.state) === 'replay') await p.keyboard.press('Enter', { delay: 60 }); }
    for (const p of seats) await p.waitForFunction(() => tpk.current.state === 'results', null, { timeout: 20000 });
    await g.wait(1200); await Promise.all(seats.map((p, i) => p.screenshot({ path: join(out, `08-lan-${i + 1}.png`) }))); for (const p of seats) rising(await rows(p));
    // Chi non ospita va in stanza e la gara degli altri non si chiude; quando va avanti chi ospita, la tabella si ferma per tutti.
    const at = [...room.members.values()], [host, other, guest] = [room.hostId, ...at.map((m) => m.id).filter((id) => id !== room.hostId)].map((id) => seats[['Anna', 'Bruno', 'Carla'].indexOf(room.members.get(id).name)]);
    await guest.keyboard.press('Enter', { delay: 60 }); await guest.waitForFunction(() => tpk.screen === 'lobby', null, { timeout: 5000 }); await g.wait(1500); await guest.screenshot({ path: join(out, '09-lan-in-stanza.png') });
    assert.ok(room.match, 'la gara continua'); const before = rising(await rows(other)); await g.wait(1500); await other.screenshot({ path: join(out, '10-lan-continua.png') }); assert.ok(rising(await rows(other)) >= before);
    assert.ok(room.match.racing.length > 0); await host.keyboard.press('Enter', { delay: 60 }); await other.waitForFunction(() => tpk.current.session?.over, null, { timeout: 5000 });
    const seen = await rows(other); assert.deepEqual(seen.map((r) => r.name), room.results.rows.map((r) => r.name)); assert.deepEqual(room.cup.table.map((r) => [r.name, r.points]), seen.map((r) => [r.name, r.points]));
    await g.wait(1200); await other.screenshot({ path: join(out, '11-lan-chiusa.png') }); await host.screenshot({ path: join(out, '12-lan-classifica.png') });
  } finally { for (const p of seats) await p.context().close(); await app.close(); }
});
