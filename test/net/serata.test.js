// In LAN: squadre scelte in sala, serata di quattro prove con chi cade, chi arriva tardi e chi ospita che se ne va.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { ARENAS, CUPS, POINTS, TEAMS } from '../../shared/constants.js';
import { NIGHT, NIGHT_ID, nightCup, nightKarts } from '../../shared/night.js';
import { DEFAULT_SETTINGS, STAGE, cleanTeam, mergeSettings } from '../../shared/net/protocol.js';
import { TEAM_MAX, dealTeams, seatPeople, snakeTeams, teamKarts } from '../../shared/net/teams.js';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
async function start(t, times = {}) {
  const app = createGameServer({ root, sim: { createRace }, times: { after: 60, results: 60000, ...times } }), port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  return { port, room: app.room };
}
const enter = async (port, ...names) => { const out = []; for (const name of names) out.push(await createTestClient(port, { name, code: `${name.toLowerCase()}${'x'.repeat(16)}`.slice(0, 16) }).join()); return out; };
const racing = async (room, what = 'partenza') => { await until(() => room.stage === STAGE.RACE, 9000, what); const { race } = room.match; race.phase = 'racing'; race.goTick = race.tick; return race; };
const member = (room, name) => [...room.members.values()].find((m) => m.name === name);
const drop = (room, name) => member(room, name).conn.ws.terminate();
/** Il computer si spegne: nessun saluto e nessun rientro automatico. */
const vanish = async (room, c, name) => { drop(room, name); await until(() => c.conn.status !== 'dentro', 2000, 'caduta'); c.conn.close(); };
const count = (list, t) => list.filter((v) => v === t).length;
/** Chiude la prova in corso con `first` davanti a tutti (o con la sua squadra vincente). */
async function close(room, first) {
  const race = room.match.race, { rules } = race.config, k = race.karts.find((o) => o.name === first), rest = race.karts.filter((o) => o !== k);
  if (rules?.teams) { k.score = 9; race.timeLeft = 1; }
  else if (rules?.knockout) { rest.forEach((o, i) => { o.out = true; o.outRound = 3; o.prog = 1000 - i; }); k.finished = true; k.finishTick = race.tick; race.finishOrder = [k.idx]; }
  else [k, ...rest].forEach((o, n) => { o.finished = true; o.finishTick = race.tick + n; race.finishOrder[n] = o.idx; });
  await until(() => room.stage === STAGE.RESULTS || room.stage === STAGE.LOBBY, 5000, 'risultati');
}

test('le squadre: chi sceglie resta dove ha scelto, gli altri pareggiano, i bot completano', () => {
  assert.deepEqual(seatPeople([1, 1, null, null, null]), [1, 1, 0, 0, 0]);
  assert.equal(count(seatPeople(Array(9).fill(0)), 0), TEAM_MAX, 'più di sei non ci stanno');
  assert.deepEqual([teamKarts([0, 0, 0], 4), teamKarts([0, 1], 7), teamKarts([0, 0, 0, 0, 0, 0, 1], 0), teamKarts([0], 12)], [6, 8, 7, 12]);
  const bots = [0.9, 0.7, 0.6, 0.6, 0.5].map((skill, i) => ({ id: `b${i}`, bot: true, skill })), all = dealTeams([{ id: 'u1', want: 1 }], bots);
  assert.deepEqual([count(all.map((d) => d.team), 0), all[0].team, 'want' in all[0]], [3, 1, false]);
  const power = [0, 1].map((t) => all.filter((d) => d.bot && d.team === t).reduce((n, d) => n + d.skill, 0)); assert.ok(Math.abs(power[0] / 3 - power[1] / 2) < 0.2, 'bravura pareggiata');
  for (const n of [4, 6, 8, 10, 12]) for (const p of [1, 2, 3, 4]) {
    const line = Array.from({ length: n }, (_, i) => ({ id: i, bot: i % n >= p })), teams = snakeTeams(line);
    assert.equal(count(teams, 0), n / 2); assert.ok(Math.abs(count(teams.slice(0, p), 0) - count(teams.slice(0, p), 1)) <= 1, 'persone divise alla pari');
  }
  assert.deepEqual([0, 1, 2, '1', undefined, null].map(cleanTeam), [0, 1, null, null, null, null]);
});

test('la serata: quattro prove, piste sempre diverse prese da coppe diverse, un\'arena per le squadre', () => {
  assert.deepEqual(NIGHT.map((e) => e.id), ['gara', 'eliminazione', 'senzaoggetti', 'squadre']);
  const seen = new Set();
  for (let s = 1; s < 200; s++) {
    const c = nightCup(s); c.tracks.forEach((x) => seen.add(x));
    assert.equal(new Set(c.tracks.slice(0, 3).map((id) => CUPS.find((k) => k.tracks.includes(id)).id)).size, 3); assert.ok(ARENAS.some((a) => a.id === c.tracks[3]));
  }
  assert.equal(seen.size, 15); assert.deepEqual(nightCup(5), nightCup(5));
  assert.deepEqual([nightKarts(0, 1), nightKarts(7, 2), nightKarts(4, 9), nightKarts(12, 12), nightKarts(4, 11)], [4, 8, 10, 12, 12]);
  assert.equal(mergeSettings(DEFAULT_SETTINGS, { mode: 'serata' }).mode, 'serata');
});

test('squadre in LAN: si sceglie in sala, i bot pareggiano, lo stesso stato arriva a tutti', async (t) => {
  const { port, room } = await start(t), [a, b, c] = await enter(port, 'Anna', 'Bruno', 'Carla');
  a.send({ t: 'settings', s: { mode: 'squadre', fill: 0 } }); a.send({ t: 'team', v: 0 }); b.send({ t: 'team', v: 0 }); c.send({ t: 'team', v: 0 });
  await until(() => a.room.members.every((m) => m.team === 0) && a.room.settings.mode === 'squadre');
  a.send({ t: 'start', force: true }); await until(() => a.notices.some((n) => /altra squadra/.test(n.text)), 2000, 'avviso'); assert.equal(room.stage, STAGE.LOBBY, 'tutti da una parte e senza bot non si gioca');
  c.send({ t: 'team', v: 1 }); a.send({ t: 'settings', s: { fill: 4 } }); await until(() => room.settings.fill === 4 && member(room, 'Carla').team === 1);
  a.send({ t: 'start', force: true });
  const race = await racing(room), team = (n) => race.karts.find((k) => k.name === n).team;
  assert.deepEqual([race.config.mode, race.karts.length, team('Anna'), team('Bruno'), team('Carla')], ['battle', 4, 0, 0, 1]);
  assert.equal(count(race.karts.map((k) => k.team), 1), 2); assert.ok(race.karts.every((k) => k.color === TEAMS[k.team].color));
  await until(() => c.session?.race.tick > 5 && a.session?.race.tick > 5, 5000, 'istantanee');
  race.karts.find((k) => k.name === 'Carla').score = 3;
  await until(() => a.session.race.karts.find((k) => k.name === 'Carla').score === 3, 3000, 'punti in rete');
  assert.equal(a.session.race.karts[a.session.race.standings()[0]].name, 'Carla', 'classifica di squadra anche sul suo computer');
  // Chi cade resta in pista, sempre nella sua squadra; rientrando riparte.
  drop(room, 'Bruno'); const kart = race.karts.find((k) => k.name === 'Bruno'); await until(() => kart.gone, 3000, 'scollegato'); assert.deepEqual([kart.bot, kart.team], [false, 0]);
  await until(() => b.conn.status === 'dentro' && !kart.gone, 6000, 'Bruno di nuovo alla guida');
  await close(room, 'Carla'); await until(() => a.room.results && a.outcomes.length, 3000, 'risultati');
  assert.equal(a.room.results.teams.win, 1); assert.deepEqual(a.outcomes[0].o.rows.slice(0, 2).map((r) => r.team), [1, 1]);
});

test('una serata intera: punti sommati, squadre dalla classifica, esito dell\'ultima prova col posto finale', async (t) => {
  const { port, room } = await start(t), [a, b, c] = await enter(port, 'Anna', 'Bruno', 'Carla');
  a.send({ t: 'settings', s: { mode: 'serata', fill: 5, items: true } }); await until(() => room.settings.mode === 'serata'); a.send({ t: 'start', force: true });
  const first = ['Bruno', 'Anna', 'Bruno', 'Bruno'], kinds = [], tracks = [];
  for (let i = 0; i < 4; i++) {
    const race = await racing(room, `prova ${i + 1}`), { config } = race; kinds.push([Object.keys(config.rules || {})[0] || '', config.items]); tracks.push(config.trackId);
    const msg = JSON.parse(a.raw.findLast((r) => r.startsWith('{"t":"start"'))); assert.deepEqual(msg.cup, { id: NIGHT_ID, round: i, total: 4 });
    assert.equal(race.karts.length, 6, 'numero pari');
    if (i === 3) {
      const team = (n) => race.karts.find((k) => k.name === n).team, order = room.cup.table.filter((r) => !r.bot).map((r) => r.name);
      assert.equal(count(race.karts.map((k) => k.team), 0), 3); assert.notEqual(team(order[0]), team(order[1])); assert.equal(team(order[1]), team(order[2]), 'il primo contro il secondo e il terzo');
    }
    await close(room, first[i]); assert.equal(room.stage, STAGE.RESULTS); assert.equal(room.cup.round, i + 1);
    if (i < 3) { a.send({ t: 'next' }); await until(() => room.stage !== STAGE.RESULTS); }
  }
  assert.deepEqual(kinds, [['', true], ['knockout', true], ['', false], ['teams', true]]); assert.equal(new Set(tracks).size, 4);
  const top = room.cup.table[0]; assert.equal(top.name, 'Bruno'); assert.equal(top.places.length, 4); assert.ok(top.body, 'il podio disegna il suo kart');
  assert.ok(room.cup.table.every((r) => !Object.values(TEAMS).some((x) => x.color === r.color)), 'sul podio ognuno ha di nuovo i suoi colori');
  assert.equal(room.cup.table.reduce((n, r) => n + r.points, 0), 4 * POINTS.slice(0, 6).reduce((x, y) => x + y, 0));
  await until(() => c.outcomes.length === 4, 3000, 'esiti'); const last = c.outcomes[3].o; assert.equal(last.context.cup.id, NIGHT_ID); assert.equal(last.context.cup.last, true); assert.equal(last.rows.find((r) => r.name === 'Bruno').cup.place, 1);
  await until(() => c.room.cup?.round === 4, 2000, 'podio a tutta la stanza'); a.send({ t: 'next' }); await until(() => room.stage === STAGE.LOBBY); assert.equal(room.cup, null); b.stop();
});

test('serata: chi ospita cade tra una prova e l\'altra, i suoi punti lo aspettano e intanto comanda un altro', async (t) => {
  const { port, room } = await start(t, { grace: 150 }), [a, b] = await enter(port, 'Anna', 'Bruno');
  a.send({ t: 'settings', s: { mode: 'serata', fill: 4 } }); await until(() => room.settings.mode === 'serata'); a.send({ t: 'start', force: true });
  await racing(room); await close(room, 'Anna'); const points = room.cup.table.find((r) => r.name === 'Anna').points, id = member(room, 'Anna').id, { token } = a;
  await vanish(room, a, 'Anna');
  await until(() => room.hostId === member(room, 'Bruno').id, 2000, 'nuovo ospite'); await until(() => b.notices.some((n) => /l'host sei tu/.test(n.text || '')), 2000, 'lo sa');
  await sleep(500); assert.equal(room.members.get(id)?.name, 'Anna', 'passato il tempo di grazia il posto resta'); assert.equal(room.cup.table.find((r) => r.name === 'Anna').points, points);
  b.send({ t: 'next' }); const race = await racing(room, 'seconda prova'); assert.ok(!race.karts.some((k) => k.name === 'Anna'), 'al suo posto corre un bot'); assert.equal(race.karts.length, 4);
  await close(room, 'Bruno'); assert.equal(room.cup.table.find((r) => r.name === 'Anna').points, points);
  // Torna col suo gettone: stesso posto, stessi punti, e corre la terza.
  const back = await createTestClient(port, { name: 'Anna', token }).join(); assert.equal(back.conn.me, id); assert.equal(room.hostId, id, 'e di nuovo host');
  back.send({ t: 'next' }); const third = await racing(room, 'terza prova'); assert.ok(third.karts.some((k) => k.name === 'Anna')); await close(room, 'Anna');
  assert.equal(room.cup.table.find((r) => r.name === 'Anna').points, points + POINTS[0]);
  // Finita la serata nessun posto resta occupato da chi non c'è.
  drop(room, 'Anna'); back.stop(); await until(() => room.hostId === member(room, 'Bruno').id); b.send({ t: 'stop' }); await until(() => room.stage === STAGE.LOBBY); await until(() => room.members.size === 1, 3000, 'posto liberato');
});

test('serata: chi ospita cade durante il caricamento e durante la prova, e si va avanti lo stesso', async (t) => {
  const { port, room } = await start(t, { load: 1500 }), [a, b, c] = await enter(port, 'Anna', 'Bruno', 'Carla');
  a.send({ t: 'settings', s: { mode: 'serata', fill: 4 } }); await until(() => room.settings.mode === 'serata');
  b.paused = true; a.send({ t: 'start', force: true }); await until(() => room.stage === STAGE.LOADING, 3000, 'caricamento'); await vanish(room, a, 'Anna');
  await until(() => room.hostId === member(room, 'Bruno').id, 2000); b.paused = false;
  const race = await racing(room), anna = race.karts.find((k) => k.name === 'Anna'); await until(() => anna.gone, 6000, 'Anna ferma in griglia');
  drop(room, 'Bruno'); await until(() => room.hostId === member(room, 'Carla').id, 2000, 'comanda Carla'); await until(() => b.conn.status === 'dentro', 5000, 'Bruno rientra'); assert.equal(room.stage, STAGE.RACE);
  await close(room, 'Carla'); assert.equal(room.stage, STAGE.RESULTS); assert.equal(room.cup.table.length, 4); assert.ok(room.cup.table.some((r) => r.name === 'Anna'), 'ha corso, quindi ha i suoi punti');
  c.send({ t: 'next' }); await racing(room, 'seconda prova');
});

test('serata: da soli si può ricaricare la pagina in classifica; se non torna nessuno la stanza si libera', async (t) => {
  const { port, room } = await start(t, { grace: 100, results: 1500 }), [a] = await enter(port, 'Anna');
  a.send({ t: 'settings', s: { mode: 'serata', fill: 4 } }); await until(() => room.settings.mode === 'serata'); a.send({ t: 'start', force: true });
  await racing(room); await close(room, 'Anna'); const { token } = a; await vanish(room, a, 'Anna'); await sleep(400); assert.equal(room.cup?.round, 1, 'la serata aspetta');
  const back = await createTestClient(port, { name: 'Anna', token }).join(); assert.equal(back.room.cup.table[0].name, 'Anna'); assert.equal(room.hostId, back.conn.me);
  await racing(room, 'seconda prova, partita da sola'); await close(room, 'Anna'); await vanish(room, back, 'Anna');
  await until(() => room.stage === STAGE.LOBBY && !room.cup, 5000, 'chiusa'); await until(() => room.members.size === 0, 3000, 'vuota');
});

test('serata: chi arriva a metà gioca dalla prova dopo al posto di un bot, e chi esce del tutto lascia la classifica', async (t) => {
  const { port, room } = await start(t), [a, b] = await enter(port, 'Anna', 'Bruno');
  a.send({ t: 'settings', s: { mode: 'serata', fill: 4 } }); await until(() => room.settings.mode === 'serata'); a.send({ t: 'start', force: true });
  await racing(room); const [c] = await enter(port, 'Carla'); await close(room, 'Bruno');
  a.send({ t: 'next' }); const race = await racing(room, 'seconda prova'); assert.equal(race.karts.length, 4); assert.ok(race.karts.some((k) => k.name === 'Carla')); await close(room, 'Carla');
  assert.equal(room.cup.table.find((r) => r.name === 'Carla').points, POINTS[0]); assert.equal(room.cup.table.filter((r) => r.bot).length, 1);
  b.send({ t: 'leave' }); await until(() => !room.cup.table.some((r) => r.name === 'Bruno'), 2000, 'uscito'); c.stop();
});

test('serata: chi ha chiuso la pagina ritrova posto e punti col codice del suo account, senza doppioni in classifica', async (t) => {
  const { port, room } = await start(t), [a, b] = await enter(port, 'Anna', 'Bruno'), id = member(room, 'Bruno').id, code = `bruno${'x'.repeat(11)}`;
  a.send({ t: 'settings', s: { mode: 'serata', fill: 4 } }); await until(() => room.settings.mode === 'serata'); a.send({ t: 'start', force: true });
  await racing(room); await close(room, 'Bruno'); await vanish(room, b, 'Bruno');
  a.send({ t: 'next' }); await racing(room, 'seconda prova'); await close(room, 'Anna'); assert.equal(room.cup.table.find((r) => r.name === 'Bruno').points, POINTS[0]);
  const back = await createTestClient(port, { name: 'Bruno', code }).join(); assert.equal(back.conn.me, id, 'pagina nuova, senza gettone');
  assert.equal(room.members.size, 2); a.send({ t: 'next' }); await racing(room, 'terza prova'); await close(room, 'Bruno');
  assert.equal(room.cup.table.find((r) => r.name === 'Bruno').points, 2 * POINTS[0]); assert.equal(room.cup.table.length, 4);
  // Lo stesso account aperto in due pagine insieme: la seconda è un'altra persona, non caccia la prima.
  const twin = await createTestClient(port, { name: 'Bruno', code }).join(); assert.notEqual(twin.conn.me, id); assert.equal(back.conn.status, 'dentro');
});
