// Extra: novità, versione, aggiornamenti e crediti, senza browser.
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { NEWS } from '../../shared/news-own.js';
import { CARDS, cleanNews, compareVersions, isVersion, newsSince, dateWords } from '../../shared/version.js';
import { GAME, TRACKS, ITEMS, GIRO_OPEN } from '../../shared/constants.js';
import { measure } from '../../client/art/font.js';

const { FIGURE_NAMES } = await import('../../client/ui/news-art.js');
const { createSave } = await import('../../client/game/save.js');
const { createNewsSeen } = await import('../../client/game/news-seen.js');
const { createUpdates, readVersion } = await import('../../client/game/updates.js');
const { whenWords } = await import('../../client/ui/version.js');
const { CREDITS, LINKS } = await import('../../client/data/credits.js');
const { wrapText } = await import('../../client/ui/kit.js');

const root = new URL('../../', import.meta.url), read = (f) => readFileSync(new URL(f, root), 'utf8'), pkg = JSON.parse(read('package.json'));
const storage = (seed = {}) => { const m = new Map(Object.entries(seed)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), m }; };

test('le novità hanno una voce per la versione di adesso, in cima', () => {
  assert.ok(isVersion(pkg.version));
  assert.equal(NEWS[0].version, pkg.version);
  assert.equal(JSON.parse(read('package-lock.json')).version, pkg.version);
  for (let i = 1; i < NEWS.length; i++) assert.ok(compareVersions(NEWS[i - 1].version, NEWS[i].version) > 0, 'dalla più recente');
});

test('ogni scheda ha una figura che esiste, un titolo e al massimo due righe', () => {
  const art = { measure }, small = { font: 'small' };
  for (const n of NEWS) {
    assert.ok(dateWords(n.date), n.version);
    assert.ok(measure(`${n.title}, ${dateWords(n.date)}`, small) + measure(`Novità ${n.version}`, { font: 'big' }) <= 340, `titolo troppo lungo: ${n.title}`);
    assert.ok(n.cards.length >= CARDS.min && n.cards.length <= CARDS.max, `${n.version}: da ${CARDS.min} a ${CARDS.max} schede`);
    for (const c of n.cards) {
      const [name, ids = ''] = c.figure.split(':');
      assert.ok(FIGURE_NAMES.includes(name), c.figure);
      if (name === 'piste' || name === 'giri') for (const id of ids.split(',')) assert.ok(TRACKS.some((t) => t.id === id), id);
      if (name === 'oggetti') for (const id of ids.split(',')) assert.ok(ITEMS[id], id);
      assert.ok(measure(c.title, { font: 'big' }) <= 380, c.title);
      assert.ok(wrapText(art, c.text, 368, small).length <= 2, `troppo lunga: ${c.title}`);
    }
  }
  assert.deepEqual(cleanNews(NEWS), NEWS, 'la pulizia non tocca le nostre');
});

test('l\'elenco delle novità è JSON: si legge senza eseguirlo', () => {
  const text = read('shared/news-own.js'), at = text.indexOf('export const NEWS = ') + 'export const NEWS = '.length;
  assert.deepEqual(JSON.parse(text.slice(at).trim().replace(/;$/, '')), NEWS);
});

test('dove il Giro è nascosto le novità non ne parlano: di monete solo le dieci che si raccolgono in pista', () => {
  if (!GIRO_OPEN) assert.doesNotMatch(JSON.stringify(NEWS), /garage|passaporto|profilo|obiettiv|(?<!dieci )monet|shiny|rarità|medagli|grande giro|avventura/i);
});

test('dalle novità arrivate in rete resta solo testo breve', () => {
  const card = { figure: 'logo', title: 'a', text: 'b' };
  assert.deepEqual(cleanNews(null), []); assert.deepEqual(cleanNews('x'), []); assert.deepEqual(cleanNews([null, 3, {}, { version: '1.0', cards: [card] }, { version: '1.0.0' }]), []);
  const [n] = cleanNews([{ version: '3.0.0', date: '<b>', title: 5, cards: [{ figure: {}, title: 'T\n\u0007 i  ', text: 'x'.repeat(999), extra: 1 }, { title: '' }, null, ...Array(20).fill(card)] }]);
  assert.equal(n.date, ''); assert.equal(n.title, ''); assert.deepEqual(n.cards[0], { figure: '', title: 'T i', text: 'x'.repeat(CARDS.text) });
  assert.ok(n.cards.length <= CARDS.max);
  assert.deepEqual(cleanNews([{ version: '1.0.0', cards: [card] }, { version: '1.10.0', cards: [card] }, { version: '1.9.0', cards: [card] }]).map((v) => v.version), ['1.10.0', '1.9.0', '1.0.0']);
});

test('novità all\'avvio: solo a chi c\'era già, una volta, di tutte le versioni saltate', () => {
  const news = ['3.0.0', '2.0.0', '1.0.0'].map((version) => ({ version }));
  const versions = (s, o = {}) => createNewsSeen(s, { host: 'localhost', news, ...o }).pending().map((n) => n.version);
  const disk = storage();
  assert.deepEqual(versions(createSave(disk)), [], 'chi comincia adesso no');
  assert.deepEqual(versions(createSave(disk)), [], 'nemmeno riaprendo');

  const key = `turbo-${GAME}-kart`, old = () => createSave(storage({ [`${key}:v1`]: JSON.stringify({ v: 1 }) }));
  const save = old(), seen = createNewsSeen(save, { host: '127.0.0.1', news });
  assert.deepEqual(seen.pending().map((n) => n.version), ['3.0.0', '2.0.0']);
  seen.mark(); assert.deepEqual(seen.pending(), []);
  save.set('novita', '2.0.0'); assert.deepEqual(versions(save), ['3.0.0']);
  save.set('novita', '4.0.0'); assert.deepEqual(versions(save), [], 'tornati a una versione vecchia');
  save.set('novita', { a: 1 }); assert.deepEqual(versions(save), ['3.0.0', '2.0.0'], 'un dato rovinato non ferma nulla');

  const guest = old(), first = createNewsSeen(guest, { host: '192.168.1.20', news });
  assert.deepEqual(first.pending(), []); assert.deepEqual(first.pending(), [], 'nemmeno ripassando dal titolo');
  assert.equal(versions(guest, { host: '192.168.1.20' }).length, 2, 'la volta dopo sì');
});

/** Server finto: `api` risponde a GET /api/version, `posts` raccoglie le richieste. */
function fake(api) {
  const posts = [];
  let token = 0;
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
  return { posts, get token() { return `g${token}`; }, fetch: async (path, o) => {
    if (!o?.method) return reply(200, { ...api, token: `g${++token}` });
    posts.push({ path, ...JSON.parse(o.body) });
    if (posts.at(-1).token !== `g${token}`) return reply(403, {});
    return path === '/api/update' && api.refuse ? reply(409, { error: api.refuse, code: 'room' }) : reply(202, { step: 'download' });
  } };
}
const info = { version: '2.0.0', host: true, latest: '2.1.0', news: [], canUpdate: true, reason: '', code: '', commands: [], checkedAt: 1, checking: false, failed: false, auto: true };

test('la risposta del server si prende solo se ha la forma giusta', () => {
  for (const bad of [null, 'x', {}, { version: 'due' }]) assert.equal(readVersion(bad), null);
  const v = readVersion({ version: '2.0.0', host: false, canUpdate: true, latest: '<i>', commands: ['git pull', 3], news: 'x', checkedAt: 'ieri' });
  assert.equal(v.canUpdate, false, 'un ospite non aggiorna mai'); assert.equal(v.latest, null); assert.deepEqual(v.commands, ['git pull']); assert.deepEqual(v.news, []); assert.equal(v.checkedAt, null);
});

test('controllo e aggiornamento portano ogni volta un gettone fresco', async () => {
  const s = fake({ ...info }), u = createUpdates({ fetch: s.fetch, follow: async ({ onStep }) => { onStep('apply'); assert.equal(u.step, 'apply'); return 'Non si avvia'; } });
  await u.load(); assert.equal(u.newer, '2.1.0');
  assert.equal(await u.check(), true); assert.equal(await u.check(false), true);
  assert.deepEqual(s.posts.map(({ path, auto }) => [path, auto]), [['/api/check', undefined], ['/api/check', false]]);
  assert.equal(new Set(s.posts.map((p) => p.token)).size, 2);
  await u.update(); assert.equal(s.posts.at(-1).path, '/api/update'); assert.equal(u.error, 'Non si avvia'); assert.equal(u.step, '');
});

test('un rifiuto si spiega, un guasto non disturba', async () => {
  const no = fake({ ...info, refuse: 'C\'è una stanza aperta.' }), u = createUpdates({ fetch: no.fetch, follow: () => assert.fail('non deve partire') });
  await u.update(); assert.equal(u.error, 'C\'è una stanza aperta.');
  const mute = createUpdates({ fetch: async () => { throw new Error('rete'); } });
  await mute.load(); assert.equal(mute.status, 'muto'); assert.equal(mute.newer, ''); assert.equal(await mute.check(), false); assert.ok(mute.error);
  const old = createUpdates({ fetch: async () => ({ ok: false, status: 404 }) });
  await old.load(); assert.equal(old.status, 'muto');
});

test('mentre il server controlla si richiede, ma non per sempre', async () => {
  let asked = 0;
  const jobs = [], u = createUpdates({ fetch: async () => { asked++; return { ok: true, json: async () => ({ ...info, checking: true }) }; }, later: (fn) => jobs.push(fn) });
  await u.load();
  while (jobs.length) { jobs.shift()(); await new Promise(setImmediate); }
  assert.ok(asked > 5 && asked < 40, `${asked} richieste`);
});

test('quando è stato l\'ultimo controllo', () => {
  const now = new Date(2026, 11, 25, 15, 0).getTime();
  assert.equal(whenWords(null, now), 'mai');
  assert.equal(whenWords(new Date(2026, 11, 25, 9, 5).getTime(), now), 'oggi alle 9:05');
  assert.equal(whenWords(new Date(2026, 11, 24, 23, 59).getTime(), now), 'ieri alle 23:59');
  assert.equal(whenWords(new Date(2026, 11, 2, 8, 0).getTime(), now), 'il 2/12');
  assert.equal(dateWords('2027-02-01'), '1º febbraio 2027'); assert.equal(dateWords('boh'), ''); assert.equal(dateWords(undefined), '');
});

test('nei crediti c\'è chi risulta dalle licenze, e i collegamenti sono di questo gioco', () => {
  const text = JSON.stringify(CREDITS), notice = existsSync(new URL('NOTICE', root)) ? read('NOTICE') : '';
  const holders = [...`${read('LICENSE')}\n${notice}`.matchAll(/^\s*Copyright \(c\) \d+ (.+)$/gm)].map((m) => m[1].trim());
  for (const name of new Set(holders)) assert.ok(text.includes(name), name);
  for (const dep of [...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies)]) assert.ok(text.includes(dep), dep);
  assert.equal(LINKS.repo, `https://github.com/EmanueleRsp/${pkg.name}`); assert.ok(read('README.md').includes(LINKS.repo)); assert.equal(LINKS.issues, `${LINKS.repo}/issues`);
});
