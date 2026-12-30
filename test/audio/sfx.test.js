import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { SFX, SFX_ALIAS } = await import('../../client/audio/sfx-defs.js');
const { renderSound } = await import('../../client/audio/dsp.js');
const { DRUMS } = await import('../../client/audio/drums.js');
const { MAP, SILENT, soundFor } = await import('../../client/audio/events.js');
const { spatial, HEAR_DIST } = await import('../../client/audio/spatial.js');
const { engineState } = await import('../../client/audio/motors.js');
const { createAudio } = await import('../../client/audio/index.js');
const { ITEM_IDS, SURF } = await import('/shared/constants.js');
const SR = 22050;

const EVENTS = `countdown go rocketStart stall hop driftStart driftLevel miniTurbo boost trick land bump wall fall respawn slipstream glideStart
  glideEnd antigravBoost boxHit itemGot itemUse itemHit blocked coin coinsLost explosion shellBounce entityGone lightning ink starStart starEnd
  bulletStart bulletEnd horn honk steal plantBite lap finalLap finish wrongWay raceOver balloonLost balloonStolen eliminated redWarning blueWarning trackWarn trackChange letter crate crystal powerUp portal door ring`.split(/\s+/);

test('ogni suono si sente, non satura, comincia e finisce senza scatti', () => {
  for (const [name, def] of Object.entries({ ...SFX, ...DRUMS })) {
    const d = renderSound(def, SR);
    let peak = 0, sq = 0;
    for (const v of d) { assert.ok(Number.isFinite(v), name); peak = Math.max(peak, Math.abs(v)); sq += v * v; }
    assert.ok(peak <= 1.0001 && peak > 0.1, `${name}: picco ${peak}`);
    assert.ok(Math.sqrt(sq / d.length) > 0.01, `${name}: quasi muto`);
    assert.ok(Math.abs(d[d.length - 1]) < 0.02, `${name}: finisce con uno scatto`);
    assert.ok(d.length / SR <= 1.3, `${name}: troppo lungo`);
  }
});

test('i suoni sono distinti tra loro', () => {
  const prints = Object.entries(SFX).map(([n, def]) => {
    const d = renderSound(def, SR), f = [d.length / SR];
    for (let i = 0; i < 6; i++) {
      let z = 0, e = 0; const a = Math.floor((d.length * i) / 6), b = Math.floor((d.length * (i + 1)) / 6);
      for (let j = a + 1; j < b; j++) { z += d[j] * d[j - 1] < 0; e += d[j] * d[j]; }
      f.push((z / (b - a)) * 4, Math.sqrt(e / (b - a)));
    }
    return [n, f];
  });
  for (let i = 0; i < prints.length; i++) for (let j = i + 1; j < prints.length; j++) {
    const d = Math.hypot(...prints[i][1].map((v, k) => v - prints[j][1][k]));
    assert.ok(d > 0.02, `${prints[i][0]} e ${prints[j][0]} sono uguali`);
  }
});

test('ogni evento del contratto ha un suono o è dichiarato muto', () => {
  const karts = [{ x: 0, y: 0, ang: 0 }, { x: 100, y: 0, ang: 0 }], ctx = { karts, localIdxs: [0], theme: 'prato' };
  const samples = { boost: { kind: 'pad' }, itemUse: { item: 'disco' }, coinsLost: { n: 2 }, crate: { s: 2, left: 5 } };
  for (const type of EVENTS) {
    if (SILENT.includes(type)) continue;
    assert.ok(MAP[type], type);
    const s = soundFor({ type, k: 0, lv: 1, ...samples[type] }, ctx);
    assert.ok(s && SFX[s.name], `${type} → ${s?.name}`);
    assert.ok(s.vol > 0 && s.vol <= 1 && s.rate > 0.5 && s.rate < 2);
  }
  for (const item of ITEM_IDS) { const s = soundFor({ type: 'itemUse', k: 0, item }, ctx); assert.ok(!s || SFX[s.name], item); }
  for (const kind of ['spin', 'tumble', 'squash', 'zap']) assert.ok(SFX[soundFor({ type: 'itemHit', k: 0, kind }, ctx).name]);
  assert.equal(soundFor({ type: 'fall', k: 0, surf: SURF.WATER }, { ...ctx, theme: 'vulcano' }).name, 'lava');
  assert.equal(soundFor({ type: 'fall', k: 0, surf: SURF.VOID }, ctx).name, 'caduta');
  assert.equal(soundFor({ type: 'lap', k: 1 }, ctx), null, 'il giro altrui non suona');
  for (const to of Object.values(SFX_ALIAS)) assert.ok(SFX[to], to);
});

test('nessun nome di suono è scritto due volte: il secondo coprirebbe il primo in silenzio', () => {
  const src = readFileSync(new URL('../../client/audio/sfx-defs.js', import.meta.url), 'utf8'), names = [...src.matchAll(/^  (\w+): \{ g:/gm)].map((m) => m[1]);
  assert.ok(names.length > 60);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test('distanza e lato', () => {
  const me = [{ x: 0, y: 0, ang: 0 }];             // guarda verso +x: destra = +y
  const near = spatial(60, 0, me), far = spatial(700, 0, me);
  assert.ok(near.vol > far.vol && far.vol > 0);
  assert.equal(spatial(HEAR_DIST + 1, 0, me).vol, 0);
  assert.ok(spatial(0, 200, me).pan > 0.3 && spatial(0, -200, me).pan < -0.3);
  const two = [me[0], { x: 1000, y: 0, ang: 0 }];
  assert.ok(spatial(960, 0, two).vol > 0.8, 'conta il giocatore più vicino');
});

test('motore: il tono sale con la velocità, la derapata stride, il prato gratta', () => {
  let last = 0;
  for (const speed of [0, 60, 200, 330]) { const s = engineState({ speed, onGround: true, surf: SURF.ROAD }, 'racing'); assert.ok(s.f > last); last = s.f; }
  assert.ok(engineState({ speed: 250, drift: 1, onGround: true }, 'racing').skid > 0.5);
  assert.ok(engineState({ speed: 100, surf: SURF.OFFROAD, onGround: true }, 'racing').rough > 0.3);
  assert.equal(engineState({ speed: 100, surf: SURF.OFFROAD, onGround: false }, 'racing').rough, 0);
});

test('senza AudioContext ogni chiamata è innocua', () => {
  for (const audio of [createAudio(), createAudio({ makeContext: () => { throw new Error('bloccato'); } })]) {
    audio.music('prato'); audio.sfx('ok'); audio.setVolumes({ music: 0.2, sfx: 3 });
    audio.unlock(); audio.unlock();
    const session = { localIdxs: [0], race: { config: { mode: 'race' }, karts: [{}] }, track: { theme: 'prato' } };
    audio.handleEvents([{ type: 'starStart', k: 0 }, { type: 'finalLap', k: 0 }, { type: 'finish', k: 0, rank: 1 }], session, { karts: [{}] });
    audio.updateEngines({ karts: [{}], phase: 'racing' }, [0]);
    audio.jingle('vittoria'); audio.music(null); audio.stopEngines(); audio.suspend(); audio.resume();
    assert.equal(audio.ready, false);
  }
});
