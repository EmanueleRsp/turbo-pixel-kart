// I nomi per chi gioca: nessuno di quelli di prima torna in un testo. Gli identificatori restano i loro, quindi qui contano solo le frasi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ITEMS } from '../../shared/constants.js';
import { NIGHT_NAME } from '../../shared/night.js';
import { FEATS } from '../../shared/progress/feats.js';
import { OLD, oldNames, textsOf } from './testi.js';

const root = new URL('../../', import.meta.url).pathname, read = (f) => readFileSync(join(root, f), 'utf8');
const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

/** Una parola sola, minuscola, è quasi sempre un identificatore: qui si guardano solo le frasi e ciò che ha una maiuscola. */
const isId = (s) => /^[\w./:,…-]*$/.test(s) && !/^[A-ZÀ-Ý]/.test(s) || /\.(js|css|json|svg)$/.test(s);

test('nessun nome di prima nei testi del gioco', () => {
  const found = [];
  for (const f of ['client', 'shared', 'server'].flatMap(walk).filter((n) => n.endsWith('.js'))) {
    for (const { line, text } of textsOf(read(f))) {
      if (isId(text)) continue;
      for (const why of oldNames(text)) found.push(`${f}:${line} ${why}, in «${text.trim()}»`);
    }
  }
  assert.deepEqual(found, []);
});

test('una parola sola e minuscola scritta a schermo: nemmeno lì', () => {
  // Dove si compone una frase con una parola scelta al volo: `Chiudere ${…}`, l'etichetta sotto a un numero.
  const WORDS = /^(imprese|serata|passaporto|andatura|rival[ei]|terr[ae]|gettoni|bucce|dischett[oi]|cercator[ei]|calamaio|jolly)$/, found = [];
  // Chi le usa come identificatori: scheda del Profilo, disegni delle novità, modalità della stanza, suoni, tipi di varco.
  const IDS = { 'client/ui/passport.js': ['imprese'], 'client/ui/howto-giro.js': ['passaporto'], 'shared/news-own.js': ['serata', 'passaporto'], 'client/net/ui-room.js': ['serata'], 'client/net/ui-race.js': ['serata'], 'shared/net/protocol.js': ['serata'], 'shared/night.js': ['serata'], 'client/ui/help-cards.js': ['serata'], 'client/ui/howto-text.js': ['serata'], 'server/room.js': ['serata'] };
  const kinds = new Set(['rivale', 'terra']);
  for (const f of ['client', 'shared', 'server'].flatMap(walk).filter((n) => n.endsWith('.js'))) for (const { line, text } of textsOf(read(f))) if (WORDS.test(text) && !kinds.has(text) && !IDS[f]?.includes(text)) found.push(`${relative('.', f)}:${line} «${text}»`);
  assert.deepEqual(found, []);
});

test('nemmeno nelle pagine da leggere', () => {
  for (const f of ['README.md', 'AVVIO.md', 'client/index.html'].filter((n) => existsSync(join(root, n)))) {
    // Gli indirizzi delle immagini e il testo tra apici inversi sono nomi di file e comandi.
    read(f).replace(/\]\([^)]*\)|src="[^"]*"|`[^`]*`/g, '').split('\n').forEach((l, i) => assert.deepEqual(oldNames(l), [], `${f}:${i + 1}`));
  }
});

test('gli oggetti si chiamano così', () => {
  const names = Object.fromEntries(Object.entries(ITEMS).map(([id, e]) => [id, e.name]));
  assert.deepEqual([names.buccia, names.buccia3, names.disco, names.disco3, names.cacciatore, names.cacciatore3], ['Banana', 'Tripla banana', 'Disco', 'Triplo disco', 'Disco a ricerca', 'Triplo disco a ricerca']);
  assert.deepEqual([names.inchiostro, names.razzo, names.pianta, names.cassa, names.scudo, names.ampolla, names.velo, names.otto], ['Inchiostro', 'Super razzo', 'Pianta carnivora', 'Cassa TNT', 'Scudo', 'Pozione', 'Invisibilità', 'Otto in uno']);
  assert.equal(NIGHT_NAME, 'Torneo a sorpresa'); assert.match(FEATS.at(-1).text, /boss finale dell'Avventura/);
});

test('la prova se ne accorge: frasi di prima, parole a doppio senso, testi composti', () => {
  for (const s of ['Bot difficili', 'Batti il boss nel Grande Giro', 'Corona del Giro', 'Giro …%', 'Riprova Tranquilla', 'Torna alla terra', 'Nelle terre c\'è ancora', 'Batti il rivale', 'Una cassa in testa?', 'La bolla dura', 'Bolla scudo', 'Tre bucce', 'Gettone rosso', 'Vinci la coppa della gemma verde', '… compiute su dodici imprese']) assert.ok(oldNames(s).length, s);
  for (const s of ['Ultimo giro', 'A ogni giro la pista cambia', 'Giro …', 'Giro di prova', 'Terre Mutanti', 'Occhio alle bolle', 'Tutte le … casse', 'Cassa TNT', 'un gettone viola', 'Mancano 3 gettoni rossi', 'Tranquilli, so nuotare.', 'Il kart fuori dal terreno', 'Partenza razzo', 'Bolla', 'Bolla è tuo!', 'Avversari difficili']) assert.deepEqual(oldNames(s), [], s);
  const src = 'const a = `Giro ${n > 1 ? \'della\' : `di ${x}`}%`; // Grande Giro\nconst r = b / 2 / c, q = /[\'"]Serata/.test(s); f("l\'altra", \'l\\\'una\');';
  assert.deepEqual(textsOf(src), [{ line: 1, text: 'della' }, { line: 1, text: 'di …' }, { line: 1, text: 'Giro …%' }, { line: 2, text: 'l\'altra' }, { line: 2, text: 'l\'una' }]);
  assert.equal(new Set(OLD.map(([re]) => re.source)).size, OLD.length);
});
