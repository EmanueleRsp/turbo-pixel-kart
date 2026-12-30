// Le regole del Grande Giro: che cosa è aperto, che cosa manca, chi ha vinto e che cosa si porta a casa. Funzioni pure sul Giro di un
// account; nessuna tocca il salvataggio. Tutto ciò che si può ricavare si ricava: si salva solo ciò che si è preso.
import { CRYSTALS, CUPS, FINAL_RIVAL, GEMS, GIRO_CLASSES, GIRO_PRIZES, KARTS, LANDS, LETTERS, MODE, RELIC_GRADES, RELIC_PRIZES, TOKENS, TRACKS, rivalName } from '../constants.js';
import { drove } from '../progress/tally.js';
import { EVENTS, eventConfig, eventOf, relicTimes } from './events.js';

const FINAL = `finale:${FINAL_RIVAL}`, REMATCH = `rivincita:${FINAL_RIVAL}`;
const LOSSES_HINT = 3;          // sconfitte di fila sulla stessa prova dopo cui si offre una mano
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const TOKEN_LANDS = LANDS.map((l) => l.id), RIVAL_LANDS = LANDS.map((l) => l.rival);
const COLOURS = { rossa: ['TPK rosso', 'TPK rossi'], verde: ['TPK verde', 'TPK verdi'], blu: ['TPK blu', 'TPK blu'], viola: ['viola', 'viola'] };

// --- lo stato -------------------------------------------------------------------------------------------------------------------

export const newGiro = () => ({
  v: 1, cc: 100, land: LANDS[0].id, at: null, trophies: {}, rivals: {}, relics: {}, tokens: {}, crystals: {}, gems: {}, final: 0,
  losses: {}, hinted: false, seen: [], kept: {},
});

const ID = /^[a-z0-9][\w:.-]{0,59}$/i;
/** Le voci di una tabella con un id possibile, rilette con `read`; quelle che rifiuta (undefined) si perdono da sole. */
const entries = (t, read) => (isObj(t) ? Object.fromEntries(Object.entries(t).filter(([k]) => ID.test(k)).map(([k, v]) => [k, read(v, k)]).filter(([, v]) => v !== undefined)) : {});
// I salvataggi di prima tenevano un'andatura al posto della cilindrata, e in `by` le vittorie di ogni andatura: se ne tiene ciò che serve ancora, il resto si perde.
const OLD_PACES = { tranquilla: 50, normale: 100, svelta: 150, duecento: 200 };
const isCc = (cc) => GIRO_CLASSES.some((c) => c.cc === cc);
/** Il tempo migliore di una reliquia a ogni cilindrata. */
const timed = (relic, cc, ticks) => ({ ...relic, times: { ...relic.times, [cc]: Math.min(ticks, relic.times?.[cc] ?? ticks) } });
/** Chi aveva vinto tutta la storia a Difficile tiene il titolo, chi a 200cc la tinta. */
function oldPrizes(by) {
  const story = EVENTS.filter((e) => ['trofeo', 'rivale', 'finale'].includes(e.kind)).map((e) => e.id);
  const won = (pace, id) => isObj(by[pace]?.[id]) || (id === FINAL && isObj(by[pace]?.[REMATCH]));
  const all = (...paces) => story.every((id) => paces.some((p) => won(p, id)));
  return { ...(all('svelta', 'duecento') && { rivincita: true }), ...(all('duecento') && { tutto: true }) };
}
/**
 * Il Giro da qualunque cosa ci fosse nel salvataggio: scarta ciò che non torna e tiene il resto; non lancia mai. I campi che non conosce restano:
 * li ha scritti una versione più nuova. A limitarne la quantità pensa chi legge il salvataggio (`plain` in client/game/account.js).
 */
export function cleanGiro(v) {
  const g = isObj(v) ? v : {}, base = newGiro(), by = isObj(g.by) ? g.by : {};
  const flags = (t, ids) => Object.fromEntries(ids.filter((id) => isObj(t) && Object.hasOwn(t, id) && t[id] === true).map((id) => [id, true]));
  const tracks = TRACKS.map((t) => t.id), lands = LANDS.map((l) => l.id), relics = isObj(g.relics) ? g.relics : {};
  const relic = (r) => isObj(r) && Number.isInteger(r.grade) && r.grade > 0 && Number.isFinite(r.ticks) && r.ticks > 0;
  const old = Object.values(by).filter(isObj);
  /** Una reliquia coi suoi tempi per cilindrata, quelli già tenuti e quelli del vecchio registro. */
  const kept = (t) => {
    const seen = [...Object.entries(isObj(relics[t].times) ? relics[t].times : {}), ...old.map((w) => w[`reliquia:${t}`]).filter(isObj).map((w) => [w.c, w.t])];
    return seen.filter(([cc, ticks]) => isCc(+cc) && Number.isFinite(ticks) && ticks > 0).reduce((r, [cc, ticks]) => timed(r, +cc, Math.round(ticks)), { grade: relics[t].grade, ticks: Math.round(relics[t].ticks) });
  };
  return {
    ...entries(g, (v, k) => (k in base || ['pace', 'by', 'run', 'runs'].includes(k) ? undefined : v)),
    v: 1, land: lands.includes(g.land) ? g.land : base.land,
    cc: isCc(g.cc) ? g.cc : OLD_PACES[g.final >= 1 && g.run] ?? OLD_PACES[g.pace] ?? base.cc,     // `run`: chi stava giocando una vecchia ripartenza
    at: isObj(g.at) && lands.includes(g.at.land) && [g.at.x, g.at.y, g.at.ang].every(Number.isFinite) ? g.at : null,
    losses: entries(g.losses, (n) => (Number.isInteger(n) && n > 0 ? Math.min(99, n) : undefined)),
    trophies: flags(g.trophies, tracks), rivals: flags(g.rivals, RIVAL_LANDS),
    relics: Object.fromEntries(tracks.filter((t) => Object.hasOwn(relics, t) && relic(relics[t])).map((t) => [t, kept(t)])),
    tokens: flags(g.tokens, tracks), crystals: flags(g.crystals, lands), gems: flags(g.gems, GEMS.map((e) => e.id)),
    final: Number.isInteger(g.final) && g.final > 0 ? Math.min(2, g.final) : 0,   // un finale che qui non esiste ancora: la storia è finita lo stesso
    hinted: g.hinted === true, seen: (Array.isArray(g.seen) ? [...new Set(g.seen.filter((s) => typeof s === 'string' && ID.test(s)))] : []).slice(-60),
    kept: flags({ ...oldPrizes(by), ...g.kept }, GIRO_PRIZES.map((p) => p.id)),
  };
}

// --- ciò che si è preso ----------------------------------------------------------------------------------------------------------

const size = (t) => Object.keys(t).length;
/** Quante reliquie sono almeno di quel grado: 1 zaffiro, 2 oro, 3 platino. Vale anche per chi non ha un Giro (null). */
export const relicsAt = (giro, grade) => TRACKS.filter((t) => giro?.relics?.[t.id]?.grade >= grade).length;
/** Il grado che hanno tutte e dodici, 0 se ne manca qualcuna. */
export const relicsGrade = (giro) => RELIC_GRADES.filter((_, i) => relicsAt(giro, i + 1) === TRACKS.length).length;
/** Ciò che l'Avventura ha dato oltre a gemme e reliquie → ['rivincita', 'tutto']. Vale anche per chi non ha un Giro (null). */
export function honorsOf(giro) {
  if (!giro) return [];
  const all = { ...newGiro(), ...giro };
  return GIRO_PRIZES.map((p) => p.id).filter((id) => all.kept[id] || (id === 'rivincita' ? all.final >= 2 : percent(all) >= 100));
}
/** Le chiavi: i rivali battuti che ne danno una, nell'ordine delle terre. */
export const keysOf = (giro) => RIVAL_LANDS.filter((id) => giro.rivals[id]);
const tracksIn = (land) => CUPS.find((c) => c.id === LANDS.find((l) => l.id === land).cup).tracks;
const trophiesIn = (giro, land) => tracksIn(land).filter((t) => giro.trophies[t]).length;
/** Gettoni di un colore: quelli delle piste, oppure quelli dei cristalli per il viola. */
export const tokensOf = (giro, colour) => (colour === 'viola' ? TOKEN_LANDS.filter((l) => giro.crystals[l]).length : Object.keys(TOKENS).filter((t) => TOKENS[t] === colour && giro.tokens[t]).length);

/** Che cosa si è già preso di una prova: 0 niente, 1 sì; per le reliquie il grado, 1..3. */
export function doneOf(giro, id) {
  const { kind, target } = eventOf(id);
  return ({
    trofeo: () => +!!giro.trophies[target], rivale: () => +!!giro.rivals[target], reliquia: () => Math.min(RELIC_GRADES.length, giro.relics[target]?.grade || 0), gettone: () => +!!giro.tokens[target],
    cristalli: () => +!!giro.crystals[target], gemma: () => +!!giro.gems[target], finale: () => +(giro.final >= 1), rivincita: () => +(giro.final >= 2),
  })[kind]();
}

// --- che cosa è aperto ----------------------------------------------------------------------------------------------------------

const some = (n, one, many) => (n === 1 ? `Manca 1 ${one}` : `Mancano ${n} ${many}`);
/** Si entra in una terra con la chiave del rivale di quella prima → {open, why}. */
export function landOpen(giro, land) {
  const n = LANDS.findIndex((l) => l.id === land), key = n > 0 ? LANDS[n - 1].rival : null;
  return !key || giro.rivals[key] ? { open: true, why: '' } : { open: false, why: `Serve la chiave di ${rivalName(key)}` };
}

/** Che cosa manca per una prova mai presa, o '' se non manca niente. */
function missing(giro, e) {
  const land = e.land && landOpen(giro, e.land);
  if (land && !land.open) return land.why;
  switch (e.kind) {
    case 'trofeo': case 'rivale': { const n = e.need - trophiesIn(giro, e.land); return n > 0 ? some(n, 'trofeo di questo mondo', 'trofei di questo mondo') : ''; }
    case 'gemma': { const n = e.need - tokensOf(giro, e.target), [one, many] = COLOURS[e.target]; return n > 0 ? some(n, `gettone ${one}`, `gettoni ${many}`) : ''; }
    case 'finale': { const n = e.need - keysOf(giro).length; return n > 0 ? some(n, 'chiave', 'chiavi') : ''; }
    case 'rivincita': { const n = e.need - size(giro.relics); return giro.final < 1 ? `Prima batti ${rivalName(e.target)}` : n > 0 ? some(n, 'reliquia', 'reliquie') : ''; }
    default: { const { rival } = LANDS.find((l) => l.id === e.land); return giro.rivals[rival] ? '' : `Prima batti ${rivalName(rival)}`; }
  }
}

/** → {open, why}: `why` è la frase per il portale chiuso. Ciò che si è già preso resta aperto, comunque lo si sia preso. */
export function isOpen(giro, id) {
  const e = eventOf(id);
  if (!e) return { open: false, why: 'Questa prova non esiste' };
  const why = doneOf(giro, id) ? '' : missing(giro, e);
  return { open: !why, why };
}
/** Tutte le prove, ciascuna con {open, why, done}. */
export const statusOf = (giro) => EVENTS.map((e) => ({ ...e, ...isOpen(giro, e.id), done: doneOf(giro, e.id) }));
/** Le prove che si possono correre adesso. */
export const openEvents = (giro) => EVENTS.filter((e) => isOpen(giro, e.id).open).map((e) => e.id);
/** Quelle ancora chiuse, con ciò che manca: [{id, why}]. */
export const closedEvents = (giro) => EVENTS.map((e) => ({ id: e.id, ...isOpen(giro, e.id) })).filter((e) => !e.open).map(({ id, why }) => ({ id, why }));

// --- chi ha vinto ---------------------------------------------------------------------------------------------------------------

/** L'esito è davvero quello di questa prova: stessa pista, stesse regole. In LAN la campagna non si corre. */
function fits(outcome, e) {
  const last = outcome.context?.cup?.last === true, want = eventConfig(e.id, { players: [], race: 3 }), rule = Object.keys(want.rules || {})[0];
  const level = rule === 'duel' ? outcome.rules?.duel?.rival === want.rules.duel.rival && outcome.rules.duel.level === want.rules.duel.level : true;
  return outcome.kind !== 'lan' && outcome.mode === want.mode && (e.kind !== 'gemma' || last) && outcome.trackId === want.trackId && level
    && (rule ? !!outcome.rules?.[rule] : !Object.keys(outcome.rules || {}).length) && (outcome.mode === MODE.CRYSTALS || outcome.laps === want.laps);
}

/**
 * Com'è andata la prova `outcome.context.event` per la riga `idx` → {ok, grade, ticks}. `grade`: 1..3 per le reliquie,
 * 1 per il resto, 0 se non è riuscita. `ticks`: il tempo della reliquia.
 */
export function won(outcome, idx) {
  const no = { ok: false, grade: 0, ticks: null }, e = eventOf(outcome?.context?.event), me = outcome?.rows?.find((r) => r.idx === idx);
  if (!e || !outcome.complete || !me || !drove(me) || !fits(outcome, e)) return no;
  const first = me.rank === 1 && me.finished, yes = (ok) => (ok ? { ok: true, grade: 1, ticks: null } : no);
  switch (e.kind) {
    case 'gettone': return yes(first && me.letters === LETTERS.length);
    case 'cristalli': return yes(me.crystals === CRYSTALS);
    case 'gemma': return yes(me.cup?.place === 1);
    case 'reliquia': {
      const ticks = me.crates?.ticks ?? null, grade = ticks === null ? 0 : (relicTimes(e.target, outcome.cc) || []).filter((t) => ticks <= t).length;
      return { ok: grade > 0, grade, ticks };
    }
    default: return yes(first);
  }
}

/** Una prova è finita solo con la sua ultima gara: nelle coppe di gemme le prime tre non sono né vinte né perse. */
const settled = (outcome, e) => outcome.complete && (e.kind !== 'gemma' || outcome.context.cup?.last === true);

const kartPrize = (kind, id) => KARTS.filter((k) => k.unlock?.kind === kind && k.unlock.id === id).map((k) => ({ kind: 'kart', id: k.id, n: 1, total: 1 }));

/** Ciò che cambia nel Giro prendendo la prova `e`, e i premi da raccontare. */
function take(giro, e, { grade, ticks }) {
  const { target } = e, set = (key, value = true) => ({ [key]: { ...giro[key], [target]: value } });
  switch (e.kind) {
    case 'trofeo': { const c = set('trophies'); return [c, [{ kind: 'trofeo', id: target, n: trophiesIn({ ...giro, ...c }, e.land), total: tracksIn(e.land).length }]]; }
    case 'gettone': { const c = set('tokens'); return [c, [{ kind: 'gettone', id: target, color: TOKENS[target], n: tokensOf({ ...giro, ...c }, TOKENS[target]), total: GEMS.find((g) => g.id === TOKENS[target]).need }]]; }
    case 'cristalli': { const c = set('crystals'); return [c, [{ kind: 'gettone', id: target, color: 'viola', n: tokensOf({ ...giro, ...c }, 'viola'), total: LANDS.length }]]; }
    case 'reliquia': return [set('relics', { grade, ticks }), [{ kind: 'reliquia', id: target, n: grade, total: RELIC_GRADES.length }]];
    case 'rivale': { const c = set('rivals'); return [c, [{ kind: 'chiave', id: target, n: keysOf({ ...giro, ...c }).length, total: LANDS.length }, ...kartPrize('rivale', target)]]; }
    case 'gemma': {
      const c = set('gems'), { prize } = GEMS.find((g) => g.id === target);
      return [c, [{ kind: 'gemma', id: target, n: size(c.gems), total: GEMS.length }, prize.kind === 'kart' ? { kind: 'kart', id: prize.id, n: 1, total: 1 } : { kind: 'articolo', id: `${prize.kind}:${prize.id}`, n: 1, total: 1 }]];
    }
    case 'finale': return [{ final: Math.max(giro.final, 1) }, [{ kind: 'titolo', id: 'campione', n: 1, total: 1 }, ...kartPrize('finale', target)]];
    default: return [{ final: 2 }, [{ kind: 'finale', id: target, n: 1, total: 1 }]];
  }
}

const article = ({ prize }) => ({ kind: 'articolo', id: `${prize.kind}:${prize.id}`, n: 1, total: 1 });
const titled = ({ title }) => ({ kind: 'titolo', id: title.id, n: 1, total: 1 });
/** Il titolo della rivincita e la tinta di chi ha vinto tutto, quando si prendono. */
function honored(before, after) {
  const had = honorsOf(before), fresh = GIRO_PRIZES.filter((p) => honorsOf(after).includes(p.id) && !had.includes(p.id));
  return fresh.map((p) => (p.title ? titled(p) : article(p)));
}
/** Ciò che danno le reliquie quando l'ultima arriva a quel grado: prima tutte le tinte, poi il titolo. Chi salta l'oro prende tutto insieme. */
function polished(before, after) {
  const had = relicsGrade(before), now = relicsGrade(after), fresh = RELIC_PRIZES.filter((p) => p.grade > had && p.grade <= now);
  return [...fresh.map(article), ...fresh.filter((p) => p.title).map(titled)];
}

/**
 * Registra una prova sul Giro di chi ha corso nella riga `idx` → {giro, gained: [Reward], opened: [id]}. Un premio si prende una volta sola; una reliquia si migliora.
 * `opened`: le prove che si sono aperte proprio adesso. Chi aveva questa prova ancora chiusa la riceve lo stesso. Una vittoria vale uguale a ogni cilindrata.
 */
export function applyEvent(giro, outcome, idx) {
  const e = eventOf(outcome?.context?.event), me = outcome?.rows?.find((r) => r.idx === idx), same = { giro, gained: [], opened: [] };
  if (!e || !me || !drove(me) || outcome.kind === 'lan' || !settled(outcome, e)) return same;
  const res = won(outcome, idx), had = doneOf(giro, e.id), { [e.id]: lost = 0, ...rest } = giro.losses;
  // Chi la rifà senza niente di nuovo da prendere gioca per gusto: perdere lì non è essere in difficoltà.
  if (!res.ok) return had ? same : { ...same, giro: { ...giro, losses: { ...rest, [e.id]: Math.min(99, lost + 1) } } };
  const old = giro.relics[e.target], more = e.kind === 'reliquia' ? !old || res.grade > old.grade || (res.grade === old.grade && res.ticks < old.ticks) : res.grade > had;
  const next = { ...giro, ...(more && take(giro, e, res)[0]), losses: rest }, before = new Set(openEvents(giro));
  if (e.kind === 'reliquia') next.relics = { ...next.relics, [e.target]: timed({ ...next.relics[e.target], ...(old?.times && { times: old.times }) }, outcome.cc, res.ticks) };
  const gained = doneOf(next, e.id) > had ? take(giro, e, res)[1] : [];
  return { giro: next, gained: [...gained, ...honored(giro, next), ...polished(giro, next)], opened: openEvents(next).filter((id) => !before.has(id)) };
}

// --- il resto -------------------------------------------------------------------------------------------------------------------

const WON = {
  rivale: ({ giro }, u) => giro?.rivals?.[u.id] === true, finale: ({ giro }) => giro?.final >= 1, gemma: ({ giro }, u) => giro?.gems?.[u.id] === true,
  lan: ({ stats }, u) => stats?.lanRaces >= u.n,
};
/** Kart da vincere che un account ha già vinto: non si salvano, si ricavano da ciò che ha fatto. Un ospite (null) non ne ha. */
export const kartsOf = (account) => (account ? KARTS.filter((k) => k.unlock && WON[k.unlock.kind]?.(account, k.unlock)).map((k) => k.id) : []);

/** Quanto se n'è fatto: 48 traguardi uguali, per difetto. 101 con tutto e dodici reliquie almeno d'oro. */
export function percent(giro) {
  const n = EVENTS.filter((e) => doneOf(giro, e.id)).length;
  return n === EVENTS.length && relicsGrade(giro) >= 2 ? 101 : Math.floor((100 * n) / EVENTS.length);
}

/** Tre sconfitte di fila sulla stessa prova, contando quella appena registrata: resta vero finché non si vince, anche dopo la proposta. */
export const isStuck = (giro, id) => (giro.losses[id] || 0) >= LOSSES_HINT;
/**
 * La cilindrata da proporre dopo tre sconfitte di fila su una prova mai vinta, quella subito sotto, o null. Chi accetta se la sente proporre di nuovo dopo altre tre;
 * chi rifiuta (`refuseCc`) non più.
 */
export function suggestCc(giro, id) {
  const lower = GIRO_CLASSES[GIRO_CLASSES.findIndex((c) => c.cc === giro.cc) - 1];
  return lower && !doneOf(giro, id) && !giro.hinted && isStuck(giro, id) && giro.losses[id] % LOSSES_HINT === 0 ? lower.cc : null;
}
export const refuseCc = (giro) => ({ ...giro, hinted: true });
export const setCc = (giro, cc) => (isCc(cc) ? { ...giro, cc } : giro);
/** Che cosa manca al grado successivo di una reliquia: {grade, ticks} o null col platino. Per la scheda e per i risultati. */
export function nextGrade(giro, trackId, cc) {
  const grade = (giro.relics[trackId]?.grade || 0) + 1;
  return grade > RELIC_GRADES.length ? null : { grade, name: RELIC_GRADES[grade - 1], ticks: relicTimes(trackId, cc)[grade - 1] };
}
