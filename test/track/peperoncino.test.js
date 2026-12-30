// Le quattro piste della Coppa Peperoncino: durata, cadute, terza scintilla e cambi a ogni giro, misurati in gare vere di soli bot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CUPS } from '../../shared/constants.js';
import { trackStates } from '../../shared/track/index.js';
import { runLab } from '../../tools/track-lab.mjs';

const tracks = CUPS.find((c) => c.id === 'peperoncino').tracks, SEEDS = [11, 12, 13, 14, 15, 16];
const median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], sum = (l) => l.reduce((a, b) => a + b, 0);

for (const track of tracks) test(`${track}: gara da 95-110 s a 150cc, poche cadute, terza scintilla raggiunta`, () => {
  const races = SEEDS.map((seed) => runLab({ track, cc: 150, mirror: false, seed })), slow = runLab({ track, cc: 100, mirror: false, seed: 14 });
  const mid = median(races.flatMap((r) => r.times));
  assert.ok(mid > 92 && mid < 112, `mediana ${mid.toFixed(1)} s`);   // sei gare sole: due o tre secondi di gioco attorno all'obiettivo
  assert.ok(sum(races.map((r) => r.falls.length)) / races.length / 12 < 2); assert.ok(slow.falls.length / 12 < 1);
  assert.ok(sum(races.map((r) => r.sparks.length)) >= 3, 'nessuno arriva alla terza scintilla');
  for (const r of [...races, slow]) { assert.equal(r.finished, 12); assert.deepEqual(r.stuck, []); assert.deepEqual(r.changes, [2, 3]); }
});

test('ognuna ha tre giri diversi e, dal secondo, una scorciatoia o una strada nuova', () => {
  for (const id of tracks) {
    const states = trackStates(id);
    assert.equal(new Set(states).size, 3, id);
    assert.ok(states[1].shortcuts.some((c) => !c.needsBoost && !states[0].shortcuts.some((q) => q.id === c.id && !q.needsBoost)), id);
  }
});
