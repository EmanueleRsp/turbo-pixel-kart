import './loader.mjs';
import { ALTRO, nomeDi, IO, PILOTI } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { shinyNote, roomSetup, createShinyParty } = await import('../../client/ui/shiny.js');
const { shinyWords } = await import('../../client/ui/receipt.js');
const { SHINY_TRACKS } = await import('../../shared/progress/shiny.js');
const { createSave } = await import('../../client/game/save.js');
const { DEFAULT_SETTINGS } = await import('../../shared/net/protocol.js');
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };

test('la scritta prima del via: solo se la gara vale e a quel pilota manca qualcosa', () => {
  const s = createSave(memory()), ok = { cc: 150, laps: 3, people: 1, bots: 7, skill: 'difficile' }, note = (tracks, o = {}, char = ALTRO) => shinyNote(s.active, char, tracks, { ...ok, ...o });
  s.update(s.active.code, () => ({ shiny: { [ALTRO]: ['neon', 'prato'], [PILOTI[6]]: [...SHINY_TRACKS] } }));
  assert.equal(note(['vulcano']), `Vale per lo shiny di ${nomeDi(ALTRO)}: 2 su 12`); assert.equal(note(['neon']), `Casella shiny di ${nomeDi(ALTRO)} già presa`); assert.equal(note(['neon'], {}, IO), `Vale per lo shiny di ${nomeDi(IO)}: 0 su 12`);
  assert.equal(note(['neon', 'vulcano']), `Vale per lo shiny di ${nomeDi(ALTRO)}: 2 su 12`, 'in una coppa basta una pista che manca');
  for (const [t, o, c] of [[['vulcano'], { cc: 100 }], [['vulcano'], { bots: 6 }], [['vulcano'], { skill: 'normale' }], [['cortile']], [['vulcano'], {}, PILOTI[6]]]) assert.equal(note(t, o, c), '');
  assert.equal(shinyNote(null, ALTRO, ['neon'], ok), '');
});

test('in stanza contano le persone presenti e i bot che riempiono la griglia', () => {
  const set = { ...DEFAULT_SETTINGS, cc: 150, skill: 'difficile', fill: 8 };
  assert.deepEqual(roomSetup(set, 3), { cc: 150, people: 3, bots: 5, skill: 'difficile' }); assert.equal(roomSetup({ ...set, fill: 0 }, 9).bots, 0); assert.equal(roomSetup({ ...set, fill: 99 }, 2).bots, 10);
  const s = createSave(memory()), note = (set, n) => shinyNote(s.active, ALTRO, ['neon'], roomSetup(set, n)); assert.ok(note(set, 3)); assert.equal(note({ ...set, fill: 7 }, 3), ''); assert.ok(note({ ...set, fill: 0, skill: 'facile' }, 8)); assert.equal(note({ ...set, fill: 0 }, 7), '');
});

test('la festa parte una volta sola, non per un ospite, e «Accendilo adesso» lo mette addosso', () => {
  const s = createSave(memory()), code = s.active.code, menu = { ok: false }, said = [];
  const app = { save: s, art: { measure: () => 10, text: () => 0, portrait: () => ({}) }, audio: { sfx: (n) => said.push(n) }, toast: (t) => said.push(t), input: { menu: () => menu, pointer: () => ({ x: 0, y: 0 }), flush() {}, device: 'keyboard' }, chrome: {} };
  const p = createShinyParty(app), item = (n) => ({ kind: 'shiny', id: 'neon', char: ALTRO, n, total: 12 });
  p.watch([]); assert.ok(!p.open); p.watch([{ account: null, seat: 0, items: [item(1)] }]); assert.ok(!p.open, 'ospite');
  const got = [{ account: code, seat: 0, items: [{ kind: 'monete', id: 'gara', n: 4 }, item(3)] }]; p.watch(got); assert.ok(p.open); p.update(0.6); assert.ok(said.includes('stellainizio')); for (let i = 0; i < 9; i++) if (p.open) p.update(0.5); assert.ok(!p.open, 'la scheda si chiude da sola'); p.watch(got); assert.ok(!p.open, 'non si ripete');
  s.update(code, () => ({ shiny: { [ALTRO]: [...SHINY_TRACKS] } })); p.reset(); p.watch([{ account: code, seat: 0, items: [item(12)] }]); for (let i = 0; i < 20; i++) p.update(0.5); assert.ok(p.open, 'l\'ultima aspetta una risposta'); assert.ok(said.includes(`verso_${ALTRO}`));
});

test('la ricevuta non chiede di accendere uno shiny già acceso', () => {
  const last = { kind: 'shiny', id: 'neon', char: ALTRO, n: 12, total: 12 };
  assert.match(shinyWords(last), /nel Garage$/); assert.doesNotMatch(shinyWords({ ...last, lit: true }), /Garage/); assert.match(shinyWords({ ...last, n: 3 }), /3 su 12$/);
});
