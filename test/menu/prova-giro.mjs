// Il Grande Giro giocato da un guidatore automatico, da zero: menu, terre guidate davvero, prove, premi, porte, finale e rivincita. Passa solo da
// tasti e comandi di guida, e nei portali entra fermandosi davanti; lo stato si legge, non si scrive.
// uso: node test/menu/prova-giro.mjs [cartella-schermate] [corta|finale|tutto] [cilindrata] [bravura]
//   corta: la prima terra fino alla chiave e alla porta (circa 3 minuti). finale: fino al finale vero. tutto: anche gettoni, cristalli e gemme.
import { BOSS } from '../own.js';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';
const [B1, B2, B3, BF] = BOSS;

const [, , out = join(root, '.shots/giro'), how = 'corta', cc = '100', level = 'bravo'] = process.argv;
const TRIES = 12;
let slowed = 0;
await run(`Il Grande Giro (${how}, ${cc}cc, ${level})`, { port: 4366, out }, async (g) => {
  const { page } = g, shots = new Set(), log = [], t0 = Date.now();
  const once = async (name) => { if (shots.has(name)) return; shots.add(name); await g.shot(name.replace(/\W/g, '-')); };
  const state = () => page.evaluate(() => { const a = tpk.app.save.active; return { giro: a.giro, coins: a.wallet.coins, title: a.title, screen: tpk.screen, state: tpk.current.state, land: tpk.current.land }; });
  const landed = async () => { await page.waitForFunction(() => tpk.screen === 'land' && tpk.current.state === 'run', null, { timeout: 60000 }); await g.wait(700); };

  await page.evaluate(async () => { globalThis.pilota = await import('/test/menu/giro-pilota.js'); globalThis.campagna = await import('/game/campaign.js'); });
  await g.begin(() => g.key('Enter'));
  assert.equal((await state()).giro, null, 'si parte da zero');
  await g.key('ArrowUp', 'Enter'); await g.until('giro'); await g.key('Enter'); await g.until('driver'); await g.key('Enter', 'Enter'); await g.wait(200); await g.key('Enter'); await g.until('giro-intro');
  await g.key('Enter'); await g.wait(200); await g.key('Enter'); await g.wait(200);
  for (let i = 0; i < Math.abs(+cc - 100) / 50; i++) await g.key(+cc > 100 ? 'ArrowDown' : 'ArrowUp');
  await g.key('Enter'); await landed();
  assert.equal((await state()).giro.cc, +cc);

  /** Le prove ancora da prendere che si possono correre adesso, nell'ordine in cui convengono. */
  const next = () => page.evaluate((mode) => {
    const giro = tpk.app.flow.giro.giro, guide = campagna.guideOf(giro), at = tpk.current.land, all = [];
    for (const l of ['terracasa', 'terraestrema', 'terramobile']) if (guide.door(l).open) for (const id of campagna.eventsIn(l)) { const e = guide.event(id); if (e.open && !e.done) all.push({ id, land: e.land, kind: e.kind }); }
    const need = { corta: ['trofeo', 'rivale'], finale: ['trofeo', 'rivale', 'finale', 'reliquia', 'rivincita'] }[mode], list = all.filter((e) => !need || need.includes(e.kind));
    const rank = (e) => ['trofeo', 'rivale', 'finale', 'rivincita', 'reliquia', 'gettone', 'cristalli', 'gemma'].indexOf(e.kind) * 10 + (e.land === at ? 0 : 1);
    return list.sort((a, b) => rank(a) - rank(b))[0] ?? null;
  }, how);
  const gateOf = (id) => page.evaluate((e) => tpk.current.session.track.portals.find((p) => p.events.includes(e)).id, id);
  async function reach(gate) {
    const asleep = await page.evaluate((x) => pilota.asleep(x), gate), s = await page.evaluate((x) => pilota.driveTo(x), gate);
    assert.ok(s >= 0, `il varco ${gate} non si raggiunge guidando`);
    await g.wait(250); await once(`varco-${gate}`);
    // Ci si ferma e il portale fa il resto; il tasto serve solo davanti a uno ancora spento.
    if (asleep) await g.key('KeyE');
    await page.waitForFunction(() => pilota.taken(), null, { timeout: 8000 });
    return s;
  }

  /** Il primo pulsante dell'esito; dopo tre sconfitte si accetta di andare più piano, come farebbe una persona. */
  async function choose(choices) {
    if (choices.includes('slow')) { slowed++; await g.key('ArrowRight'); }
    await g.key('Enter'); await g.wait(600);
    // La scheda di una casella shiny sta sopra l'esito e si prende le prime pressioni: se si è ancora lì si ripreme.
    for (let i = 0; i < 5 && await g.at() === 'race:results'; i++) { await g.key('Enter'); await g.wait(900); }
  }
  /** Rimette dalla pausa la cilindrata con cui si era partiti. */
  async function restorePace() {
    if ((await state()).giro.cc === +cc) return;
    await g.key('Escape'); await g.wait(300); await g.key('ArrowDown', 'ArrowDown', 'ArrowDown');
    for (let i = 0; i < 3 && (await state()).giro.cc !== +cc; i++) await g.key('ArrowRight');
    await g.key('Escape'); await g.wait(400); assert.equal((await state()).giro.cc, +cc);
  }

  /** Dal via all'esito, riprovando con un tasto finché non riesce. Ritorna i tentativi. */
  async function play(e) {
    for (let n = 1; ; n++) {
      assert.ok(n <= TRIES, `${e.id} non riesce in ${TRIES} tentativi`);
      let ok = null;
      for (let race = 0; race < (e.kind === 'gemma' ? 4 : 1); race++) {
        await page.waitForFunction(() => tpk.screen === 'race' && ['intro', 'run'].includes(tpk.current.state), null, { timeout: 60000 }); await g.wait(500);
        if (await g.at() === 'race:intro') { await g.wait(500); await once(`inizio-${e.kind}`); await g.key('Escape'); await g.wait(200); if (await g.at() === 'race:intro') await g.key('Enter'); }
        await g.until('race:run'); await once(`gara-${e.kind}`);
        const place = await page.evaluate(([l, a]) => pilota.driveRace(l, a), [level, n]);
        await g.wait(1200); for (let i = 0; i < 12 && await g.at() !== 'race:results'; i++) { await g.key('Enter'); await g.wait(250); }
        await g.until('race:results'); await g.wait(400);
        await page.waitForFunction(() => tpk.current.session.earned, null, { timeout: 60000 });   // all'ultima gara di una coppa il premio aspetta gli arrivi che contano
        const res = await page.evaluate(() => { const r = tpk.current.session.earned.rewards[0].items; return { got: r.filter((i) => i.kind !== 'monete').map((i) => `${i.kind}:${i.id}`), choices: tpk.current.choices }; });
        ok = { place, ...res }; await once(`esito-${e.kind}-${res.got.length ? 'vinto' : 'perso'}`);
        if (e.kind !== 'gemma') await choose(ok.choices);
        else await g.key('Enter');
        if (e.kind === 'gemma') { await g.until('standings'); await g.key('Enter'); await g.wait(400); await once(`classifica-${race}`); if (race < 3) await g.key('Enter'); }
      }
      if (e.kind === 'gemma') { ok.choices = await page.evaluate(() => tpk.current.choices); await choose(ok.choices); }
      log.push(`${e.id} ${ok.place}° ${ok.got.join(' ')}`); console.log(`${Math.round((Date.now() - t0) / 1000)} s  ${log.at(-1)}  → ${ok.choices.includes('slow') ? 'slow' : ok.choices[0]}`);
      if (ok.choices[0] !== 'again') return n;
    }
  }

  /** Tutte le scene fino alla terra: ogni pagina si guarda, e un kart nuovo si prova. */
  async function collect() {
    for (let i = 0; i < 40; i++) {
      await page.waitForFunction(() => tpk.screen !== 'race' || tpk.current.state !== 'results', null, { timeout: 30000 }); await g.wait(500);
      const s = await page.evaluate(() => tpk.screen);
      if (s === 'land' || s === 'giro') return s;
      if (s === 'prize') {
        await g.wait(1500);
        const p = await page.evaluate(() => { const x = tpk.current.page, y = x.prize ?? x.gate; return { kind: y.kind, id: y.id, prize: !!x.prize, left: tpk.current.left }; });
        await once(`premio-${p.kind}-${p.prize ? 'preso' : 'aperto'}`);
        if (p.kind === 'kart' && p.prize && !shots.has('prova-kart')) {
          await g.key('Enter'); await g.until('race:run'); await once('prova-kart'); await g.key('Escape'); await g.wait(200); await g.key('ArrowUp', 'Enter'); await g.until('prize');
          assert.equal(await page.evaluate(() => tpk.current.page.prize.id), p.id, 'dopo il giro di prova si torna alla scena del kart');
        }
        if (p.kind === 'kart' && p.prize) { await g.wait(900); await g.key('ArrowRight', 'Enter'); assert.equal(await page.evaluate(() => tpk.app.save.active.profile.picks[0].body), p.id); } else await g.key('Enter');
      } else if (s === 'finale') {
        await page.waitForFunction(() => tpk.screen !== 'finale' || tpk.current.ready, null, { timeout: 60000 }); await g.wait(2600); await once(`podio-${await page.evaluate(() => tpk.app.flow.giro.giro.final)}`);
        await g.key('Enter');
        for (let q = 0; q < 14 && await page.evaluate(() => tpk.screen) === 'finale'; q++) { await g.wait(500); await once(`saluto-${await page.evaluate(() => tpk.current.step ?? 0)}`); await g.key('Enter'); }
      }
    }
    throw new Error('le scene dei premi non finiscono');
  }

  let raced = 0, tries = 0, miles = 0;
  for (;;) {
    const e = await next();
    if (!e || (how === 'corta' && e.land !== 'terracasa')) break;
    const at = (await state()).land;
    if (e.land !== at) {
      // Tra la seconda e la terza terra si passa dalla prima, se non c'è una porta diretta.
      const to = await page.evaluate((l) => (tpk.current.session.track.doors.some((d) => d.to === l) ? l : 'terracasa'), e.land);
      miles += await reach(to);
      await page.waitForFunction((l) => tpk.screen === 'land' && tpk.current.land === l && tpk.current.state === 'run', to, { timeout: 60000 }); await g.wait(900);
      continue;
    }
    miles += await reach(await gateOf(e.id)); await g.wait(350);
    if (await page.evaluate(() => tpk.screen === 'land' && tpk.current.menu.open)) {
      // Più prove allo stesso portale: si scende fino a quella voluta.
      for (let i = 0; i < 4 && await page.evaluate(() => tpk.current.menu.sel) !== e.id; i++) await g.key('ArrowDown');
      await g.key('Enter');
    }
    const n = await play(e); raced++; tries += n;
    if (await collect() === 'giro') { await g.wait(1200); await once('conti'); if (how !== 'tutto' || !(await page.evaluate(() => campagna.goalOf(tpk.app.flow.giro.giro)))) break; await g.key('Enter'); }
    await landed(); await once(`terra-${raced}`); await restorePace();
  }
  const { giro, coins, title } = await state();
  console.log(JSON.stringify({ prove: raced, tentativi: tries, rallentate: slowed, minutiNelleTerre: Math.round(miles / 6) / 10, giro: { ...giro, seen: undefined }, coins, title, percentuale: await page.evaluate(() => campagna.guideOf(tpk.app.flow.giro.giro).percent) }));
  if (how === 'corta') { assert.ok(giro.rivals[B1] && Object.keys(giro.trophies).length >= 4); assert.equal(await page.evaluate(() => campagna.guideOf(tpk.app.flow.giro.giro).door('terraestrema').open), true); } else assert.equal(giro.final, 2, 'si arriva al finale vero');
  // Fuori dal Giro i boss non portano le loro mosse.
  if (await page.evaluate(() => tpk.screen) === 'land') { await g.key('Escape'); await g.wait(300); await g.key('ArrowUp', 'Enter'); await g.until('giro'); await once('riepilogo'); }
  await g.key('Escape'); await g.until('main'); await g.key('ArrowDown', 'Enter'); await g.wait(400); await g.key('Enter'); await g.until('class'); await g.key('Enter'); await g.until('driver'); await g.key('Enter', 'Enter', 'Enter'); await g.wait(700);
  for (let i = 0; i < 4 && !(await g.at()).startsWith('race'); i++) { await g.key('Enter'); await g.wait(900); }
  await g.until('race:intro');
  assert.equal(await page.evaluate(() => tpk.current.session.race.karts.filter((k) => k.duel).length), 0, 'in una coppa normale nessuno ha le mosse di un boss');
  if (how === 'tutto') assert.ok(await page.evaluate(() => campagna.guideOf(tpk.app.flow.giro.giro).percent) >= 100);
});
