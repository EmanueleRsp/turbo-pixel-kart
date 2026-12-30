// Il Passaporto: percentuale del Giro, kart vinti e pagine che reggono qualunque account, tutte leggibili e comandabili.
import '../menu/loader.mjs';
import { BOSS } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, CUPS, GEMS, KARTS, LANDS, TRACKS } from '../../shared/constants.js';
import { newGiro } from '../../shared/giro/rules.js';
import { FEATS } from '../../shared/progress/feats.js';
const { newAccount } = await import('../../client/game/account.js');
const { giroFor } = await import('../../client/game/own.js');
const { createPassport } = await import('../../client/ui/passport.js');
const [B1, B2, B3, BF] = BOSS;

const all = (ids) => Object.fromEntries(ids.map((id) => [id, true])), tracks = TRACKS.map((t) => t.id);
const whole = (grade) => ({ ...newGiro(), trophies: all(tracks), tokens: all(tracks), relics: Object.fromEntries(tracks.map((t) => [t, { grade, ticks: 5000 }])), rivals: all(LANDS.map((l) => l.rival)), crystals: all(LANDS.map((l) => l.id)), gems: all(GEMS.map((g) => g.id)), final: 2 });

test('la percentuale conta quarantotto traguardi uguali e arriva a 101 solo con le reliquie d\'oro', () => {
  const at = (giro) => giroFor({ ...newAccount(), giro }).giro;
  assert.equal(at(null), 0); assert.equal(at(whole(1)), 100); assert.equal(at(whole(2)), 101); assert.equal(at({ ...whole(2), final: 1 }), 97); assert.equal(at({ ...newGiro(), trophies: { prato: true } }), 2);
});

test('i kart vinti si ricavano da rivali, finale, gemma e gare in LAN', () => {
  const a = newAccount(); assert.deepEqual(giroFor(a).karts, []);
  a.giro = { ...newGiro(), rivals: { [B1]: true } }; a.stats = { ...a.stats, lanRaces: 30 }; assert.deepEqual(giroFor(a).karts.sort(), ['girevole', 'tinozza']);
  a.giro = whole(1); assert.equal(giroFor(a).karts.length, KARTS.filter((k) => k.unlock).length);
});

/** Canvas finto: tiene le scritte, con la loro larghezza approssimata per eccesso. */
function stage(account) {
  const texts = [], ctx = new Proxy({}, { get: (t, k) => t[k] ?? (() => {}), set: (t, k, v) => { t[k] = v; return true; } }), img = { width: 48, height: 56, getContext: () => ctx };
  globalThis.document = { createElement: () => ({ ...img }) };
  const frames = Array.from({ length: 24 }, () => ({ w: 60, h: 60, ax: 30, ay: 50 })), measure = (s, { font = 'small', scale = 1 } = {}) => String(s).length * (font === 'big' ? 8 : 5) * scale;
  const art = { text: (c, s, x, y, o = {}) => { const w = measure(s, o), l = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x; texts.push([String(s), l, l + w, y]); return w; }, measure, kart: () => ({ frames }), portrait: () => img, cup: () => img, toCanvas: () => img };
  const input = { menu: () => ({}), pointer: () => ({}) }, save = { active: account, record: () => ({}), timeBy: () => '' };
  const chrome = { header() {}, footer() {}, row(c, nav, id, l, v, x, y, w, o = {}) { return nav.zone(id, x, y, w, 19, o); }, button() {} };
  const screen = createPassport({ art, input, audio: { sfx() {} }, chrome, scene: { set() {}, draw() {} }, save, flow: { trialOn() {} }, go() {} });
  return { screen, ctx, texts };
}

test('ogni pagina si disegna per un account nuovo, uno senza Giro e uno pieno, senza valori rotti', () => {
  const full = Object.assign(newAccount({ name: 'Mariasofiaaa' }), { feats: all(FEATS.map((f) => f.id)), title: FEATS[0].id, medals: Object.fromEntries(tracks.map((t, i) => [t, (i % 4) + 1])), giro: whole(3), shiny: { [CHARACTERS[0].id]: ['prato'] } });
  full.trophies = Object.fromEntries(CUPS.flatMap((c) => ['50', '100', '150', '200', 'specchio'].map((k) => [`${c.id}:${k}`, { rank: 1, stars: 3, points: 60 }])));
  full.stats = { ...full.stats, races: 99_999, wins: 99_999, podiums: 99_999, ticks: 1e9, lanRaces: 9999, lanWins: 9999, comeback: { from: 12, trackId: 'crinale' }, byChar: { [CHARACTERS[1].id]: { n: 9999, w: 9999 } }, byBody: { classico: { n: 9999, w: 9999 } }, byTrack: { prato: { n: 9, w: 1, sum: 20 }, crinale: { n: 9, w: 1, sum: 90 } },
    duels: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, { name: `Persona${i}`, w: i, l: 3 }])) };
  for (const a of [newAccount(), Object.assign(newAccount({ name: 'Ada' }), { giro: null }), full]) {
    const s = stage(a); s.screen.enter();
    for (const page of ['io', 'numeri', 'imprese', 'medaglie', 'bacheca']) {
      s.screen.show(page); s.screen.update(0.5); s.screen.draw(s.ctx);
      const bad = s.texts.filter(([str, l, r]) => /undefined|NaN|null|\[object/.test(str) || l < 0 || r > 480 + 60); assert.deepEqual(bad, [], page); assert.ok(s.texts.length > 5); s.texts.length = 0;
    }
  }
});

test('«Giramondo» si racconta una volta sola, come gli altri obiettivi', async () => {
  const { receiptOf } = await import('../../client/ui/receipt.js');
  const lines = receiptOf([{ kind: 'titolo', id: 'campione', n: 1, total: 1 }, { kind: 'impresa', id: 'campione', n: 1, total: 12 }, { kind: 'impresa', id: 'fulmine', n: 2, total: 12 }]);
  assert.deepEqual(lines.map((l) => l.short), ['Giramondo', 'Fulmine']);
});
