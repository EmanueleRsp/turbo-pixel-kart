// Ciò che una terra deve sapere della campagna per mostrarsi: titoli, premi, stato delle prove e delle porte.
// Le regole arrivano da fuori ({ isOpen(giro, id) → {open, why}, keysOf(giro), percent(giro) }): qui si traducono in parole e colori.
import { CUPS, GEMS, KARTS, LANDS, LIVERIES, CHARMS, PARTIES, RIVALS, TOKENS, TRACKS, rivalName, FINAL_NAME, FINAL_RIVAL } from '/shared/constants.js';

const byId = (list, id) => list.find((x) => x.id === id);
export const GEM_COLORS = Object.freeze(Object.fromEntries(GEMS.map((g) => [g.id, g.color])));
export const DOOR_COLORS = Object.freeze({ terracasa: '#8be05a', terraestrema: '#8ad4ff', terramobile: '#5ce0c8' });
const COLOR_NAMES = { rossa: 'rosso', verde: 'verde', blu: 'blu', viola: 'viola' };
/** Come si chiama una terra per chi gioca: «Mondo 1, Valle Verde». */
export const landName = (id) => { const n = LANDS.findIndex((l) => l.id === id); return `Mondo ${n + 1}, ${LANDS[n].name}`; };
const GRADES = ['', 'zaffiro', 'oro', 'platino'];
const count = (o) => Object.values(o || {}).filter(Boolean).length;
/** Dove si sfida un boss. Il nome si prende solo da qui: «Garage» nel gioco è il negozio. */
export const denName = (id) => `${byId(RIVALS, id).den} di ${rivalName(id)}`;
const landOfTrack = (id) => LANDS.find((l) => byId(CUPS, l.cup)?.tracks.includes(id));
const PRIZE_LISTS = { livery: ['la livrea', LIVERIES], charm: ['il portafortuna', CHARMS], party: ["la festa d'arrivo", PARTIES] };

/** Descrizione fissa di una prova: { id, kind, target, land, title, label, short, goal, prize, color }. `short`: una parola, dove le prove stanno in fila. */
export function describe(id) {
  const [kind, target] = id.split(':');
  const track = () => ({ title: byId(TRACKS, target).name, land: landOfTrack(target)?.id });
  switch (kind) {
    case 'trofeo': return { id, kind, target, ...track(), label: 'Trofeo', goal: 'Arriva primo', prize: 'il trofeo della pista', color: '#ffd23e' };
    case 'reliquia': return { id, kind, target, ...track(), label: 'Corsa reliquia', short: 'Reliquia', goal: 'Tre giri contro il tempo: rompi le casse per fermarlo', prize: 'zaffiro, oro o platino', color: '#6ac8ff' };
    case 'gettone': return { id, kind, target, ...track(), label: `Sfida TPK ${TOKENS[target]}`, short: 'TPK', goal: 'Raccogli T, P e K e arriva primo', prize: `un gettone TPK ${COLOR_NAMES[TOKENS[target]]}`, color: GEM_COLORS[TOKENS[target]] };
    case 'rivale': { const r = byId(RIVALS, target); return { id, kind, target, land: r.land, title: denName(target), label: 'Boss', goal: `Batti ${rivalName(target)} in un duello`, prize: `una chiave e il kart ${byId(KARTS, r.body).name}`, color: '#ff7a6a' }; }
    case 'cristalli': return { id, kind, target, land: target, title: 'Grotta dei cristalli', label: 'Sfida cristalli', short: 'Cristalli', goal: 'Raccogli 20 cristalli in tempo', prize: 'un gettone viola', color: GEM_COLORS.viola };
    case 'gemma': { const g = byId(GEMS, target), [what, list] = PRIZE_LISTS[g.prize.kind] ?? ['il kart', KARTS]; return { id, kind, target, land: LANDS[0].id, title: `Coppa ${g.name}`, label: `Coppa ${g.name}`, short: 'Coppa', goal: 'Vinci la coppa: quattro gare di fila', prize: `la gemma e ${what} ${byId(list, g.prize.id)?.name ?? ''}`.trim(), color: g.color }; }
    case 'finale': return { id, kind, target, land: LANDS[0].id, title: denName(target), label: 'Boss finale', goal: `Batti ${FINAL_NAME} in un duello`, prize: `il kart ${byId(KARTS, byId(RIVALS, FINAL_RIVAL).body).name}`, color: '#ff9a4a' };
    default: return { id, kind, target, land: LANDS[0].id, title: denName(target), label: 'Rivincita', goal: `Batti di nuovo ${FINAL_NAME}: stavolta è più forte`, prize: 'la scena finale con tutti i boss', color: '#ff5a7a' };
  }
}
/** Che cosa si è già preso di una prova: 0 niente, altrimenti il grado (1..3 per le reliquie, 1 per tutto il resto). */
export function taken(giro, id) {
  const [kind, t] = id.split(':');
  switch (kind) {
    case 'trofeo': return +!!giro.trophies?.[t];
    case 'reliquia': return Math.min(3, giro.relics?.[t]?.grade || 0);
    case 'gettone': return +!!giro.tokens?.[t];
    case 'rivale': return +!!giro.rivals?.[t];
    case 'cristalli': return +!!giro.crystals?.[t];
    case 'gemma': return +!!giro.gems?.[t];
    case 'finale': return +(giro.final >= 1);
    default: return +(giro.final >= 2);
  }
}

/** Un boss femmina (`she` nella sua riga di RIVALS) si dice al femminile. */
const gendered = (d, text) => (byId(RIVALS, d.target)?.she ? text.replace('Battuto', 'Battuta').replace('battuto', 'battuta').replace('sfidarlo', 'sfidarla') : text);
/** Come si dice di una prova già vinta, dove «Già fatta» non suona: contro un boss e nelle coppe. */
const AGAIN = { rivale: 'Già battuto: puoi sfidarlo ancora', finale: 'Già battuto: puoi sfidarlo ancora', rivincita: 'Già vinta: si può rifare', gemma: 'Già vinta: si può rifare' };

const AFTER = new Set(['reliquia', 'gettone', 'rivincita']);   // si aprono dove si è già vinto: restano da fare, ma non sono un posto nuovo
/** Lo stato di più prove insieme. */
const together = (events) => { const has = (s) => events.some((e) => e.state === s); return has('todo') ? 'todo' : has('left') ? 'part' : has('done') ? 'done' : 'shut'; };

/**
 * Guida di una terra. `giro` è il Giro dell'account (contratto, sezione 22), `rules` le regole della campagna.
 *   event(id) → describe(id) + { open, why, done (grado preso), state, status (la riga da leggere), mark (la parola accanto: preso, battuto, vinta, oro) }
 *   gate(portal) → { events: [event], open, state, won, best }     `won`: qualcosa si è già preso; `best`: quella che si apre se è l'unica possibile, o null se c'è da scegliere
 * `state` è l'unico posto in cui si decide che cosa mostrare: 'todo' nuovo, aperto e mai vinto; 'done' preso tutto ciò che oggi è aperto; 'shut' chiuso. In mezzo,
 * ciò che resta dove si è già vinto: per una prova 'left' (reliquia, lettere, rivincita), per un portale o una porta 'part'. Così il «!» indica dove andare, e non tutto ciò che manca.
 *   door(id) → { id, title, open, why, color, state }     `state`: 'todo' se in quella terra c'è una prova nuova, 'part' se ne restano altre, 'done' se no, 'shut' se non ci si entra
 *   counts(land) → [{ kind, n, of, grade? }]    ciò che si è preso in quella terra; `grade`: il grado a cui arrivano tutte le reliquie prese lì
 */
export function createGuide(giro, rules) {
  const event = (id) => {
    const d = describe(id), { open, why = '' } = rules.isOpen(giro, id), done = taken(giro, id);
    const again = d.kind === 'reliquia' ? `Presa: ${GRADES[done]}` : gendered(d, AGAIN[d.kind] ?? 'Già fatta: si può rifare');
    return { ...d, short: d.short ?? d.label, open, why, done, state: done ? 'done' : !open ? 'shut' : AFTER.has(d.kind) ? 'left' : 'todo', status: !open ? why : done ? again : d.goal,
      mark: !done ? '' : d.kind === 'reliquia' ? GRADES[done] : /battuto|vinta/.exec(AGAIN[d.kind])?.[0] ?? 'preso' };
  };
  const guide = {
    giro, percent: rules.percent(giro), keys: rules.keysOf(giro), cc: giro.cc,
    event,
    gate(portal) {
      const events = portal.events.map(event), open = events.filter((e) => e.open);
      return { events, open: open.length > 0, state: together(events), won: events.some((e) => e.done), best: open.length === 1 ? open[0] : null, why: events[0].why };
    },
    /** La prima terra è sempre aperta, le altre con la chiave della terra prima. */
    door(id) {
      const n = LANDS.findIndex((l) => l.id === id), l = LANDS[n], key = n > 0 ? LANDS[n - 1].rival : null, open = !key || !!giro.rivals?.[key];
      return { id, title: landName(id), open, key: key && rivalName(key), why: open ? '' : `Serve la chiave di ${rivalName(key)}`, color: DOOR_COLORS[id],
        state: !open ? 'shut' : together(Object.values(eventsOf(id)).flat(2).map(event)) };
    },
    counts(land) {
      const l = byId(LANDS, land), tracks = byId(CUPS, l.cup).tracks, n = (o) => tracks.filter((t) => o?.[t]).length;
      return [{ kind: 'trofeo', n: n(giro.trophies), of: tracks.length }, { kind: 'reliquia', n: n(giro.relics), of: tracks.length, grade: Math.min(3, ...tracks.map((t) => giro.relics?.[t]?.grade ?? 3)) }, { kind: 'gettone', n: n(giro.tokens), of: tracks.length }, { kind: 'chiave', n: +!!giro.rivals?.[l.rival], of: 1 }];
    },
    get gems() { return count(giro.gems); },
  };
  return guide;
}
/** Prove di una terra nell'ordine in cui si leggono: per pista, poi rivale e cristalli, poi ciò che sta nella stanza delle gemme. */
export function eventsOf(land) {
  const l = byId(LANDS, land), tracks = byId(CUPS, l.cup).tracks;
  return { tracks: tracks.map((t) => [`trofeo:${t}`, `reliquia:${t}`, `gettone:${t}`]), others: [`rivale:${l.rival}`, `cristalli:${land}`], hall: l === LANDS[0] ? [...GEMS.map((g) => `gemma:${g.id}`), `finale:${FINAL_RIVAL}`, `rivincita:${FINAL_RIVAL}`] : [] };
}
