// Rende davvero l'audio in Chromium. Saltata dove Chromium non c'è.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './browser.mjs';

test('brani, stacchi, motori ed effetti resi da WebAudio', { timeout: 240000 }, async (t) => {
  const p = await openPage('/test/audio/page.html');
  if (!p) return t.skip('Chromium non disponibile');
  try {
    await p.page.waitForFunction(() => window.T);
    const names = await p.page.evaluate(() => ({ songs: T.songs, jingles: T.jingles }));
    const louds = [];
    const jobs = [...names.songs.map((s) => [s, false]), ['vulcano', true], ['bosco', true], ...names.jingles.map((j) => [j, false])];
    // Il rendering gira fuori dal filo principale: tutti insieme costano quanto i core disponibili.
    const results = await p.page.evaluate((list) => Promise.all(list.map(([a, b]) => T.song(a, b))), jobs);
    for (const [i, r] of results.entries()) {
      const [k, final] = jobs[i];
      assert.ok(r.peak < 0.97, `${k}: satura (${r.peak})`);
      assert.ok(r.rms > 0.05 && r.minSecond > 0.04, `${k}: troppo piano (${r.rms}, ${r.minSecond})`);
      assert.ok(Math.abs(r.dc) < 0.01, `${k}: continua ${r.dc}`);
      if (!r.seam) continue;
      assert.ok(r.seam.jump <= r.jump && r.seam.jump < 0.45, `${k}: scatto nel giro (${r.seam.jump})`);
      assert.ok(r.afterSeam > r.start * 0.6 && r.afterSeam < r.start * 1.7, `${k}: il secondo giro non riprende come il primo`);
      if (!final) louds.push(r.loud);
    }
    assert.ok(Math.max(...louds) / Math.min(...louds) < 1.6, `brani con volumi diversi: ${louds.map((l) => l.toFixed(3))}`);
    const idle = await p.page.evaluate(() => T.engine({ speed: 0 })), fast = await p.page.evaluate(() => T.engine({ speed: 300 }));
    assert.ok(idle.rms > 0.005 && fast.rms > idle.rms * 1.3 && fast.peak < 0.5);
    const c = await p.page.evaluate(() => T.chaos());
    assert.ok(c.peak < 0.971, `tutto insieme satura: ${c.peak}`);
    assert.deepEqual(p.errors, []);
  } finally { await p.close(); }
});

test('dal vivo: sblocco, stella, ultimo giro, raffica, silenzio, sospensione', { timeout: 60000 }, async (t) => {
  const p = await openPage('/test/audio/live.html');
  if (!p) return t.skip('Chromium non disponibile');
  try {
    await p.page.waitForFunction(() => window.ok);
    const r = await p.page.evaluate(() => window.run());
    assert.equal(r.ready, true);
    for (const k of ['musicLevel', 'star', 'finalLap', 'burst']) assert.ok(r[k] > 0.05 && r[k] < 0.98, `${k}: ${r[k]}`);
    assert.ok(r.silence < 0.01, `dopo music(null): ${r.silence}`);
    assert.equal(r.suspended, 'suspended'); assert.equal(r.resumed, 'running');
    assert.ok(r.muted < 0.005, `a volume zero: ${r.muted}`);
    assert.deepEqual(p.errors, []);
  } finally { await p.close(); }
});
