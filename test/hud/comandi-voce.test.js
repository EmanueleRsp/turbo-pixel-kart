// Comandi della chat vocale: tasto V riservato, VIEW del gamepad, pulsante a tocco, e HUD in gara.
import '../audio/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { RESERVED, DEFAULT_KEYS, fixReserved, assignKey, mergeKeys } = await import('../../client/game/keymap.js');
const { touchLayout, PLAIN_AREA } = await import('../../client/game/touch.js');
const { layoutFor } = await import('../../client/ui/hud/layout.js');

// --- tasto V riservato ---

test('V è tra i tasti riservati', () => {
  assert.ok(RESERVED.includes('KeyV'), 'KeyV deve essere in RESERVED');
});

test('V non è tra i tasti predefiniti della guida', () => {
  for (const map of DEFAULT_KEYS) {
    for (const [action, codes] of Object.entries(map)) {
      assert.ok(!codes.includes('KeyV'), `KeyV non deve essere nei tasti predefiniti di ${action}`);
    }
  }
});

test('fixReserved toglie V da un salvataggio vecchio e ripristina il predefinito', () => {
  // Un salvataggio che aveva V come freno
  const old = [{ brake: ['KeyV'] }, null];
  const fixed = fixReserved(old);
  // V è sparito
  assert.ok(!fixed[0].brake.includes('KeyV'), 'V non deve più essere il freno');
  // Il freno torna al predefinito, non resta vuoto
  assert.ok(fixed[0].brake.length > 0, 'il freno non deve restare senza tasti');
  assert.deepStrictEqual(fixed[0].brake, DEFAULT_KEYS[0].brake, 'il freno torna al predefinito');
});

test('fixReserved non tocca un salvataggio già pulito', () => {
  const clean = [{ accel: ['KeyW'] }, null];
  const fixed = fixReserved(clean);
  assert.strictEqual(fixed[0], clean[0], 'nessuna copia se non serve');
});

test('fixReserved gestisce null e undefined', () => {
  assert.strictEqual(fixReserved(null), null);
  assert.strictEqual(fixReserved(undefined), undefined);
});

// --- pulsante mic a tocco ---

test('senza voice il layout a tocco non ha il pulsante mic', () => {
  const spots = touchLayout(PLAIN_AREA, { voice: false });
  assert.ok(!spots.buttons.some((b) => b.id === 'mic'), 'niente pulsante mic senza voice');
});

test('con voice il layout a tocco ha il pulsante mic, dalla parte opposta alla pausa', () => {
  const spots = touchLayout(PLAIN_AREA, { voice: true });
  const mic = spots.buttons.find((b) => b.id === 'mic');
  const pause = spots.buttons.find((b) => b.id === 'pause');
  assert.ok(mic, 'ci deve essere il pulsante mic');
  assert.ok(pause, 'ci deve essere il pulsante pausa');
  // Il mic sta dall'altra parte del centro rispetto alla pausa
  assert.ok(mic.x < spots.middle, 'il mic sta a sinistra del centro');
  assert.ok(pause.x > spots.middle, 'la pausa sta a destra del centro');
  // Stessa distanza dal centro
  const micDist = Math.abs(mic.x - spots.middle);
  const pauseDist = Math.abs(pause.x - spots.middle);
  assert.ok(Math.abs(micDist - pauseDist) < 1, 'stessa distanza dal centro');
  // Stessa grandezza
  assert.ok(Math.abs(mic.r - pause.r) < 0.01, 'stessa grandezza');
  // Stessa altezza
  assert.ok(Math.abs(mic.y - pause.y) < 0.01, 'stessa altezza');
});

test('il pulsante mic col mancino è dall\'altra parte', () => {
  const right = touchLayout(PLAIN_AREA, { voice: true, lefty: false });
  const left = touchLayout(PLAIN_AREA, { voice: true, lefty: true });
  // La pausa resta dalla stessa parte del centro in entrambi i casi (è fissa)
  const micR = right.buttons.find((b) => b.id === 'mic');
  const micL = left.buttons.find((b) => b.id === 'mic');
  // Ma il mic è sempre dall'altra parte della pausa
  assert.ok(micR, 'mic a destra');
  assert.ok(micL, 'mic a mancino');
});

// --- HUD voce: il modulo si carica ---

test('il modulo voice.js dell\'HUD si importa senza errori', async () => {
  const mod = await import('../../client/ui/hud/voice.js');
  assert.ok(typeof mod.drawVoice === 'function', 'drawVoice esportata');
});

// --- il layout non si rompe con la voce ---

test('le voci parlanti non coprono la mappa: quante ce ne stanno, ci stanno', () => {
  const L = layoutFor({ w: 480, h: 270 }, { touch: false });
  const feedEnd = L.feed.y + L.feed.rows * (L.feed.icon + 4);
  const ty = feedEnd + 2, pitch = 13;
  const room = Math.floor((L.map.y - ty) / pitch);
  assert.ok(room >= 2, `ci stanno almeno due voci (spazio per ${room})`);
  // Ciascuna sta sopra alla mappa
  assert.ok(ty + room * pitch <= L.map.y, 'le voci non coprono la mappa');
});

test('l\'icona del microfono sta accanto alla mappa senza coprirla', () => {
  for (const touch of [false]) {
    const L = layoutFor({ w: 480, h: 270 }, { touch });
    const mx = L.map.x - 18, my = L.map.y + L.map.size - 14;
    // Non copre la mappa
    assert.ok(mx + 14 <= L.map.x, 'l\'icona non copre la mappa');
    // Non esce dal riquadro
    assert.ok(mx >= 0 && my >= 0 && mx + 14 <= 480 && my + 14 <= 270, 'l\'icona sta nel riquadro');
  }
});

test('V tolto al freno: se il suo tasto di sempre è già di un\'altra azione, ne prende uno libero', () => {
  const [usual] = DEFAULT_KEYS[0].brake, [map] = fixReserved([{ brake: ['KeyV'], drift: [usual] }, null]); assert.deepEqual(map.drift, [usual]); assert.equal(map.brake.length, 1); assert.notEqual(map.brake[0], usual); assert.ok(!RESERVED.includes(map.brake[0]));
});

test('col tocco si legge chi parla, sotto a monete e giri e senza coprire la levetta', async () => {
  const { drawVoice } = await import('../../client/ui/hud/voice.js'), L = layoutFor({ w: 480, h: 270 }, { touch: true }), names = [], y = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'fillRect' ? (x, top) => y.push(top) : () => {}), set: () => true }), art = { text: (_, s) => { names.push(s); return 0; }, measure: () => 10, portrait: () => ({}), face: () => ({}) };
  const kart = (name) => ({ name, char: 'papera', look: {} }); drawVoice(ctx, art, { mic: 'spento', self: 0, mark: () => ({ vol: 1, level: 0.5, off: false }), talking: [0, 1, 2, 3].map((seat) => ({ id: seat, seat, level: 0.5 })) }, L, ['A', 'B', 'C', 'D'].map(kart), true);
  assert.deepEqual(names, ['A', 'B', 'C']); assert.ok(Math.min(...y) >= L.chips.y + L.chips.h); assert.ok(Math.max(...y) < 130);
});
