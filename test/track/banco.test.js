// Lo strumento che mette alla prova una pista: vede i cambi, i preavvisi e i bot fermi, e una pista rotta non passa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { runLab } from '../../tools/track-lab.mjs';
import { respawnProblems, stateProblems } from '../../tools/track-checks.mjs';
import { SURF } from '../../shared/constants.js';
import { buildStates } from '../../shared/track/index.js';
import { ANELLO } from './anello.js';

const tool = new URL('../../tools/track-lab.mjs', import.meta.url).pathname;

test('una gara del banco di prova: tutti arrivano, due cambi, preavviso di circa dieci secondi, nessuno fermo', () => {
  for (const mirror of [false, true]) {
    const r = runLab({ track: 'prato', cc: 150, mirror, seed: 9 });
    assert.equal(r.finished, 12); assert.deepEqual(r.changes, [2, 3]); assert.deepEqual(r.stuck, []);
    for (const w of r.warns) assert.ok(w > 6 && w < 20, `preavviso ${w}`);
    assert.deepEqual(r, runLab({ track: 'prato', cc: 150, mirror, seed: 9 }));
  }
});

test('le regole accettano una pista sana e rifiutano salto impossibile, vuoto con acqua, scatola nel vuoto e partenza spostata', () => {
  assert.deepEqual(stateProblems(buildStates(ANELLO)), []);
  const change = (fn) => { const d = structuredClone(ANELLO); fn(d.states[2]); return buildStates(d); };
  const far = change((c) => { c.add.jumps = [{ u: 5.5, gap: 900, power: 120, surf: SURF.WATER }]; });
  assert.ok(respawnProblems(far[1], { ccs: [100] }).some((p) => /ricade|non passa/.test(p)));
  const both = change((c) => { c.add.jumps.push({ u: 5.5, gap: 120, power: 200, surf: SURF.VOID }); });
  assert.ok(stateProblems(both).some((p) => p.includes('vuoto e acqua')));
  const box = change((c) => { c.add.jumps = [{ u: 3.45, ds: -60, gap: 190, surf: SURF.WATER, cover: [-1, 0.45], power: 190 }]; delete c.off; });
  assert.ok(stateProblems(box).some((p) => p.includes('scatola')), stateProblems(box).join('; '));
  const start = change((c) => { c.set = { ...c.set, zones: [{ from: 0, to: 0.4, surf: SURF.ICE }] }; });
  assert.ok(stateProblems(start).some((p) => p.includes('partenza')));
});

test('da riga di comando: id sconosciuto rifiutato, pista buona accettata', () => {
  const run = (...a) => spawnSync(process.execPath, [tool, ...a], { encoding: 'utf8' });
  assert.equal(run('inesistente').status, 1);
  const ok = run('prato', '--semi=3', '--cc=150', '--processi=1');
  assert.equal(ok.status, 0, ok.stdout); assert.match(ok.stdout, /BUONA/);
});
