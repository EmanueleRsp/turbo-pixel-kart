// Il Grande Giro da giocare: dalla terra alla prova, dall'esito al premio, e di nuovo alla terra. Le regole stanno in shared/giro/, i premi li
// scrive rewards.js: qui si decide solo che cosa si lancia e che cosa viene dopo. Contratto: docs/CONTRATTI.md, sezione 28.
import { LANDS, LETTERS, RELIC_GRADES, rivalName, FINAL_NAME } from '/shared/constants.js';
import { EVENTS, eventConfig, eventOf, fieldOf, gemCup, giroClass, relicTimes } from '/shared/giro/events.js';
import { doneOf, isOpen, isStuck, keysOf, landOpen, newGiro, nextGrade, openEvents, percent, refuseCc, setCc, suggestCc, won } from '/shared/giro/rules.js';
import { getTrack } from '/shared/track/index.js';
import { createCup, finishers, racingIds } from './cup.js';
import { createGuide, describe, landName } from './land-guide.js';
import { duelTalk } from './duel.js';
import { fmtTime } from './format.js';
import { slowerText, trackOpened } from '/shared/giro/words.js';

/** Prima dei cristalli il consiglio parla solo di loro, e nomina le casse instabili dove ci sono. */
const CRYSTAL_TIPS = [
  'I cristalli con le ali stanno in aria: segui i puntini dalla rampa e prendili in volo.',
  'Se hai una Cassa TNT in testa, saltella: dopo sei salti si stacca.',
  'I cubi oggetto danno solo peperoncini e bombe. Una bomba fa saltare le casse che hai davanti.',
  'Casse e cristalli sono sempre negli stessi posti: impara il giro.',
];
const SPIKY_TIP = 'Le casse rosse con le punte scoppiano appena le tocchi: passaci in mezzo o falle saltare con una bomba.';
/** Dove un salto non basta: da soli non lo si capirebbe che dopo il bagno. */
const WIDE_TIPS = { darsena: "Sull'acqua più larga serve il turbo: il cubo oggetto col peperoncino è proprio davanti alla rampa." };
function crystalTip(config) {
  if (!config.rules?.crystals) return undefined;
  const wide = WIDE_TIPS[config.trackId], list = [...(wide ? [wide, wide] : []), ...(getTrack(config.trackId).unstable.length ? [SPIKY_TIP, SPIKY_TIP] : []), ...CRYSTAL_TIPS];
  return list[Math.floor(Math.random() * list.length)];
}
const RULES = { isOpen, percent, keysOf: (giro) => keysOf(giro).length };
export const guideOf = (giro) => createGuide(giro, RULES);

const DUELS = ['rivale', 'finale', 'rivincita'];
const EXTRAS = 'prove';           // in giro.seen: la spiegazione delle prove facoltative è già stata letta
/** I premi con una scena; il finale lo racconta il podio, e «Giramondo» sta con gli obiettivi. */
const SCENES = ['trofeo', 'chiave', 'reliquia', 'gettone', 'gemma', 'kart', 'articolo', 'titolo'];

/** I premi da far vedere uno per volta. Ogni altra cosa guadagnata (monete, medaglie, imprese) la dice già la ricevuta. */
export const prizesOf = (rewards) => rewards.flatMap((r) => r.items).filter((i) => SCENES.includes(i.kind) && i.id !== 'campione');

/** Che cosa si è aperto tra due momenti dello stesso Giro, varco per varco: [{kind: 'porta'|'pista'|'rivale'|'gemma'|'finale'|'prove', id, text}]. */
export function openings(before, after) {
  const was = new Set(openEvents(before)), fresh = openEvents(after).filter((id) => !was.has(id)).map(eventOf), out = [];
  const lands = LANDS.filter((l) => !landOpen(before, l.id).open && landOpen(after, l.id).open).map((l) => l.id);
  for (const e of fresh) {
    if (e.kind === 'trofeo' && !lands.includes(e.land)) out.push({ kind: 'pista', id: e.target, text: trackOpened(e.target, eventsIn(e.land).filter((id) => eventOf(id).kind === 'trofeo' && isOpen(after, id).open).length) });
    if (e.kind === 'rivale') out.push({ kind: 'rivale', id: e.target, text: `Hai ${e.need} trofei su ${e.need}: ora puoi sfidare ${rivalName(e.target)}` });
  }
  const more = fresh.find((e) => e.kind === 'reliquia');
  if (more) out.push({ kind: 'prove', id: more.land, text: `Nuove prove nel ${landName(more.land)}` });
  for (const id of lands) out.push({ kind: 'porta', id, text: 'La porta si è aperta' });
  for (const e of fresh) {
    if (e.kind === 'gemma') out.push({ kind: 'gemma', id: e.target, text: `Hai i gettoni che servono: il portale della coppa è nel ${landName(LANDS[0].id)}` });
    if (e.kind === 'finale') out.push({ kind: 'finale', id: e.target, text: `Hai le 3 chiavi: puoi sfidare ${FINAL_NAME} nel ${landName(LANDS[0].id)}` });
    if (e.kind === 'rivincita') out.push({ kind: 'finale', id: e.target, again: true, text: `Hai 12 reliquie: puoi sfidare di nuovo ${FINAL_NAME} nel Mondo 1` });
  }
  return out;
}

/** Le prove che si corrono da una terra, nell'ordine in cui si incontrano: gemme, finale e rivincita stanno nella prima. */
export const eventsIn = (land) => EVENTS.filter((e) => (e.land ?? LANDS[0].id) === land).map((e) => e.id);

const MAIN = [...EVENTS.filter((e) => e.kind === 'trofeo' || e.kind === 'rivale' || e.kind === 'finale'), ...EVENTS.filter((e) => e.kind === 'rivincita')];
/** La prossima cosa da fare, prima lungo la strada che porta al finale; null quando non resta più niente. */
export const goalOf = (giro) => [...MAIN, ...EVENTS].find((e) => !doneOf(giro, e.id) && isOpen(giro, e.id).open)?.id ?? null;

/**
 * Come si dice l'esito di una prova quando la posizione non basta: {text, good} o null. `quip`: accanto resta la targhetta della gara. `row` è la riga di chi gioca nell'esito;
 * `had` ciò che si aveva già: di una reliquia {grade, ticks}, e un tempo peggiore non la toglie; di un trofeo o di un gettone basta che ci sia, e allora non serve
 * più niente: resta il risultato.
 */
export function headline(id, outcome, row, cc, had = null) {
  const e = eventOf(id), res = won(outcome, row.idx), first = outcome.rows.some((r) => r.seat >= 0 && r.rank === 1);
  if (had && !res.ok && ['trofeo', 'gettone'].includes(e.kind)) return null;
  if (e.kind === 'trofeo' && row.rank > 1) return { text: `${row.rank}° posto: serve il primo`, good: false, quip: true };
  if (e.kind === 'gettone') {
    if (res.ok) return { text: 'Lettere e primo posto!', good: true };
    const missing = LETTERS.length - row.letters;
    return first ? { text: `Primo, ma ${missing === 1 ? 'manca una lettera' : `mancano ${missing} lettere`}`, good: false } : missing ? null : { text: 'Lettere prese, ma serve arrivare primi', good: false };
  }
  if (e.kind === 'reliquia') {
    if (had && had.grade > res.grade) return { text: `Ti resta ${['lo zaffiro', "l'oro", 'il platino'][Math.min(had.grade, 3) - 1]}`, good: true };   // senza il tempo: può essere di un'altra cilindrata
    const [need] = relicTimes(e.target, cc);
    return res.ok ? { text: `Reliquia ${res.grade === 2 ? "d'" : 'di '}${RELIC_GRADES[res.grade - 1]}!`, good: true } : { text: `Per lo zaffiro serve ${fmtTime(need)}`, good: false };
  }
  return null;
}
/** I tre gradi della reliquia col tempo da battere, per il cartello d'arrivo: [{name, ticks, on, mine}]. `on`: preso adesso; `mine`: lo si aveva già. */
export const gradesOf = (id, outcome, row, cc, had = null) => relicTimes(eventOf(id).target, cc).map((ticks, i) => ({ name: RELIC_GRADES[i], ticks, on: won(outcome, row.idx).grade > i, mine: (had?.grade || 0) > i }));

/**
 * L'Avventura si gioca da soli, con l'account attivo. `flow` è il percorso dei menu, che presta: people() la persona come pilota, con nome e vestito,
 * about(config, extra), local(config), seed().
 */
export function createCampaign({ app, flow, people, about, local, seed }) {
  const { save, input } = app;
  /** Quanto sono duri gli avversari di questa prova: contano i trofei vinti e le sconfitte di fila; se non c'è niente di nuovo da prendere, solo quelle di oggi. */
  const hardness = (now, id) => ({ trophies: Object.keys(now.trophies).length, losses: Math.max(doneOf(now, id) ? 0 : now.losses[id] || 0, lost[id] || 0) });
  let lost = {};                       // sconfitte di fila da quando si è entrati, anche su prove già vinte: quelle il Giro non le conta
  let roaming = false;                 // pilota e kart si cambiano dalla pausa di una terra: lì si torna
  const code = () => save.active.code;
  const giro = () => save.account(code()).giro ?? newGiro();
  const write = (fn) => save.update(code(), (a) => ({ giro: fn(a.giro ?? newGiro()) }));
  /** Il giro di prova e i menu cambiano chi gioca: ogni gara e ogni terra rimettono le cose a posto. */
  const seat = () => { flow.mode = 'giro'; flow.local = false; input.seated = false; };

  const camp = {
    get giro() { return giro(); }, get code() { return code(); },
    /** Chi sale sul podio. */
    get hero() { return people()[0]; },
    home() { app.go('giro'); },
    /** Chi viene da una partita in compagnia chiude gli altri schermi; i posti presi qui non contano, e tornando in compagnia si ritrovano. Guida uno solo, con qualunque dispositivo. */
    enterHome() { app.screens?.close(); seat(); },
    /** La prima volta, o con `choose`, si scelgono pilota e kart; poi si torna dritti nella terra. */
    begin({ choose = false } = {}) {
      roaming = false; lost = {}; seat();
      if (choose || !giro().seen.includes('intro')) app.go('driver'); else camp.land();
    },
    /** Indietro dalla scelta di pilota e kart: da dove ci si è arrivati. */
    backFromDrivers() { if (roaming) camp.land(); else camp.home(); },
    afterDrivers() { if (giro().seen.includes('intro')) camp.land(); else app.go('giro-intro'); },
    /** Presentazione finita, con la cilindrata scelta. */
    ready(cc) { write((g) => ({ ...setCc(g, cc), seen: [...g.seen, 'intro'] })); camp.land(); },

    /** Chi ha già battuto un boss ma non ha mai visto la spiegazione delle prove facoltative la trova qui, prima della terra. */
    land() {
      const g = giro();
      if (Object.keys(g.rivals).length && !g.seen.includes(EXTRAS) && percent(g) < 100) { seat(); app.go('prize', { prizes: [], opened: [explain({ kind: 'prove', id: g.land })], next: enter }); } else enter();
    },
    setCc: (cc) => write((v) => setCc(v, cc)),

    /** Corre una prova. `again`: si riprova, senza sorvolo né battute. */
    play(id, again = false) {
      seat();
      if (eventOf(id).kind === 'gemma') { startCup(id); return; }
      const before = giro(), { cc } = before, config = eventConfig(id, { cc, players: people(), seed: seed(), ...hardness(before, id) }), { duel } = config.rules || {}, d = describe(id);
      const relic = eventOf(id).kind === 'reliquia', { target } = eventOf(id), goal = relic ? nextGrade(before, target, config.cc) : null;
      app.go('race', {
        config, trackId: config.trackId, mirror: false, skipIntro: again, title: duel ? `${d.label}: ${rivalName(duel.rival)}` : `${d.label}  ${d.goal}`, tip: crystalTip(config), ...(duel && { duel: duelTalk(duel.rival, duel.level), music: eventOf(id).kind === 'rivale' ? 'duello' : 'finalissima' }),
        ...(relic && { goals: relicTimes(target, config.cc).map((ticks, i) => ({ grade: i + 1, ticks })) }),
        make: () => Object.assign(local(config), { goal }), restart: () => camp.play(id, true), quit: camp.land, close: () => about(config, { skill: giroClass(cc).skill, context: { event: id } }),
        actions(out) {
          const row = out.outcome.rows.find((r) => r.seat === 0);
          const had = relic ? before.relics[target] : doneOf(before, id);
          out.headline = headline(id, out.outcome, row, cc, had);
          if (relic) out.grades = gradesOf(id, out.outcome, row, cc, had);
          const { ok } = won(out.outcome, row.idx);
          lost[id] = ok ? 0 : (lost[id] || 0) + 1;
          const actions = after(id, ok, before, out.rewards, () => camp.play(id, true)), note = actions.find((a) => a.note)?.note;
          // La proposta di andare più piano si legge in cima, al posto del posto in classifica.
          if (note) out.headline = { text: note, good: false };
          return actions;
        },
      });
    },
  };

  /** Dentro la terra dove si era. */
  function enter() {
    seat(); roaming = false;
    const g = giro();
    app.go('land', {
      land: g.land, at: g.at?.land === g.land ? g.at : undefined, rider: people()[0], guide: () => guideOf(giro()),
      start: (id) => camp.play(id), remember: (at) => write((v) => ({ ...v, land: at.land, at })), setCc: camp.setCc,
      change: () => { roaming = true; app.go('driver'); }, exit: camp.home,
    });
  }

  /** La pagina delle prove nuove con la spiegazione: una volta sola per account, segnata quando si vede. */
  const explain = (o) => ({ ...o, first: true, shown() { save.update(code(), (a) => (a.giro && !a.giro.seen.includes(EXTRAS) ? { giro: { ...a.giro, seen: [...a.giro.seen, EXTRAS] } } : {})); } });

  /** I pulsanti dell'esito. Con un premio da ritirare si va solo avanti; dopo tre sconfitte si propone di scendere di una cilindrata, e `note` dice che cosa cambia. */
  function after(id, ok, before, rewards, retry) {
    const now = giro(), prizes = prizesOf(rewards), opened = openings(before, now).map((o) => (o.kind === 'prove' && !now.seen.includes(EXTRAS) ? explain(o) : o)), kind = eventOf(id).kind, leave = { id: 'land', label: 'Torna ai portali', go: camp.land };
    const scene = () => app.go('prize', { prizes, opened, next: camp.land, again: kind === 'reliquia' && prizes[0]?.n < RELIC_GRADES.length ? retry : null });
    if (ok && (kind === 'finale' || kind === 'rivincita')) {
      const next = prizes.length || opened.length ? scene : kind === 'rivincita' ? camp.home : camp.land;
      return [{ id: 'next', label: 'Al podio', go: () => app.go('finale', { level: kind === 'rivincita' ? 2 : 1, next }) }];
    }
    if (prizes.length || opened.length) return [{ id: 'next', label: 'Ritira il premio', go: scene }];
    if (ok) return [{ ...leave, label: 'Avanti' }, { id: 'again', label: 'Rigioca', go: retry }];
    // Il punto debole del boss non si svela da solo: dopo tre sconfitte lo legge chi lo chiede, anche rifacendo un boss già battuto.
    const tip = DUELS.includes(kind) && (isStuck(now, id) || isStuck({ losses: lost }, id)) ? [{ id: 'advice', label: 'Vuoi un consiglio?', advice: true }] : [];
    const cc = suggestCc(now, id);
    if (!cc) return [{ id: 'again', label: 'Riprova', go: retry }, leave, ...tip];
    // Chi rifiuta non se lo sente più chiedere.
    const no = (go) => () => { write(refuseCc); go(); };
    return [{ id: 'again', label: 'Riprova', go: no(retry) }, { id: 'slow', label: `Scendi a ${cc}cc`, note: slowerText(cc, id), go: () => { camp.setCc(cc); retry(); } }, { ...leave, go: no(camp.land) }, ...tip];
  }

  // --- le coppe delle gemme: quattro gare di fila con la classifica in mezzo --------------------------------------------------------

  function startCup(id) {
    const before = giro(), { cc } = before, team = people(), cup = createCup({ cup: gemCup(eventOf(id).target), cls: String(cc), drivers: [...fieldOf(id, { cc, players: team, seed: seed(), ...hardness(before, id) }), ...team] });
    let rewards = [], ok = false;
    flow.cup = cup;
    cup.next = race;
    cup.finish = () => after(id, ok, before, rewards, () => camp.play(id, true)).map((a) => ({ ...a, go: () => { flow.cup = null; a.go(); } }));
    function race() {
      seat();
      const n = cup.raceN, config = eventConfig(id, { cc, players: team, seed: seed(), race: n, drivers: cup.grid() });
      app.go('race', {
        config, trackId: config.trackId, mirror: false, points: true, title: `${cup.cup.name}  Gara ${n + 1} di ${cup.cup.tracks.length}`,
        make: () => local(config), quit: () => { flow.cup = null; camp.land(); },
        pending: (out) => cup.undecided(finishers(out), racingIds(out)),
        close(out) {
          const { cup: stage, table } = cup.closing(finishers(out));
          return about(config, { skill: giroClass(cc).skill, context: { event: id, cup: stage }, table });
        },
        // Punti e premi si leggono andando avanti: chi è in pista può ancora arrivare, e all'ultima gara decidere la coppa.
        actions: (out) => [{ id: 'next', label: 'Avanti', go() {
          cup.addResults(finishers(out));
          if (cup.done) { rewards = out.rewards; ok = won(out.outcome, out.outcome.rows.find((r) => r.seat === 0).idx).ok; lost[id] = ok ? 0 : (lost[id] || 0) + 1; }
          app.go('standings');
        } }],
      });
    }
    race();
  }
  return camp;
}

/** Quanti di ogni cosa si sono presi in tutto, per la schermata iniziale: [{kind, n, of}]. */
export function totals(giro) {
  const n = (kind) => EVENTS.filter((e) => e.kind === kind && doneOf(giro, e.id)).length, of = (kind) => EVENTS.filter((e) => e.kind === kind).length;
  const grades = RELIC_GRADES.map((_, i) => EVENTS.filter((e) => e.kind === 'reliquia' && doneOf(giro, e.id) === i + 1).length);
  return ['trofeo', 'reliquia', 'gettone', 'cristalli'].map((kind) => ({ kind, n: n(kind), of: of(kind), ...(kind === 'reliquia' && { grades }) }));
}
/** Quanto si è fatto in ogni terra, da 0 a 1. */
export const landShare = (giro, land) => { const all = EVENTS.filter((e) => e.land === land); return all.filter((e) => doneOf(giro, e.id)).length / all.length; };
