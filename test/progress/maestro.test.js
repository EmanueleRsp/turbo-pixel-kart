// I fantasmi del maestro: sono prove vere, col tempo della medaglia, e chi gioca li può rifare coi comandi che ha.
import '../menu/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHARACTERS, FREE_KARTS, TRACKS } from '../../shared/constants.js';
import { medalTimes, MASTER } from '../../shared/progress/medals.js';
import { getTrack } from '../../shared/track/index.js';
const { createGhost } = await import('../../client/game/ghost.js');

test('ogni pista ha il suo maestro: parte dalla linea, finisce tre giri nel tempo della medaglia e usa un kart di tutti', () => {
  for (const { id, laps } of TRACKS) {
    const file = readFileSync(new URL(`../../client/data/maestro/${id}.json`, import.meta.url), 'utf8'), packed = JSON.parse(file), g = createGhost(packed), track = getTrack(id), time = medalTimes(id)[MASTER - 1];
    assert.ok(g, id); assert.equal(g.total, time, `${id}: il fantasma e la medaglia sono la stessa prova`); assert.ok(file.length < 40_000, `${id}: ${file.length}`);
    assert.ok(CHARACTERS.some((c) => c.id === g.char) && FREE_KARTS.some((k) => k.id === g.body), id);
    const start = g.at(0), grid = track.starts[0]; assert.ok(Math.hypot(start.x - grid.x, start.y - grid.y) < 60, `${id}: parte dalla griglia`);
    assert.equal(g.at(time - 8).ended, false); assert.equal(g.at(time + 8).ended, true); assert.ok(g.tickAt(track.lapUnit * (laps - 1)) < time * 0.8, `${id}: percorre i giri`);
  }
});
