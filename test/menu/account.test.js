import { IO } from '../own.js';
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createSave, DRIVING } = await import('../../client/game/save.js');
const { cleanAccount, newAccount, newCode, packAccount, unpackAccount, fileName, isNamed } = await import('../../client/game/account.js');
const { GAME, CHARACTERS, KARTS, TRACKS, CUPS, MAX_ACCOUNTS } = await import('../../shared/constants.js');

const BASE = `turbo-${GAME}-kart`, V1 = `${BASE}:v1`, V2 = `${BASE}:v2`;
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };
const time = (ticks) => ({ total: { ticks, char: CHARACTERS[1].id, body: KARTS[1].id }, lap: { ticks: Math.round(ticks / 3), char: CHARACTERS[1].id, body: KARTS[1].id } });
const oldSave = (over = {}) => ({
  v: 1, driving: 2, options: { music: 0.2, sfx: 0.5, scale: 'intera', crt: true, calm: false, ghost: false, keys: [{ accel: ['KeyU'] }, null] },
  profile: { picks: [{ char: CHARACTERS[2].id, body: KARTS[2].id }, { char: CHARACTERS[3].id, body: KARTS[3].id }], cc: '150', cup: CUPS[1].id, trackId: TRACKS[5].id, bots: 6, skill: 'difficile', items: false, laps: 5 },
  records: { 'prato:150': time(4000), 'neon:specchio': time(4400) }, oldRecords: { 'prato:150': time(5200) },
  trophies: { 'saetta:150': { rank: 1, stars: 3, points: 60 }, 'peperoncino:50': { rank: 3, stars: 0, points: 31 } }, extra: { nomeLan: 'Lia', altro: 7 }, ...over,
});

test('il salvataggio di prima diventa il primo account senza perdere nulla, e resta dov\'era', () => {
  const old = oldSave(), text = JSON.stringify(old), st = memory({ [V1]: text, [`${BASE}:fantasma:2:prato:150`]: '{"v":1}' }), s = createSave(st);
  assert.equal(s.accounts.length, 1); assert.equal(s.active.name, 'Lia'); assert.equal(s.active.char, CHARACTERS[2].id); assert.match(s.active.code, /^[a-z0-9]{16}$/);
  assert.deepEqual([s.options.music, s.options.scale, s.options.crt, s.options.ghost, s.options.keys[0].accel], [0.2, 'intera', true, false, ['KeyU']]);
  const p = s.profile;
  assert.deepEqual([p.cc, p.cup, p.trackId, p.bots, p.skill, p.items, p.laps], ['150', CUPS[1].id, TRACKS[5].id, 6, 'difficile', false, 5]);
  assert.deepEqual(p.picks.map((e) => e.char).slice(0, 2), [CHARACTERS[2].id, CHARACTERS[3].id]);
  assert.deepEqual(s.trophies, old.trophies); assert.equal(s.get('altro'), 7);
  assert.equal(s.books[2]['prato:150'].total.ticks, 4000); assert.equal(s.books[2]['neon:specchio'].lap.ticks, 1467); assert.equal(s.books[1]['prato:150'].total.ticks, 5200);
  assert.equal(s.timeBy(s.books[2]['prato:150'].total), 'Lia');
  assert.equal(st.m.get(V1), text, 'la riserva non si tocca');
  const code = s.active.code, again = createSave(st);
  assert.equal(again.active.code, code, 'il codice resta quello'); assert.equal(again.accounts.length, 1); assert.deepEqual(again.trophies, old.trophies);
  again.clearProgress(); assert.equal(st.m.get(V1), text); assert.deepEqual(createSave(st).trophies, {}, 'cancellare non fa tornare il vecchio salvataggio');
});

test('ogni forma di salvataggio che è esistita si carica, e quelle rovinate non fermano il gioco', () => {
  const shapes = {
    primo: { v: 1, options: { music: 0.4, pads: ['1', 'no'] }, profile: { players: 2, picks: [{ char: CHARACTERS[4].id, body: KARTS[4].id }] }, records: { 'prato:100': time(6000) }, trophies: { 'saetta:100': { rank: 1, stars: 2, points: 55 } } },
    'senza nome': oldSave({ extra: {} }), 'senza extra': oldSave({ extra: undefined }), 'guida del futuro': oldSave({ driving: 7 }),
  };
  for (const [name, raw] of Object.entries(shapes)) {
    const s = createSave(memory({ [V1]: JSON.stringify(raw) }));
    assert.ok(Object.keys(s.trophies).length, name); assert.ok(Object.values(s.books).some((b) => Object.keys(b).length), name);
  }
  assert.equal(createSave(memory({ [V1]: JSON.stringify(shapes.primo) })).books[1]['prato:100'].total.ticks, 6000);
  const next = createSave(memory({ [V1]: JSON.stringify(shapes['guida del futuro']) })); assert.equal(next.books[7]['prato:150'].total.ticks, 4000); assert.equal(next.books[6]['prato:150'].total.ticks, 5200);

  const whole = JSON.stringify(oldSave());
  for (const raw of ['', '{', 'null', '7', '[]', '"ciao"', '{"v":99}', '{"v":1}', '{"v":1,"options":7,"profile":[],"records":"x","trophies":[1],"extra":"no"}', whole.slice(0, 300), whole.replace('"rank":1', '"rank":"1"'),
    '{"v":1,"profile":{"picks":[null,5,{"char":[],"body":{}}],"bots":"tanti","laps":1e99},"records":{"prato:150":{"total":{"ticks":-4}},"x":null},"extra":{"nomeLan":{"a":1}},"driving":"due"}',
    '{"v":1,"trophies":{"__proto__":{"rank":1},"saetta:100":{"rank":1,"stars":99,"points":null}}}']) {
    const s = createSave(memory({ [V1]: raw })); usable(s, raw);
    usable(createSave(memory({ [V2]: raw })), raw);
  }
  assert.equal(createSave(memory({ [V1]: whole.replace('"rank":1', '"rank":"1"') })).trophy('peperoncino', '50').rank, 3, 'una voce storta non trascina le altre');
});
function usable(s, what) {
  assert.ok(s.accounts.length >= 1 && s.accounts.length <= MAX_ACCOUNTS, what);
  for (const a of s.accounts) {
    assert.match(a.code, /^[a-z0-9]{16}$/); assert.ok(a.name, what); assert.equal(a.profile.picks.length, 4);
    for (const p of a.profile.picks) assert.ok(CHARACTERS.some((c) => c.id === p.char) && KARTS.some((k) => k.id === p.body), what);
    for (const n of [a.wallet.coins, a.stats.races, a.stats.wins, a.profile.bots, a.profile.laps]) assert.ok(Number.isInteger(n), what);
  }
  assert.ok(Number.isFinite(s.options.music)); assert.ok(s.books[DRIVING]); s.persist();
}

test('un salvataggio nuovo rovinato si mette da parte e si riparte dalla riserva', () => {
  const st = memory({ [V1]: JSON.stringify(oldSave()), [V2]: '{"v":2,"accounts":[{"code":"tagl' }), s = createSave(st);
  assert.equal(st.m.get(`${V2}:rovinato`), '{"v":2,"accounts":[{"code":"tagl'); assert.equal(s.active.name, 'Lia'); assert.equal(s.trophy('saetta', '150').stars, 3);
  // Rovinato solo a metà: si tiene tutto ciò che si legge
  const good = JSON.parse(st.m.get(V2)); good.accounts.push(null, 'x', { code: 'corto', name: 'Bea', wallet: { coins: 1e99, paid: { a: 'x', b: 3 } }, shiny: { [IO]: ['prato', 'prato', 4] }, stats: { races: -3, wins: 9 }, seen: 'no' }); good.machine.places = ['boh', 4]; good.machine.last = 'boh';
  const half = createSave(memory({ [V2]: JSON.stringify(good) })), bea = half.accounts[1];
  assert.equal(half.accounts.length, 2); assert.deepEqual([bea.name, bea.wallet.coins, bea.wallet.paid, bea.shiny, bea.stats.races, bea.stats.wins, bea.seen], ['Bea', 1e7, { b: 3 }, { [IO]: ['prato'] }, 0, 0, []]);
  usable(half, 'a metà'); assert.equal(half.active.name, 'Lia'); assert.deepEqual([0, 1, 2, 3].map(half.placeAt), [null, null, null, null]);
});

test('i vecchi «Giocatore 1» prendono un numero loro, senza doppioni', () => {
  const st = memory(), s = createSave(st); s.create({ name: 'Lia' }); s.create();
  const old = JSON.parse(st.m.get(V2)); old.accounts.forEach((a, i) => { if (i !== 1) a.name = `Giocatore ${i + 1}`; }); st.m.set(V2, JSON.stringify(old));
  const now = createSave(st).accounts.map((a) => a.name); assert.equal(now[1], 'Lia'); assert.match(now[0], /^Giocatore \d\d$/); assert.match(now[2], /^Giocatore \d\d$/); assert.notEqual(now[0], now[2]);
});

test('account: massimo otto, nomi diversi, mai senza nessuno, ognuno coi suoi trofei', () => {
  const st = memory(), s = createSave(st), first = s.active.code;
  const born = s.active.name; assert.match(born, /^Giocatore [1-9]\d$/); assert.equal(isNamed(s.active), false); assert.equal(createSave(st).active.name, born, 'riaprendo non cambia');
  const b = s.create({ name: '  Bea  ', char: CHARACTERS[3].id }), c = s.create({ name: 'bea' }), d = s.create();
  assert.deepEqual(s.accounts.map((a) => a.name).slice(0, 3), [born, 'Bea', 'bea 2']); assert.match(s.account(d).name, /^Giocatore [1-9]\d$/); assert.equal(s.account(b).profile.picks[0].char, CHARACTERS[3].id);
  s.addTrophy('saetta', '100', { rank: 1, stars: 1, points: 50 }); s.use(b); assert.equal(s.trophy('saetta', '100'), null); s.profile.cc = '200'; s.persist();
  const again = createSave(st); assert.equal(again.active.code, b); assert.equal(again.profile.cc, '200'); assert.equal(again.account(first).profile.cc, '100'); assert.equal(again.account(first).trophies['saetta:100'].rank, 1);
  assert.equal(s.rename(c, born).name, 'Giocatore 2'); assert.equal(s.rename(c, '   ').name, 'Giocatore 2'); assert.equal(s.rename(c, 'Un nome lunghissimo').name, 'Un nome lung');
  while (s.accounts.length < MAX_ACCOUNTS) assert.ok(s.create()); assert.equal(s.create({ name: 'Nono' }), null);
  assert.equal(new Set(s.accounts.map((a) => a.name)).size, MAX_ACCOUNTS); assert.equal(new Set(s.accounts.map((a) => a.code)).size, MAX_ACCOUNTS);
  assert.equal(s.remove(b), true); assert.notEqual(s.active.code, b); assert.equal(s.account(b), null); assert.equal(s.use(b), false); assert.equal(s.update(b, () => ({ name: 'x' })), null); assert.ok(d);
  for (const a of [...s.accounts].slice(1)) s.remove(a.code);
  assert.equal(s.accounts.length, 1); assert.equal(s.remove(s.accounts[0].code), false); assert.equal(createSave(st).accounts.length, 1);
});

test('posti dello schermo diviso: ognuno col suo account o ospite, mai due volte lo stesso', () => {
  const st = memory(), s = createSave(st), a = s.active.code, b = s.create({ name: 'Bea' });
  assert.deepEqual([0, 1, 2, 3].map(s.placeAt), [a, null, null, null]);
  s.setPlace(1, b); s.account(b).profile.picks[0].char = CHARACTERS[5].id; assert.equal(s.pickAt(1).char, CHARACTERS[5].id);
  s.setPlace(2, a); assert.deepEqual([0, 1, 2].map(s.placeAt), [null, b, a]);
  s.pickAt(0).char = CHARACTERS[6].id; assert.notEqual(s.profile.picks[0].char, CHARACTERS[6].id, 'l\'ospite non cambia le scelte di nessuno'); assert.equal(s.pickAt(3), s.profile.picks[3]);
  assert.deepEqual([0, 1, 2, 3].map(createSave(st).placeAt), [null, b, a, null]);
  s.use(b); assert.deepEqual([0, 1, 2].map(s.placeAt), [b, null, a]); s.remove(a); assert.equal(s.placeAt(2), null);
  const guest = s.update(null, (g) => ({ wallet: { ...g.wallet, coins: 9 } })); assert.equal(guest.wallet.coins, 9); assert.equal(s.account(null).wallet.coins, 0);
});

test('due schede aperte: i progressi dell\'una non cancellano quelli dell\'altra', () => {
  const st = memory(), one = createSave(st), two = createSave(st), code = one.active.code;
  one.addTrophy('saetta', '100', { rank: 2, stars: 0, points: 40 }); two.profile.bots = 3; two.persist();
  two.addTrophy('peperoncino', '100', { rank: 1, stars: 0, points: 44 }); one.addTime('neon', '100', { total: 900, lap: 280, char: CHARACTERS[0].id, body: KARTS[0].id }); two.addTime('prato', '100', { total: 800, lap: 260, char: CHARACTERS[0].id, body: KARTS[0].id });
  const bea = two.create({ name: 'Bea' }); one.options.music = 0; one.persist();
  const s = createSave(st); assert.deepEqual(Object.keys(s.account(code).trophies).sort(), ['peperoncino:100', 'saetta:100']); assert.ok(s.record('neon', '100').total && s.record('prato', '100').total); assert.ok(s.account(bea)); assert.ok(one.account(bea));
  two.remove(bea); one.persist(); assert.equal(one.account(bea), null, 'cancellato di là, sparisce anche di qua');
});

test('«Porta con te»: il file torna uguale, e quelli sbagliati si rifiutano con una frase', () => {
  const here = createSave(memory({ [V1]: JSON.stringify(oldSave()) })), code = here.active.code;
  here.update(code, (a) => ({ wallet: { coins: 120, earned: 300, paid: { 'coppa:saetta:150': 20, 'coppa:peperoncino:50': 5, 'trofeo:prato': 5 } }, garage: { ...a.garage, owned: ['tinta:rossa'], rarity: { [IO]: 2 }, looks: { [IO]: { paint: 'rossa', shiny: false, rarity: 2 } } }, giro: {
    v: 1, cc: 100, land: 'terracasa', at: { land: 'terracasa', x: 3.5, y: 8, ang: 1 }, trophies: { prato: true }, rivals: {}, relics: {}, tokens: {}, crystals: {}, gems: {}, final: 0, losses: {}, hinted: false, seen: [], kept: {},
  } }));
  const text = here.exportAccount(code), there = createSave(memory());
  const got = there.readAccount(text); assert.equal(got.clash, null); assert.deepEqual(got.account, here.active);
  assert.equal(there.accounts.length, 1, 'leggere non scrive'); assert.equal(there.putAccount(got.account), code); assert.deepEqual(there.account(code), here.active); assert.deepEqual(Object.keys(there.books[DRIVING]), [], 'i tempi restano sul computer dove sono stati fatti');

  here.update(code, (a) => ({ wallet: { ...a.wallet, coins: 5 } }));
  const again = here.readAccount(text); assert.equal(again.clash.wallet.coins, 5); here.putAccount(again.account); assert.equal(here.account(code).wallet.coins, 120, 'si tiene uno dei due, non si somma'); assert.equal(here.accounts.length, 1);

  const raw = JSON.parse(text);
  for (const [bad, why] of [['', /non contiene/], ['{}', /non contiene/], ['[1]', /non contiene/], ['PK\u0003', /non contiene/], [text.slice(0, -20), /non contiene/], [JSON.stringify({ ...raw, app: 'scacchi' }), /altro gioco/], [JSON.stringify({ ...raw, v: 2 }), /più nuova/],
    [text.replace('"coins":120', '"coins":999'), /danneggiato/], [JSON.stringify({ ...raw, account: null }), /danneggiato/], ['x'.repeat(200001), /troppo grande/], [42, /troppo grande/]]) {
    const r = here.readAccount(bad); assert.match(r.error, why); assert.equal(r.account, undefined);
  }
  while (there.accounts.length < MAX_ACCOUNTS) there.create(); assert.equal(there.putAccount(newAccount({ name: 'Zoe' })), null); assert.ok(there.putAccount(got.account), 'uno già qui si aggiorna sempre');
  assert.equal(fileName({ name: 'Perché no?' }), `${BASE}-perche-no.json`); assert.equal(fileName({ name: '??' }), `${BASE}-account.json`);
});

test('le coppe vinte prima del Garage si pagano al primo avvio, una volta sola', () => {
  const st = memory({ [V1]: JSON.stringify(oldSave()) }), s = createSave(st), { code } = s.active;
  assert.deepEqual(s.active.wallet, { coins: 25, earned: 25, paid: { 'coppa:saetta:150': 20, 'coppa:peperoncino:50': 5 } }); assert.deepEqual(s.arrears, { [code]: 25 });
  const again = createSave(st); assert.equal(again.active.wallet.coins, 25); assert.deepEqual(again.arrears, {}, 'si annuncia una volta');
  // Un account di prima della tabella dei premi, o arrivato da un file: riceve solo ciò che manca.
  again.update(code, () => ({ wallet: { coins: 3, earned: 23, paid: { 'coppa:saetta:150': 20 } } }));
  const third = createSave(st); assert.equal(third.active.wallet.coins, 8); assert.deepEqual(third.arrears, { [code]: 5 }); assert.deepEqual(createSave(st).arrears, {});
  assert.deepEqual(createSave(memory()).arrears, {});
});

test('pulire un account è stabile, regge qualunque cosa e un account pieno sta nel limite del file', () => {
  for (const v of [null, 0, 'x', [], { profile: 3, trophies: [], medals: { prato: 9, neon: 2 }, garage: { owned: [1, {}, 'a b'], looks: { [IO]: { a: { b: 1 }, c: 'x' } } }, giro: [1], feats: { a: 1, b: true }, title: 3 }]) {
    const a = cleanAccount(v); assert.deepEqual(cleanAccount(a), a); assert.deepEqual(cleanAccount(JSON.parse(JSON.stringify(a))), a);
  }
  assert.deepEqual(cleanAccount({ medals: { prato: 9, neon: 2 } }).medals, { neon: 2 });
  const full = newAccount({ name: 'Pieno' }), chars = CHARACTERS.map((c) => c.id);
  full.garage.owned = Array.from({ length: 300 }, (_, i) => `articolo:numero-${i}`); full.shiny = Object.fromEntries(chars.map((c) => [c, TRACKS.map((t) => t.id)])); full.seen = Array.from({ length: 32 }, () => newCode());
  full.stats.duels = Object.fromEntries(Array.from({ length: 60 }, () => [`k${newCode().slice(0, 10)}`, { name: 'Nome lunghis', w: 1000, l: 1000 }]));
  const text = packAccount(cleanAccount(full)); assert.ok(text.length < 60000, `${text.length} caratteri`); assert.deepEqual(unpackAccount(text).account, full);
  assert.equal(new Set(Array.from({ length: 200 }, newCode)).size, 200);
});

test('senza spazio si gioca lo stesso e non si perde ciò che c\'era', () => {
  const st = memory({ [V1]: JSON.stringify(oldSave()) }), s = createSave({ ...st, setItem: () => { throw new Error('quota'); } });
  assert.equal(s.active.name, 'Lia'); assert.equal(s.persist(), false); assert.ok(s.create({ name: 'Bea' })); assert.equal(s.addTrophy('saetta', '50', { rank: 1, stars: 0, points: 44 }), true); assert.equal(s.accounts.length, 2);
});

test('un titolo si porta solo con la sua impresa: senza, il salvataggio lo lascia cadere', () => {
  const titled = (feats) => cleanAccount({ ...newAccount({ name: 'Lia' }), feats, title: 'campione' }).title;
  assert.equal(titled({ campione: true }), 'campione');
  for (const feats of [{}, null, { campione: 1 }, { capofila: true }]) assert.equal(titled(feats), '');
});
