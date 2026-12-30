// Salvataggi: l'unico file che tocca localStorage. Ciò che è del computer (opzioni, tempi, fantasmi) e gli account di chi ci
// gioca. Tollera dati rovinati, spazio esaurito e storage negato. Ogni progresso passa da `update`: se un giorno ci sarà un
// server facoltativo, si aggancia lì. Contratto: docs/CONTRATTI.md, sezione 12.
import { CHARACTERS, KARTS, TRACKS, GAME, MAX_ACCOUNTS, PLAIN_CHAR } from '/shared/constants.js';
import { cleanLook } from '/shared/look.js';
import { cleanName, LIMITS } from '/shared/net/protocol.js';
import { betterTrophy } from '/shared/progress/cups.js';
import { TOUCH_SIZES } from './touch.js';
import { markOf } from './crossing.js';
import { cleanAccount, newAccount, accountFromV1, dressed, payArrears, defaultName, newCode, packAccount, unpackAccount, isObj, pickOf, num, oneOf } from './account.js';

const VERSION = 2;
const BASE = `turbo-${GAME}-kart`;
const KEY = `${BASE}:v2`;
const BROKEN_KEY = `${KEY}:rovinato`;   // un salvataggio illeggibile si mette da parte invece di scriverci sopra
const V1_KEY = `${BASE}:v1`;            // si legge una volta e non si tocca più: resta come riserva
const PLACES = 4;

/**
 * Generazione della guida: cambia quando cambiano velocità, kart o piste, perché i tempi di prima non sono confrontabili.
 * 2: guida più veloce. 3: piste che cambiano e kart pareggiati.
 * Nell'archivio ogni generazione tiene i suoi tempi e i suoi fantasmi, e la bacheca nuova riparte vuota.
 */
export const DRIVING = 3;
/** La prima generazione salvava i fantasmi senza numero. */
const ghostKey = (trackId, cls, gen = DRIVING) => `${BASE}:fantasma:${gen > 1 ? `${gen}:` : ''}${trackId}:${cls}`;

export const DEFAULT_OPTIONS = Object.freeze({
  music: 0.7, sfx: 0.85,
  voice: 0.85,              // volume delle voci nella chat vocale
  duck: true,               // musica ed effetti si abbassano mentre qualcuno parla
  mic: '',                  // quale microfono, '' per quello predefinito
  scale: 'auto',            // 'auto' | 'intera' | 'piena'
  crt: false, calm: false,  // calm: meno scosse e lampi
  ghost: true,
  replay: true,             // moviola a fine gara
  rumble: true,             // vibrazione del controller e del telefono
  touch: Object.freeze({ size: 'medi', lefty: false, tilt: false, shake: false }),   // comandi a tocco: quanto grandi, da che parte, sterzo inclinando e salto scuotendo
  talk: false,              // la pagina si è già riaperta in https per il microfono
  parties: true,            // temi delle feste, secondo la data
  online: true,             // gli altri in rete locale vedono chi gioca qui e possono invitarlo
  screens: false,           // in locale si gioca su tutti gli schermi collegati
  power: true,              // con dieci monete gli oggetti sono potenziati
  keys: [null, null],       // null = tasti predefiniti; altrimenti {azione:[codice,...]}
});

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
}

function defaultStorage() {
  // In finestre private o con i cookie bloccati anche solo leggere localStorage può lanciare.
  try {
    const s = globalThis.localStorage;
    s.setItem(`${BASE}:prova`, '1'); s.removeItem(`${BASE}:prova`);
    return s;
  } catch { return memoryStorage(); }
}

function cleanKeys(k) {
  if (!isObj(k)) return null;
  const out = {};
  for (const [action, codes] of Object.entries(k)) {
    if (Array.isArray(codes)) out[action] = codes.filter((c) => typeof c === 'string').slice(0, 3);
  }
  return Object.keys(out).length ? out : null;
}

const cleanTouch = (t) => ({ size: oneOf(Object.keys(TOUCH_SIZES), t?.size, DEFAULT_OPTIONS.touch.size), lefty: t?.lefty === true, tilt: t?.tilt === true, shake: t?.shake === true });

function cleanOptions(o) {
  const d = DEFAULT_OPTIONS;
  if (!isObj(o)) o = {};
  const keys = Array.isArray(o.keys) ? o.keys : [];
  return {
    music: num(o.music, 0, 1, d.music), sfx: num(o.sfx, 0, 1, d.sfx), voice: num(o.voice, 0, 1, d.voice), duck: o.duck !== false, mic: typeof o.mic === 'string' ? o.mic.slice(0, 200) : '',
    scale: oneOf(['auto', 'intera', 'piena'], o.scale, d.scale),
    crt: o.crt === true, calm: o.calm === true, screens: o.screens === true, ghost: o.ghost !== false, replay: o.replay !== false, rumble: o.rumble !== false, parties: o.parties !== false, online: o.online !== false, power: o.power !== false,
    talk: o.talk === true,
    touch: cleanTouch(o.touch),
    keys: [0, 1].map((i) => cleanKeys(keys[i])),
  };
}

function cleanRecords(r) {
  const out = {};
  if (!isObj(r)) return out;
  const by = (v) => (isObj(v) && typeof v.name === 'string' ? { by: { code: typeof v.code === 'string' ? v.code.slice(0, 16) : '', name: cleanName(v.name) } } : {});
  const entry = (e) => (isObj(e) && Number.isFinite(e.ticks) && e.ticks > 0
    ? { ticks: Math.round(e.ticks), char: pickOf(CHARACTERS, e.char, PLAIN_CHAR), body: pickOf(KARTS, e.body, 'classico'), ...cleanLook(e), ...by(e.by) } : null);
  for (const [k, v] of Object.entries(r)) {
    if (!isObj(v)) continue;
    const total = entry(v.total), lap = entry(v.lap);
    if (total || lap) out[k] = { total, lap };
  }
  return out;
}

/** Tutte le generazioni trovate, anche quelle che questa versione non conosce. */
function cleanBooks(b) {
  const out = {};
  if (isObj(b)) for (const [gen, records] of Object.entries(b)) if (/^[1-9]\d{0,3}$/.test(gen)) out[gen] = cleanRecords(records);
  out[DRIVING] ||= {};
  return out;
}

function cleanMachine(m, accounts) {
  if (!isObj(m)) m = {};
  const known = (code) => (accounts.some((a) => a.code === code) ? code : null), first = accounts[0].code;
  const places = Array.isArray(m.places) ? m.places.slice(0, PLACES).map(known) : [first];
  while (places.length < PLACES) places.push(null);
  return {
    options: cleanOptions(m.options), books: cleanBooks(m.books), last: known(m.last) || first, extra: isObj(m.extra) ? m.extra : {},
    places: places.map((c, i) => (c && places.indexOf(c) === i ? c : null)),
  };
}

const parse = (text) => { try { const v = JSON.parse(text); return isObj(v) ? v : null; } catch { return null; } };

/** Salvataggio della versione di adesso, o null se il testo non lo è. */
function readV2(text) {
  const raw = parse(text);
  if (raw?.v !== VERSION || !Array.isArray(raw.accounts)) return null;
  const accounts = [];
  for (const a of raw.accounts.filter(isObj)) { const c = cleanAccount(a); if (!accounts.some((o) => o.code === c.code)) accounts.push(c); }
  if (!accounts.length) return null;
  return { machine: cleanMachine(raw.machine, accounts), accounts };
}

/** Da quando gli account non c'erano: tutto ciò che c'è diventa del primo, i tempi restano divisi per generazione. */
function readV1(text) {
  const parsed = parse(text), raw = parsed?.v === 1 ? parsed : {};
  const account = accountFromV1(raw), gen = Number.isInteger(raw.driving) && raw.driving > 0 ? raw.driving : 1;
  const books = { [gen]: cleanRecords(raw.records), ...(gen > 1 ? { [gen - 1]: cleanRecords(raw.oldRecords) } : {}) };
  for (const book of Object.values(books)) for (const rec of Object.values(book)) for (const e of [rec.total, rec.lap]) if (e) e.by = { code: account.code, name: account.name };
  return { machine: cleanMachine({ options: raw.options, books, extra: raw.extra }, [account]), accounts: [account] };
}

/** Classe di cilindrata nei salvataggi: '50'..'200' oppure 'specchio' (150 sulle piste ribaltate). */
export const ccKey = (cc, mirror) => (mirror ? 'specchio' : String(cc));

/** `arrived`: ciò che `carry` ha preparato dall'altra parte (crossing.js), o ''. */
export function createSave(storage = defaultStorage(), arrived = '', own = false) {
  const read = (key) => { try { return storage.getItem(key); } catch { return null; } };
  const write = (key, text) => { try { storage.setItem(key, text); return true; } catch { return false; } };

  let written = read(KEY);        // il testo che c'è adesso nel browser, per accorgersi se lo cambia un'altra scheda
  const empty = written === null && read(V1_KEY) === null;
  const guests = arrived ? readV2(arrived) : null, fresh = empty && !guests;
  let state = written === null ? (empty ? guests : null) : readV2(written);
  if (!state) {
    if (written !== null) write(BROKEN_KEY, written);
    state = readV1(read(V1_KEY));
  }
  const { machine, accounts } = state, find = (code) => accounts.find((a) => a.code === code) || null;
  // I primi account si chiamavano «Giocatore 1» su ogni computer: in rete erano tutti uguali.
  for (const a of accounts) if (/^Giocatore \d$/.test(a.name)) for (let n = 0; ; n++) { const name = defaultName(a.code, n); if (!accounts.some((o) => o !== a && o.name === name)) { a.name = name; break; } }
  const met = guests ? meet(state === guests) : { note: '', doubled: [], full: [] };
  /** Premi arretrati pagati aprendo il gioco: {codice: monete}. Il menu li annuncia una volta. */
  const arrears = {};
  for (const a of accounts) { const n = payArrears(a); if (n) arrears[a.code] = n; }
  const guestPick = newAccount().profile.picks[0];

  /** Un'altra scheda aperta può aver scritto nel frattempo: i suoi progressi si riprendono prima di aggiungere i propri. */
  function refresh() {
    const text = read(KEY);
    if (text === null || text === written) return;
    const now = readV2(text);
    if (!now) return;
    written = text;
    for (const a of now.accounts) { const mine = find(a.code); if (mine) Object.assign(mine, a, { profile: mine.profile }); else accounts.push(a); }
    for (const a of [...accounts]) if (a.code !== machine.last && !now.accounts.some((o) => o.code === a.code)) forget(a.code);
    machine.books = now.machine.books;
  }
  function store() {
    const text = JSON.stringify({ v: VERSION, machine, accounts });
    if (!write(KEY, text)) return false;
    written = text;
    return true;
  }
  /**
   * Chi arriva dall'altra parte. Di un account che c'è già si tiene quello andato avanti dall'ultimo passaggio; se lo sono tutti e due restano
   * entrambi, il secondo con un altro nome: scegliere da soli vorrebbe dire perdere qualcosa. `adopted`: qui era tutto vuoto.
   */
  function meet(adopted) {
    const raw = parse(arrived), known = isObj(machine.extra.passaggio) ? machine.extra.passaggio : {}, doubled = [], full = [];
    if (!adopted) for (const a of guests.accounts) {
      const mark = markOf(a), mine = find(a.code);
      let { code } = a;
      if (mine && markOf(mine) === known[code] && mark !== known[code]) Object.assign(mine, a, { name: freeName(a.name, code) });
      else if (!mine || (mark !== known[code] && mark !== markOf(mine))) {
        if (accounts.length >= MAX_ACCOUNTS) { full.push(a.name); continue; }
        if (mine) { code = newCode(); doubled.push(a.name); }
        accounts.push({ ...a, code, name: freeName(a.name, code) });
      }
      known[a.code] = mark;
      if (a.code === guests.machine.last) { machine.last = code; machine.places = machine.places.map((c, i) => (i === 0 ? code : c === code ? null : c)); }
    }
    else for (const a of accounts) known[a.code] = markOf(a);
    for (const [gen, book] of Object.entries(adopted ? {} : guests.machine.books)) for (const [key, rec] of Object.entries(book)) {
      const mine = ((machine.books[gen] ||= {})[key] ||= { total: null, lap: null });
      for (const k of ['total', 'lap']) if (rec[k] && (!mine[k] || (own && rec[k].ticks < mine[k].ticks))) mine[k] = rec[k];
    }
    if (raw.touch) machine.options.touch = cleanTouch(raw.touch);
    if (raw.machine?.options?.talk === true) machine.options.talk = true;
    machine.extra.passaggio = known;
    return { note: typeof raw.note === 'string' ? raw.note : '', doubled, full };
  }
  function forget(code) {
    accounts.splice(accounts.findIndex((a) => a.code === code), 1);
    machine.places = machine.places.map((c) => (c === code ? null : c));
  }
  function freeName(name, code) {
    const taken = (n) => accounts.some((a) => a.code !== code && a.name.toLowerCase() === n.toLowerCase());
    if (!taken(name)) return name;
    for (let i = 2; ; i++) { const n = `${name.slice(0, LIMITS.name - String(i).length - 1).trim()} ${i}`; if (!taken(n)) return n; }
  }

  const save = {
    options: machine.options, extra: machine.extra, arrears,
    /** Com'è andato l'arrivo dall'altra parte: `note` scritta da chi partiva, `doubled` i nomi rimasti in due copie, `full` quelli senza posto. */
    met,
    /** Tutto tranne i fantasmi, da riaprire dall'altra parte. `touch`: le opzioni dei comandi a tocco da usare là. */
    carry({ touch = null, note = '' } = {}) {
      refresh();
      machine.extra.passaggio = Object.fromEntries(accounts.map((a) => [a.code, markOf(a)]));
      store();
      return JSON.stringify({ v: VERSION, machine, accounts, ...(touch && { touch }), ...(note && { note }) });
    },
    /** Qui non c'era nessun salvataggio: è la prima volta che si gioca. */
    fresh,
    get accounts() { return accounts; },
    get active() { return find(machine.last) || accounts[0]; },
    get profile() { return save.active.profile; },
    get trophies() { return save.active.trophies; },
    /** Archivio dei tempi: {generazione: {'pista:classe': {total, lap}}}. */
    get books() { return machine.books; },

    /** Salva le modifiche fatte sul posto a opzioni e profilo. */
    persist() { refresh(); return store(); },
    /** Coppia generica per gli altri moduli: vale per il computer, non per l'account. */
    get(key, def = null) { return Object.hasOwn(save.extra, key) ? save.extra[key] : def; },
    set(key, value) { save.extra[key] = value; save.persist(); },

    // --- account -------------------------------------------------------------------------------------------------
    /** null = un ospite: una copia temporanea coi valori iniziali, che nessuno salva. */
    account(code) { return code === null ? newAccount({ name: 'Ospite' }) : find(code); },
    /**
     * Unica strada per cambiare i progressi. `fn(account)` riceve l'account aggiornato e lo modifica o ne restituisce le parti
     * nuove. Ritorna l'account, o null se qui non c'è.
     */
    update(code, fn) {
      if (code === null) { const guest = save.account(null); return Object.assign(guest, fn(guest) || {}); }
      refresh();
      const a = find(code);
      if (!a) return null;
      Object.assign(a, fn(a) || {});
      store();
      return a;
    },
    /** Chi gioca adesso; è anche il primo posto dello schermo diviso. */
    use(code) {
      if (!find(code)) return false;
      machine.last = code;
      save.setPlace(0, code);
      return true;
    },
    create({ name = '', char = null } = {}) {
      refresh();
      if (accounts.length >= MAX_ACCOUNTS) return null;
      const a = newAccount({ name, char });
      for (let n = 1; !cleanName(name) && accounts.some((o) => o.name === a.name); n++) a.name = defaultName(a.code, n);
      a.name = freeName(a.name, a.code);
      accounts.push(a);
      store();
      return a.code;
    },
    rename(code, name) {
      const clean = cleanName(name);
      return clean ? save.update(code, () => ({ name: freeName(clean, code) })) : find(code);
    },
    /** L'ultimo rimasto non si cancella. */
    remove(code) {
      refresh();
      if (accounts.length < 2 || !find(code)) return false;
      forget(code);
      if (machine.last === code) save.use(accounts[0].code);
      store();
      return true;
    },

    /** Posti dello schermo diviso: il codice di chi ci siede, null = Ospite. */
    placeAt(n) { return machine.places[n] ?? null; },
    setPlace(n, code) {
      machine.places = machine.places.map((c, i) => (i === n ? code : c === code ? null : c));
      save.persist();
    },
    /** Pilota e kart del posto `n`: quelli dell'account che ci siede; un ospite usa la scelta tenuta per quel posto. */
    pickAt(n) {
      const a = find(save.placeAt(n));
      return a ? a.profile.picks[0] : n > 0 ? save.profile.picks[n] : guestPick;
    },

    /** L'account che siede al posto `n`; null: un ospite. */
    accountAt(n) { return find(save.placeAt(n)); },
    /** Chi siede al posto `n`, pronto a correre: pilota, kart e vestito. */
    riderAt(n) { return dressed(find(save.placeAt(n)), save.pickAt(n)); },

    exportAccount(code) { refresh(); return packAccount(find(code)); },
    /** → {account, clash: quello già qui con lo stesso codice, o null} oppure {error}. Non scrive nulla. */
    readAccount(text) {
      const got = unpackAccount(text);
      if (got.error) return got;
      refresh();
      return { ...got, clash: find(got.account.code) };
    },
    /** Mette l'account letto da un file: al posto di quello con lo stesso codice, o in più. null se non c'è posto. */
    putAccount(account) {
      refresh();
      const mine = find(account.code), next = { ...cleanAccount(account), name: freeName(account.name, account.code) };
      payArrears(next);
      if (!mine && accounts.length >= MAX_ACCOUNTS) return null;
      if (mine) Object.assign(mine, next); else accounts.push(next);
      store();
      return next.code;
    },

    // --- tempi, trofei, fantasmi ---------------------------------------------------------------------------------
    record(trackId, cls) { return machine.books[DRIVING][`${trackId}:${cls}`] || { total: null, lap: null }; },
    /** Registra una prova a tempo a nome di chi gioca; ritorna quali primati sono caduti. */
    addTime(trackId, cls, { total, lap, char, body, ...look }) {
      refresh();
      const cur = save.record(trackId, cls), out = { total: false, lap: false }, { code, name } = save.active;
      const next = { total: cur.total, lap: cur.lap }, who = { char, body, ...cleanLook(look), by: { code, name } };
      if (total > 0 && (!cur.total || total < cur.total.ticks)) { next.total = { ticks: total, ...who }; out.total = true; }
      if (lap > 0 && (!cur.lap || lap < cur.lap.ticks)) { next.lap = { ticks: lap, ...who }; out.lap = true; }
      if (out.total || out.lap) { machine.books[DRIVING][`${trackId}:${cls}`] = next; store(); }
      return out;
    },
    /** Nome di chi ha fatto un tempo: quello di adesso se l'account è ancora qui, altrimenti quello di allora. */
    timeBy(entry) { return entry?.by ? find(entry.by.code)?.name ?? entry.by.name : ''; },

    trophy(cupId, cls) { return save.trophies[`${cupId}:${cls}`] || null; },
    addTrophy(cupId, cls, t) {
      const better = betterTrophy(t, save.trophy(cupId, cls));
      if (better) save.update(save.active.code, (a) => ({ trophies: { ...a.trophies, [`${cupId}:${cls}`]: { rank: t.rank, stars: t.stars, points: t.points } } }));
      return better;
    },

    ghost(trackId, cls) { return parse(read(ghostKey(trackId, cls))); },
    /** false se lo spazio è esaurito: il tempo resta comunque nei record. */
    setGhost(trackId, cls, data) { return write(ghostKey(trackId, cls), JSON.stringify(data)); },

    /** Cancella i tempi del computer, di ogni generazione, e i trofei di chi gioca. */
    clearProgress() {
      refresh();
      for (const t of TRACKS) for (const c of ['50', '100', '150', '200', 'specchio']) for (let gen = 1; gen <= DRIVING; gen++) {
        try { storage.removeItem(ghostKey(t.id, c, gen)); } catch { /* storage negato */ }
      }
      machine.books = cleanBooks({});
      save.active.trophies = {};
      store();
    },
  };
  store();   // il primo avvio dopo l'aggiornamento crea subito gli account: da qui in poi il vecchio salvataggio non serve più
  return save;
}
