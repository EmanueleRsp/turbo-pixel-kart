import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { SONGS, JINGLES } = await import('../../client/audio/songs/index.js');
const { compileSong, FINAL_SHIFT, FINAL_TEMPO } = await import('../../client/audio/compile.js');
const { parseMML, parseChords, parseChord, SCALES, pitchClass } = await import('../../client/audio/mml.js');
const { INSTRUMENTS } = await import('../../client/audio/synth.js');
const { DRUMS } = await import('../../client/audio/drums.js');
const { BEATS, FILLS } = await import('../../client/audio/beats.js');
const { LANDS, THEMES } = await import('/shared/constants.js');

const all = [...Object.values(SONGS), ...Object.values(JINGLES)];

test('MML: durate, ottave, punti, legature, battute incomplete', () => {
  const r = parseMML('l8 c >d4.< r2 | c1 ~ | c1', { oct: 4 });
  assert.deepEqual(r.notes.slice(0, 2), [{ t: 0, d: 12, m: 60 }, { t: 12, d: 36, m: 74 }]);
  assert.equal(r.notes.length, 3); assert.equal(r.notes[2].d, 192);
  assert.throws(() => parseMML('c4 d4'), /battuta 1/);
  assert.throws(() => parseMML('c4 h4'), /simbolo/);
  assert.deepEqual(parseChord('F#m7/C#'), { root: 6, tones: [0, 3, 7, 10], bass: 1 });
  assert.throws(() => parseChord('Xm'));
});

test('ci sono tutte le chiavi del contratto e durano 16-32 battute', () => {
  assert.deepEqual(Object.keys(SONGS).sort(), ['menu', 'lobby', 'podio', 'battaglia', 'stella', 'garage', 'duello', 'finalissima', ...THEMES, ...LANDS.map((l) => l.id)].sort());
  for (const s of Object.values(SONGS)) {
    const c = compileSong(s);
    assert.ok(c.bars >= 16 && c.bars <= 32, `${s.id}: ${c.bars}`);
    for (const ch of ['lead', 'bass', 'comp0', 'arp', 'drum']) assert.ok(c.events.some((e) => e.ch === ch), `${s.id} senza ${ch}`);
  }
  const moods = new Set(Object.values(SONGS).map((s) => `${s.bpm}${s.tonic}${s.scale}${s.inst.lead}`));
  assert.equal(moods.size, Object.keys(SONGS).length, 'ogni brano ha il suo carattere');
});

test('strumenti, ritmi e schemi esistono e hanno la lunghezza giusta', () => {
  for (const s of all) {
    for (const i of Object.values(s.inst)) assert.ok(INSTRUMENTS[i], `${s.id}: strumento ${i}`);
    const n = (s.beats || 4) * 4;
    for (const [name, p] of Object.entries(s.parts)) {
      for (const pat of [p.bass, p.arp, p.comp].flat().filter(Boolean)) assert.equal(pat.length, n, `${s.id}.${name}: ${pat}`);
      for (const b of [...(p.beat ? BEATS[p.beat] : []), ...(p.fill ? [FILLS[p.fill]] : [])]) {
        for (const [d, pat] of Object.entries(b)) { assert.ok(DRUMS[d]); assert.equal(pat.length, n, `${s.id}.${name} ${d}`); }
      }
    }
  }
});

test('melodie in scala e sui suoni dell’accordo nei tempi forti', () => {
  for (const s of all) {
    const scale = new Set([...SCALES[s.scale].map((i) => (i + pitchClass(s.tonic)) % 12), ...(s.extra || []).map(pitchClass)]);
    const bar = (s.beats || 4) * 24;
    let strong = 0, inside = 0;
    for (const p of Object.values(s.parts)) {
      const chords = parseChords(p.chords, bar);
      for (const n of parseMML(p.lead, { bar }).notes) {
        assert.ok(scale.has(n.m % 12), `${s.id}: nota ${n.m} fuori scala`);
        if (n.t % 24) continue;
        const c = chords.find((x) => n.t >= x.t && n.t < x.t + x.d);
        strong++; inside += c.tones.some((i) => (i + c.root) % 12 === n.m % 12);
      }
    }
    assert.ok(inside / strong > 0.8, `${s.id}: ${inside}/${strong}`);
  }
});

test('canali monofonici, senza sovrapposizioni né note fuori registro', () => {
  for (const s of all) {
    const c = compileSong(s), end = {};
    for (const e of c.events) {
      assert.ok(e.t >= 0 && e.t < c.dur && e.d > 0);
      if (e.ch === 'drum') continue;
      assert.ok(e.t >= (end[e.ch] || 0) - 1e-6, `${s.id} ${e.ch} a ${e.t}`);
      end[e.ch] = e.t + e.d;
      assert.ok(e.m >= 28 && e.m <= 96, `${s.id} ${e.ch} ${e.m}`);
      if (e.ch !== 'bass') assert.ok(e.t + e.d <= c.dur + 1e-6);
    }
  }
});

test('ultimo giro: più veloce e un semitono sopra', () => {
  const a = compileSong(SONGS.prato), b = compileSong(SONGS.prato, { final: true });
  assert.ok(Math.abs(a.dur / b.dur - FINAL_TEMPO) < 1e-9);
  assert.equal(b.events.find((e) => e.ch === 'lead').m - a.events.find((e) => e.ch === 'lead').m, FINAL_SHIFT);
});
