// «Impara a guidare» sullo schermo: chi viene invitato, testi che stanno nel riquadro e tasti veri, senza browser.
import { SAVE_BASE } from '../own.js';
import { IO } from '../own.js';
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DRIFT_LEVELS, MAX_COINS, MODE } from '../../shared/constants.js';
import { addToStats } from '../../shared/progress/stats.js';
import { LESSONS, START_CALL } from '../../shared/sim/school/lessons.js';
import { measure } from '../../client/art/font.js';

const { createSave } = await import('../../client/game/save.js');
const { INVITED, SEEN_MAX, cleanAccount, newAccount, toInvite } = await import('../../client/game/account.js');
const { createInvite } = await import('../../client/ui/invite.js');
const { LESSON_TEXT, RELEASE, letGo } = await import('../../client/ui/school-text.js');
const { wrapText } = await import('../../client/ui/kit.js');
const { richLines } = await import('../../client/ui/keys-text.js');
const { DEFAULT_KEYS } = await import('../../client/game/keymap.js');
const small = { font: 'small' }, art = { measure };
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };

/** L'invito con un menu finto. `press(menu)`: un fotogramma con quei comandi. */
function invite(save) {
  const went = [], menu = {}, app = {
    art: {}, chrome: {}, audio: { sfx() {} }, save, go: (to) => went.push(to),
    input: { flush() {}, menu: () => menu, pointer: () => ({ x: -1, y: -1 }), device: 'keyboard' },
  };
  const box = createInvite(app);
  return { box, went, press(o) { Object.assign(menu, { ok: false, back: false }, o); box.update(0.3); } };
}

test('l\'invito è per chi non ha mai giocato', () => {
  const a = newAccount({});
  assert.equal(toInvite(a), true);
  assert.equal(toInvite({ ...a, stats: { ...a.stats, races: 1 } }), false);
  // Battaglie e prove a tempo non contano come gare: chi le ha finite però ha giocato.
  const outcome = (mode, rivals) => ({ complete: true, mode, ticks: 5000, trackId: 'prato', kind: 'solo', rows: Array.from({ length: 1 + rivals }, (_, idx) => ({ idx, rank: idx + 1, finished: true, ticks: 5000, coins: 0, char: IO, body: 'classico', human: !idx, drove: true })) });
  for (const o of [outcome(MODE.BATTLE, 3), outcome(MODE.TRIAL, 0)]) { const stats = addToStats(a.stats, o, 0); assert.equal(stats.races, 0); assert.equal(stats.ticks, 5000); assert.equal(toInvite({ ...a, stats }), false, o.mode); }
  assert.equal(toInvite({ ...a, trophies: { 'saetta:50': { rank: 3 } } }), false);
  assert.equal(toInvite(cleanAccount({ ...a, seen: [INVITED] })), false, 'il segno resta nel salvataggio');
});

test('chi aveva il salvataggio di prima degli account ha già giocato: niente invito', () => {
  const old = createSave(memory({ 'turbo-pixel-kart:v1': JSON.stringify({ v: 1, options: {}, profile: {}, records: {}, trophies: {} }), [`${SAVE_BASE}:v1`]: JSON.stringify({ v: 1, options: {}, profile: {}, records: {}, trophies: {} }) }));
  assert.equal(toInvite(old.active), false);
  assert.equal(toInvite(createSave(memory()).active), true);
});

test('«Non ora» e tornare indietro valgono come no, e l\'invito non torna nemmeno riaprendo il gioco', () => {
  const disk = memory(), save = createSave(disk), one = invite(save);
  one.box.offer(); assert.equal(one.box.open, true);
  one.press({ back: true });
  assert.equal(one.box.open, false); assert.deepEqual(one.went, []);
  one.box.offer(); assert.equal(one.box.open, false);
  const again = invite(createSave(disk)); again.box.offer(); assert.equal(again.box.open, false);
});

test('il segno dell\'invito non fa dimenticare gli esiti già incassati oltre il limite', () => {
  const save = createSave(memory()), many = Array.from({ length: SEEN_MAX }, (_, i) => `esito-${i}`);
  save.update(save.active.code, () => ({ seen: many }));
  const one = invite(save); one.box.offer(); one.box.skip();
  assert.equal(save.active.seen.length, SEEN_MAX); assert.equal(save.active.seen.at(-1), INVITED);
});

test('ogni lezione ha i suoi testi, brevi, e ogni errore la sua frase', () => {
  assert.deepEqual(Object.keys(LESSON_TEXT), LESSONS.map((l) => l.id));
  // I nomi più lunghi che un comando può avere.
  const name = (action) => (action === 'steer' ? 'Stick ← e Stick →' : 'Spazio');
  for (const [id, text] of Object.entries(LESSON_TEXT)) {
    for (const lines of [text.lines(name), text.touchLines ?? []]) assert.ok(lines.flatMap((l) => wrapText(art, l, 276, small)).length <= 3, `${id}: più di tre righe`);
    assert.ok(measure(text.title, { font: 'big' }) <= 220, `${id}: titolo`); assert.ok(measure(text.learned, small) <= 185, `${id}: ${measure(text.learned, small)}`);
    for (const why of Object.values(text.why)) assert.ok(measure(why, small) <= 400, why);
    assert.ok(text.why.fine, `${id}: serve una frase per chi va oltre`);
  }
  assert.ok(measure(letGo('Spazio'), small) < 400); assert.ok(RELEASE);
});

test('i comandi dentro alle frasi sono tastini: un simbolo del gamepad non è una lettera, e scritto diventa «?»', () => {
  const name = (action) => (action === 'steer' ? 'lo stick' : `{${action}}`), all = [...Object.values(LESSON_TEXT).flatMap((t) => t.lines(name)), letGo('{accel}')];
  for (const [device, padKind] of [['pad', 'ps'], ['pad', 'xbox'], ['keyboard', 'xbox'], ['touch', 'xbox']]) {
    const input = { device, padKind, keyHalf: () => 0, keys: DEFAULT_KEYS };
    for (const text of all) { const lines = richLines(art, input, text, 276); assert.ok(lines.length <= 3, text); for (const p of lines.flat()) assert.ok(p.cap || !/[{}✕○□△]/.test(p.s), `${device} ${padKind}: ${p.s}`); }
    if (padKind === 'ps') assert.deepEqual([all.find((t) => t.includes('{look}')), letGo('{accel}')].map((t) => richLines(art, input, t, 276).flat().find((p) => p.cap)?.s), ['△', '✕']);
  }
});

test('i numeri nelle lezioni sono quelli del gioco', () => {
  const [blue, , violet] = DRIFT_LEVELS;
  assert.equal(Math.round(violet.boost / blue.boost), 3); assert.match(LESSON_TEXT.viola.lines()[0], /il triplo/);
  assert.match(LESSON_TEXT.guida.lines(() => 'x').join(' '), new RegExp(`fino a ${MAX_COINS}`)); assert.match(LESSON_TEXT.partenza.lines()[0], new RegExp(`il ${START_CALL}`));
});
