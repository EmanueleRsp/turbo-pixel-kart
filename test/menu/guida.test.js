// «Come si gioca», i «?» e i consigli del caricamento: ogni cosa ha la sua spiegazione, i numeri sono quelli del gioco e i testi stanno negli spazi.
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BATTLE, BOOSTS, COUNTDOWN_TICKS, CUPS, DRIFT_LEVELS, ITEMS, ITEM_IDS, KNOCKOUT_PER_LAP, MAX_COINS, MODE, NO_INPUT, SURF, TICK, TRACKS } from '../../shared/constants.js';
import { NIGHT } from '../../shared/night.js';
import { HITS } from '../../shared/sim/kart.js';
import { START_BEST, START_EARLY } from '../../shared/sim/race.js';
import { REAR_COIN, POWERED } from '../../shared/sim/items/power.js';
import { BLAST, CHARGES, DISC_BOUNCES, HORN_R, LIFE, OTTO_LIST, POWER, T } from '../../shared/sim/items/tuning.js';
import { measure } from '../../client/art/font.js';
import { DEFAULT_KEYS } from '../../client/game/keymap.js';
import { drivePad } from '../../client/game/pad.js';
import { getTrack } from '../../shared/track/index.js';
import { textsOf } from '../comuni/testi.js';

// Il minimo di un browser: qui i disegni non si guardano, contano solo i testi.
const blank = () => new Proxy({}, { get: (o, k) => o[k] ?? (() => blank()), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: blank }) };
const { PAGES, SHEET, createHowto, textOf } = await import('../../client/ui/howto.js');
const { ITEM_PARTS, ITEM_TEXT, MODES_TEXT, STATS_TEXT, TECH, secs } = await import('../../client/ui/howto-text.js');
const { HELP_TOPICS, helpCards } = await import('../../client/ui/help-cards.js');
const { CARD } = await import('../../client/ui/deck.js');
const { FIGURE_NAMES } = await import('../../client/ui/news-art.js');
const { fillKeys, richLines } = await import('../../client/ui/keys-text.js');
const { createPauseMenu } = await import('../../client/ui/pause.js');
const { TIPS, aboutRace, createTips, tipsFor } = await import('../../client/ui/tips.js');

const small = { font: 'small' }, wide = (s) => measure(s, small), art = { measure };
/** Chi può leggere: i nomi dei comandi hanno larghezze diverse, e i testi devono starci per tutti. */
const READERS = [['tastiera', { device: 'keyboard' }], ['frecce', { device: 'keyboard', seated: true, seats: { list: [{ dev: 'p0' }, { dev: 'k1' }] } }], ['due alla tastiera', { device: 'keyboard', seated: true, seats: { list: [{ dev: 'k1' }, { dev: 'k0' }] } }], ['gamepad', { device: 'pad', padKind: 'xbox' }], ['gamepad PlayStation', { device: 'pad', padKind: 'ps' }], ['tocco', { device: 'touch' }]]
  .map(([name, o]) => [name, { keys: DEFAULT_KEYS, keyHalf: () => 0, ...o }]);
const FLOWS = ['gp', 'single', 'trial', 'battle', 'teams', 'knockout', 'night'].map((mode) => ({ mode, arena: mode === 'battle' || mode === 'teams' }));
const listed = PAGES.filter((p) => p.entries), named = (list, id) => list.find((e) => e.id === id);

test('ogni oggetto ha la sua scheda completa', () => {
  assert.deepEqual(Object.keys(ITEM_TEXT).sort(), [...ITEM_IDS].sort());
  assert.deepEqual(PAGES.find((p) => p.id === 'items').entries.map((e) => e.name), ITEM_IDS.map((id) => ITEMS[id].name), 'una griglia sola, tripli compresi');
  const own = ['moneta'];   // la usa solo chi ce l'ha: non c'è niente da subire
  for (const [id, text] of Object.entries(ITEM_TEXT)) assert.deepEqual(ITEM_PARTS.map(([k]) => k).filter((k) => text[k]), ['what', 'use', ...(own.includes(id) ? [] : ['hit']), ...(POWERED.has(id) ? ['gold'] : [])], id);
});

test('i testi stanno nella scheda, con qualunque comando in mano', () => {
  const long = [];
  for (const p of listed) for (const e of p.entries) {
    const parts = p.parts.filter(([id]) => e[id]), S = e.icon ? SHEET.item : SHEET.text;
    if (!e.icon) assert.ok(FIGURE_NAMES.includes(e.figure.split(':')[0]), `${e.id}: disegno ${e.figure}`);
    assert.ok(wide(e.name) <= 106 || e.icon, e.name);
    for (const [who, input] of READERS) {
      let n = 0;
      for (const [id, label] of parts) {
        if (!e.icon) assert.ok(wide(e[`${id}Name`] || label) <= S.label - 4, `etichetta ${label}`);
        const lines = richLines(art, input, textOf(input, e, id), S.w - 20 - (S.label || 0));
        for (const l of lines) for (const w of l) assert.ok(!/[{}]/.test(w.s), `${e.id}: comando sconosciuto in «${w.s}»`), assert.notEqual(w.s, '--', `${e.id}: comando che ${who} non ha`);
        n += lines.length;
      }
      // Una parte in meno lascia il posto di un'etichetta.
      const room = S.lines + (e.icon ? ITEM_PARTS.length - parts.length : 0);
      if (n > room) long.push(`${p.id}/${e.id}, ${who}: ${n} righe su ${room}`);
    }
  }
  assert.deepEqual(long, []);
});

test('le schede del «?»: da una a cinque, figure vere, tre righe', () => {
  const long = [];
  for (const topic of HELP_TOPICS) for (const flow of FLOWS) {
    const cards = helpCards(topic, { flow });
    assert.ok(cards.length >= 1 && cards.length <= 5, `${topic} (${flow.mode}): ${cards.length}`);
    for (const c of cards) {
      assert.ok(FIGURE_NAMES.includes(c.figure.split(':')[0]) && c.figure !== 'logo', c.figure);
      assert.ok(measure(c.title, { font: 'big' }) <= CARD.title, c.title);
      for (const [who, input] of READERS) { const n = richLines(art, input, c.text, CARD.w).length; if (n > CARD.lines) long.push(`${topic}: «${c.title}», ${who}: ${n} righe`); }
    }
  }
  assert.deepEqual([...new Set(long)], []);
  assert.deepEqual(helpCards('niente', {}), []);
});

test('ogni «?» chiesto da una schermata ha le sue schede', () => {
  const dir = new URL('../../client/', import.meta.url), asked = new Set();
  for (const sub of ['ui/', 'net/']) for (const f of readdirSync(new URL(sub, dir)).filter((n) => n.endsWith('.js'))) for (const m of readFileSync(new URL(sub + f, dir), 'utf8').matchAll(/\bhelp: (?:\w+ \? null : )?'(\w+)'/g)) asked.add(m[1]);
  assert.deepEqual([...asked].filter((t) => !HELP_TOPICS.includes(t)), []);
  for (const t of ['class', 'driver', 'track', 'cup', 'rules', 'records', 'room', 'profile']) assert.ok(asked.has(t), t);
});

test('i numeri non si ricopiano: nei testi arrivano dalle costanti', () => {
  // Restano a mano il conto alla rovescia e i nomi delle cilindrate.
  const allowed = /3, 2, 1, VIA!|\bil 2\b|\bsul 3\b|\b(50|100|150)cc\b|In 2, 3 o 4/g, found = [];
  for (const f of ['howto-text', 'help-cards', 'tips']) for (const { line, text } of textsOf(readFileSync(new URL(`../../client/ui/${f}.js`, import.meta.url), 'utf8'))) if (/\s/.test(text) && /\d/.test(text.replace(allowed, ''))) found.push(`${f}.js:${line} «${text}»`);
  assert.deepEqual(found, []);
});

test('i numeri scritti a parole sono quelli del gioco', () => {
  const about = (v, want) => Math.abs(v - want) < 0.045, I = ITEM_TEXT, tech = (id) => named(TECH, id), mode = (id) => named(MODES_TEXT, id);
  // Partenza: il 2 compare a due secondi dal via, e il primo mezzo secondo è quello che rende di più.
  assert.equal(COUNTDOWN_TICKS / TICK, 4); assert.ok(START_EARLY >= 2 * TICK && START_EARLY < 2 * TICK + 6, 'chi preme appena vede il 2 parte bene, chi preme sul 3 no'); assert.equal((START_EARLY - START_BEST) / TICK, 0.5);
  for (const level of DRIFT_LEVELS) assert.ok(tech('derapata').get.includes(secs(level.boost)), 'la derapata cambia la durata');
  assert.ok(tech('monete').get.includes(`te ne toglie ${HITS.spin.coins}`) && tech('monete').see.includes(`A ${MAX_COINS}, `)); assert.equal(REAR_COIN, 3);
  assert.match(I.buccia.gold, /più lungo della metà/); assert.ok(about(POWER.buccia, 1.5)); assert.ok(I.buccia.gold.includes(`${POWER.spill} monete`));
  assert.match(I.fulmine.what, /e una moneta/); assert.equal(HITS.zap.coins, 1); assert.match(I.fulmine.gold, /un terzo/); assert.ok(about(POWER.fulmine, 4 / 3)); assert.match(I.bomba.gold, /un terzo/); assert.ok(about(POWER.blast / BLAST.bomba, 4 / 3)); assert.match(I.megafono.gold, /un terzo/); assert.ok(about(POWER.horn / HORN_R, 4 / 3));
  assert.match(I.razzo.gold, /un quarto/); assert.ok(about(POWER.razzo, 1.25));
  assert.ok(I.stella.gold.includes(secs(T.stella * POWER.stella))); assert.ok(I.disco.what.includes(`${DISC_BOUNCES} volte`)); assert.ok(I.bomba.what.includes(`dopo ${secs(LIFE.bomba)} secondi (${secs(LIFE.bombaDietro)} se la lasci dietro)`)); assert.match(I.boomerang.what, /tre volte/); assert.equal(CHARGES.boomerang, 3); assert.match(I.fuoco.what, /dieci palle/); assert.equal(CHARGES.fuoco, 10);
  for (const id of OTTO_LIST) assert.ok(I.otto.what.includes(ITEMS[id].name), `Otto in uno: ${ITEMS[id].name}`);
  assert.equal(OTTO_LIST.length, 8); assert.match(I.velo.what, /^Solo in battaglia/);
  assert.match(mode('gp').win, /quattro gare/); assert.ok(CUPS.every((c) => c.tracks.length === 4)); assert.match(mode('trial').how, /^Tre giri/); assert.ok(TRACKS.every((t) => t.laps === 3));
  assert.match(mode('battle').win, /più punti dopo tre minuti/); assert.equal(BATTLE.seconds, 180); assert.match(mode('battle').how, /cinque palloncini/); assert.equal(BATTLE.balloons, 5);
  assert.match(mode('knockout').how, /gli ultimi due/); assert.equal(KNOCKOUT_PER_LAP, 2); assert.match(mode('night').win, /quattro prove/); assert.equal(NIGHT.length, 4);
  assert.ok(BOOSTS.start.t > 50, 'premendo subito il turbo della partenza è più lungo');
});

test('la difesa nomina proprio gli oggetti che restano dietro', () => {
  const src = readFileSync(new URL('../../shared/sim/items/guards.js', import.meta.url), 'utf8'), held = /SHIELDING = new Set\(\[([^\]]+)\]/.exec(src)[1].match(/\w+/g), text = named(TECH, 'difesa').do;
  for (const id of held) { assert.ok(text.includes(ITEMS[id].name), ITEMS[id].name); assert.match(ITEM_TEXT[id].use, /Se tieni premuto, resta dietro e para un colpo/, id); }
  for (const id of ITEM_IDS) if (!held.includes(id)) assert.doesNotMatch(ITEM_TEXT[id].use, /resta dietro e para/, id);
});

test('gli oggetti che in battaglia rubano un palloncino lo dicono, a chi li usa e a chi li subisce', () => {
  const src = readFileSync(new URL('../../shared/sim/battle.js', import.meta.url), 'utf8'), steal = /STEALING = new Set\(\[([^\]]+)\]/.exec(src)[1].match(/\w+/g);
  for (const id of [...steal, 'molla']) { assert.match(ITEM_TEXT[id].use, /In battaglia.*palloncino/, id); assert.ok(ITEM_TEXT[id].hit, id); }
});

test('in planata il manuale nomina i comandi che muovono il muso, e dice quali usano anche l\'oggetto', () => {
  const planata = named(TECH, 'planata'), stick = (o) => { const out = { ...NO_INPUT }; drivePad({ x: 0, y: 0, ry: 0, ...o }, out); return [out.aim, !!out.item]; };
  assert.deepEqual([stick({ y: -1 }), stick({ y: 1 })], [[1, false], [-1, false]], 'lo stick sinistro mira e basta');
  assert.deepEqual(stick({ ry: -1 }), [1, true], 'il destro usa anche l\'oggetto');
  assert.match(planata.pad.do, /\{dive\} abbassa .*\{climb\} o \{brake\}/); assert.doesNotMatch(planata.pad.do, /\{fwd\}|\{back\}/);
  assert.match(planata.do, /\{fwd\} abbassa il muso, ma usa anche l'oggetto/);
  assert.ok(planata.touch?.do, 'la planata ha un testo per il tocco');
  assert.match(planata.touch.do, /OGG/); assert.match(planata.touch.do, /\{brake\}/);
});

test('le lezioni si aprono da fuori delle schede: con i tasti e col clic, ma non dalla pausa', () => {
  assert.ok(!TECH.some((e) => /impara/i.test(e.name)), 'da fare, non da leggere: non stanno fra le tecniche');
  const went = [], menu = { up: false, down: false, left: false, right: false, ok: false, back: false }, pen = { measure, kart: () => ({ frames: [{ w: 1, h: 1 }] }), portrait: () => ({}), toCanvas: () => ({}), fx: () => [{ w: 1, h: 1 }], entity: () => ({ w: 1, h: 1 }), glider: () => [{ w: 1, h: 1 }, { w: 1, h: 1 }], icon: () => ({}), text: (c, t) => wide(t) };
  const open = (leave) => {
    let m = menu, p = { x: 0, y: 0 }; const app = { art: pen, input: { ...READERS[0][1], device: 'mouse', menu: () => m, pointer: () => p }, audio: { sfx() {} }, chrome: { header() {}, footer() {}, button() {} }, scene: { set() {}, draw() {} }, go: (...a) => went.push(a) };
    const page = createHowto(app, { leave }); page.enter({ page: 'tech' }); const step = () => { page.draw(blank()); page.update(0.1); m = menu; p = { x: 0, y: 0 }; };
    return { page, key: (k) => { m = { ...menu, [k]: true }; step(); }, click: (x = 420, y = 18) => { p = { x, y, pressed: true, down: true }; step(); } };
  };
  const a = open(null); a.key('up'); a.key('down'); assert.equal(went.length, 0); a.key('up'); a.key('ok'); assert.deepEqual(went.pop(), ['school', { from: 'howto' }]);
  const b = open(null); b.click(); assert.deepEqual(went.pop(), ['school', { from: 'howto' }]);
  // Dal pulsante, un clic su una voce o sulla scheda aperta lo lascia: la conferma dopo non apre le lezioni.
  for (const [x, y] of [[40, 100], [130, 44]]) { const d = open(null); d.key('up'); d.click(x, y); d.key('ok'); assert.equal(went.length, 0, `${x},${y}`); }
  const c = open(() => {}); c.key('up'); c.key('ok'); c.click(); assert.equal(went.length, 0, 'la gara in pausa andrebbe persa');
});

test('le cinque barre ci sono tutte, e senza percentuali', () => {
  assert.deepEqual(STATS_TEXT.map((e) => e.id).slice(0, 6), ['somma', 'speed', 'accel', 'weight', 'handling', 'traction']);
  for (const e of STATS_TEXT) assert.doesNotMatch(e.up + e.down, /%/);
});

test('il comando nominato è quello di chi legge', () => {
  const say = (o, text = 'Tieni {drift}. {fwd} lancia avanti.') => fillKeys({ keys: DEFAULT_KEYS, keyHalf: () => 0, ...o }, text);
  assert.equal(say({ device: 'keyboard' }), 'Tieni Spazio. R lancia avanti.');
  assert.equal(say({ device: 'keyboard', keys: [{ ...DEFAULT_KEYS[0], drift: ['KeyV'] }, {}] }), 'Tieni V. R lancia avanti.', 'anche se ha cambiato i tasti');
  const kb = (...devs) => ({ device: 'keyboard', seated: true, seats: { list: devs.map((dev) => ({ dev })) } });
  assert.equal(say(kb('p0', 'k1')), 'Tieni Punto. L lancia avanti.', 'chi in compagnia ha le frecce legge le sue');
  assert.equal(say(kb('k1', 'k0')), 'Tieni Spazio o Punto. R o L lancia avanti.', 'in due alla tastiera si leggono tutte e due');
  assert.deepEqual(richLines(art, { keys: DEFAULT_KEYS, ...kb('k0', 'k1') }, '{item}: parte.', 300)[0].map((p) => p.s), ['E', '/', 'Virgola', ': parte.']);
  assert.equal(say({ device: 'pad', padKind: 'ps' }), 'Tieni R1. Stick destro in su lancia avanti.');
  assert.equal(say({ device: 'touch' }), 'Tieni SALTO. OGG trascinato in su lancia avanti.');
  assert.equal(fillKeys({ device: 'pad', padKind: 'xbox' }, '{item} e {drift}', { many: true }), 'Il tasto oggetto e il salto', 'a schermo diviso ognuno ha i suoi tasti');
});

test('i consigli c\'entrano con la gara che parte e non si ripetono subito', () => {
  const race = { mode: MODE.RACE, trackId: 'prato', laps: 3, items: true, power: true, players: Array(8).fill({}) }, texts = (config, o) => tipsFor(aboutRace({ ...race, ...config }, o)).map((x) => x.text).join(' ');
  assert.match(texts({}), /Megafono/); assert.doesNotMatch(texts({}), /antigravità|palloncini|Triplo peperoncino/);
  assert.doesNotMatch(texts({ items: false }), /\{item\}|casella|Megafono|Cassa TNT|inchiostro|Fantasmino/, 'senza oggetti');
  assert.doesNotMatch(texts({ power: false }), /potenziato/); assert.match(texts({ trackId: 'stelle' }), /antigravità/); assert.doesNotMatch(texts({ laps: 1 }), /lampeggia/);
  assert.doesNotMatch(texts({ players: [{}] }), /Corona|para un colpo|Fantasmino|inchiostro|Cassa TNT|dietro a un kart/, 'senza avversari'); assert.match(texts({ players: [{}] }), /due caselle/);
  for (const { id } of TRACKS) assert.equal(/erba/.test(texts({ trackId: id })), getTrack(id).surf.some((s) => s === SURF.OFFROAD), `${id}: erba`);
  const trial = texts({ mode: MODE.TRIAL, items: false, players: [{}] }); assert.match(trial, /Triplo peperoncino/); assert.doesNotMatch(trial, /dietro a un kart|\{item\}/);
  const battle = texts({ mode: MODE.BATTLE, trackId: 'cortile' }); assert.match(battle, /palloncini/); assert.doesNotMatch(battle, /rampa|dietro a un kart|Megafono/);
  assert.match(texts({ mode: MODE.BATTLE, rules: { teams: true } }), /squadra/); assert.match(texts({ rules: { knockout: true } }), /gli ultimi 2/);
  for (const [, input] of READERS) for (const many of [false, true]) for (const tip of TIPS) assert.ok(wide(fillKeys(input, tip.text, { many })) <= 770, tip.text);
  const tips = createTips({ input: READERS[0][1] }, () => 0), n = tipsFor(aboutRace(race)).length, seen = Array.from({ length: n }, () => tips.next(race));
  assert.equal(new Set(seen).size, n, 'prima si dicono tutti'); assert.equal(tips.next(race), seen[0]);
});

test('la pausa: il manuale c\'è a gara ferma o per chi guarda, in LAN chi guida non lo apre', () => {
  const buttons = [], input = { device: 'keyboard', keys: DEFAULT_KEYS, missing: [], flush() {}, menu: () => ({}), pointer: () => ({ x: 0, y: 0 }) }, zone = () => false;
  const app = { art: { measure, text() {} }, input, audio: {}, save: { options: {} }, scene: {}, chrome: { button: (c, nav, id) => { buttons.push(id); }, row: zone, footer() {} } };
  const pause = createPauseMenu(app), has = (o) => { buttons.length = 0; pause.show(o); pause.draw(blank()); return buttons.includes('howto'); };
  assert.ok(has({ net: false })); assert.ok(has({ net: true, watch: true })); assert.equal(has({ net: true, watch: false }), false);
});

test('il manuale: schede per nome, tutti gli oggetti in una griglia, si esce dove si era', () => {
  const texts = [], ctx = blank(), keys = {}, input = { keys: DEFAULT_KEYS, keyHalf: () => 0, device: 'keyboard', menu: () => ({ up: false, down: false, left: false, right: false, ok: false, back: false, pause: false, ...keys }), pointer: () => ({ x: 0, y: 0 }), poll() {}, flush() {} };
  const pen = { measure, kart: () => ({ frames: [{ w: 1, h: 1 }] }), icon: () => ({}), portrait: () => ({}), toCanvas: () => ({}), fx: () => [{ w: 1, h: 1 }], entity: () => ({ w: 1, h: 1 }), text: (c, s) => { texts.push(s); return wide(s); } };
  const went = [], app = { art: pen, input, audio: { sfx() {} }, chrome: { header() {}, footer() {}, button() {} }, scene: { set() {}, draw() {} }, go: (...a) => went.push(a), save: {} };
  const page = createHowto(app), press = (k) => { keys[k] = true; page.update(0.1); keys[k] = false; page.update(0.1); };
  for (const p of listed) { page.enter({ page: p.id, entry: p.entries.at(-1).id }); assert.deepEqual([page.page, page.entry], [p.id, p.entries.at(-1).id]); texts.length = 0; page.draw(ctx); assert.ok(texts.includes(p.entries.at(-1).name), p.id); }
  page.enter({ page: 'items', entry: 'buccia' }); press('right'); assert.equal(page.entry, 'buccia3'); press('down'); assert.equal(page.entry, ITEM_IDS[7]); press('up'); press('up'); assert.equal(page.deep, false, 'da sopra la griglia si torna alle schede');
  page.enter({ page: 'nonesiste' }); assert.equal(page.page, 'keys'); page.enter({ from: 'options' }); press('back'); assert.deepEqual(went.at(-1), ['options', { sel: 'pad' }]);
  let left = 0; const inside = createHowto(app, { leave: () => { left++; } }); inside.enter({ page: 'items', entry: 'scudo' }); press.call(null, 'x'); keys.back = true; inside.update(0.1); assert.equal(left, 1, 'dalla pausa si torna alla pausa'); assert.equal(went.length, 1);
  // I nomi delle schede stanno anche con una scheda in più.
  for (const p of PAGES) assert.ok(wide(p.name) <= Math.floor(463 / Math.max(6, PAGES.length)) - 7, p.name);
});

test('la linguetta Telefono si apre col tocco e con enter({page: "touch"}), e si scorre tra le tre', () => {
  const texts = [], ctx = blank(), keys = {}, input = { keys: DEFAULT_KEYS, keyHalf: () => 0, device: 'touch', menu: () => ({ up: false, down: false, left: false, right: false, ok: false, back: false, pause: false, ...keys }), pointer: () => ({ x: 0, y: 0 }), poll() {}, flush() {} };
  const pen = { measure, kart: () => ({ frames: [{ w: 1, h: 1 }] }), icon: () => ({}), portrait: () => ({}), toCanvas: () => ({}), fx: () => [{ w: 1, h: 1 }], entity: () => ({ w: 1, h: 1 }), text: (c, s) => { texts.push(s); return wide(s); } };
  const app = { art: pen, input, audio: { sfx() {} }, chrome: { header() {}, footer() {}, button() {} }, scene: { set() {}, draw() {} }, go() {}, save: { options: { touch: { size: 'medi', lefty: false } } } };
  const page = createHowto(app), press = (k) => { keys[k] = true; page.update(0.1); keys[k] = false; page.update(0.1); };
  // Con device 'touch' si apre sul telefono.
  page.enter({}); assert.equal(page.page, 'keys'); texts.length = 0; page.draw(ctx); assert.ok(texts.includes('Telefono'), 'la linguetta c\'è');
  // Con page 'touch' si apre sul telefono.
  page.enter({ page: 'touch' }); assert.equal(page.page, 'keys'); texts.length = 0; page.draw(ctx); assert.ok(texts.includes('Telefono'));
  // Le frecce scorrono tra tastiera, gamepad e telefono.
  press('down'); press('right'); texts.length = 0; page.draw(ctx); assert.ok(texts.includes('Tastiera'));
  press('right'); texts.length = 0; page.draw(ctx); assert.ok(texts.includes('Gamepad'));
  press('right'); texts.length = 0; page.draw(ctx); assert.ok(texts.includes('Telefono'));
  // Con page 'pad' si apre sul gamepad.
  input.device = 'pad'; page.enter({ page: 'pad' }); press('down'); press('left'); texts.length = 0; page.draw(ctx); assert.ok(texts.includes('Tastiera'));
});

test('i testi col tocco non hanno comandi sconosciuti e stanno nelle schede', () => {
  const touchInput = { device: 'touch', keys: DEFAULT_KEYS, keyHalf: () => 0 };
  for (const p of listed) for (const e of p.entries) {
    const parts = p.parts.filter(([id]) => e[id]), S = e.icon ? SHEET.item : SHEET.text;
    for (const [id] of parts) {
      const text = textOf(touchInput, e, id), lines = richLines(art, touchInput, text, S.w - 20 - (S.label || 0));
      for (const l of lines) for (const w of l) { assert.ok(!/[{}]/.test(w.s), `${e.id}/${id}: comando sconosciuto in «${w.s}»`); assert.notEqual(w.s, '--', `${e.id}/${id}: comando che il tocco non ha`); }
    }
  }
});

test('chi manda in gara dice sempre quale gara è: senza, il consiglio del caricamento non saprebbe a che cosa adattarsi', () => {
  let n = 0;
  for (const dir of ['ui', 'game']) for (const f of readdirSync(new URL(`../../client/${dir}/`, import.meta.url)).filter((x) => x.endsWith('.js'))) {
    const text = readFileSync(new URL(`../../client/${dir}/${f}`, import.meta.url), 'utf8');
    for (const m of text.matchAll(/app\.go\('race', \{\s*(\w+)/g)) { n++; assert.ok(['config', 'session'].includes(m[1]), `${f}: comincia con «${m[1]}»`); }
  }
  assert.ok(n >= 4);
});
