// Salvataggi in localStorage: versionati, tolleranti a dati rovinati, a spazio esaurito e a storage negato.
import { CHARACTERS, KARTS, TRACKS, CUPS } from '/shared/constants.js';

const VERSION = 1;
const MAIN_KEY = 'turbo-pixel-kart:v1';
// Versione della guida: quando cambia la velocità dei kart i tempi di prima non sono confrontabili. Restano da parte in
// `oldRecords` (e i fantasmi sotto il prefisso di allora), e la bacheca riparte vuota.
const DRIVING = 2;
const OLD_GHOSTS = 'turbo-pixel-kart:fantasma:';
const GHOST_PREFIX = `${OLD_GHOSTS}${DRIVING}:`;

export const DEFAULT_OPTIONS = Object.freeze({
  music: 0.7, sfx: 0.85,
  scale: 'auto',            // 'auto' | 'intera' | 'piena'
  crt: false, calm: false,  // calm: meno scosse e lampi
  ghost: true,
  keys: [null, null],       // null = tasti predefiniti; altrimenti {azione:[codice,...]}
});

const DEFAULT_PROFILE = Object.freeze({
  picks: [{ char: 'gatto', body: 'classico' }, { char: 'rana', body: 'bolla' }, { char: 'robot', body: 'freccia' }, { char: 'volpe', body: 'moto' }],
  cc: '100', cup: 'peperoncino', trackId: 'prato', arenaId: 'cortile',
  bots: 11, skill: 'normale', items: true, laps: 3, battleBots: 5,
});

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
}

function defaultStorage() {
  // In finestre private o con i cookie bloccati anche solo leggere localStorage può lanciare.
  try {
    const s = globalThis.localStorage;
    s.setItem('turbo-pixel-kart:prova', '1'); s.removeItem('turbo-pixel-kart:prova');
    return s;
  } catch { return memoryStorage(); }
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const pickOf = (list, v, def) => (list.some((e) => e.id === v) ? v : def);
const num = (v, a, b, def) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def);
const oneOf = (list, v, def) => (list.includes(v) ? v : def);

function cleanKeys(k) {
  if (!isObj(k)) return null;
  const out = {};
  for (const [action, codes] of Object.entries(k)) {
    if (Array.isArray(codes)) out[action] = codes.filter((c) => typeof c === 'string').slice(0, 3);
  }
  return Object.keys(out).length ? out : null;
}

function cleanOptions(o) {
  const d = DEFAULT_OPTIONS;
  if (!isObj(o)) o = {};
  const keys = Array.isArray(o.keys) ? o.keys : [];
  return {
    music: num(o.music, 0, 1, d.music), sfx: num(o.sfx, 0, 1, d.sfx),
    scale: oneOf(['auto', 'intera', 'piena'], o.scale, d.scale),
    crt: o.crt === true, calm: o.calm === true, ghost: o.ghost !== false,
    keys: [0, 1].map((i) => cleanKeys(keys[i])),
  };
}

function cleanProfile(p) {
  const d = DEFAULT_PROFILE;
  if (!isObj(p)) p = {};
  const picks = Array.isArray(p.picks) ? p.picks : [];
  return {
    // I salvataggi di prima hanno due soli piloti: gli altri partono dai predefiniti.
    picks: d.picks.map((_, i) => ({
      char: pickOf(CHARACTERS, picks[i]?.char, d.picks[i].char),
      body: pickOf(KARTS, picks[i]?.body, d.picks[i].body),
    })),
    cc: oneOf(['50', '100', '150', '200', 'specchio'], p.cc, d.cc),
    cup: pickOf(CUPS, p.cup, d.cup), trackId: pickOf(TRACKS, p.trackId, d.trackId),
    arenaId: oneOf(['cortile', 'cratere'], p.arenaId, d.arenaId),
    bots: Math.round(num(p.bots, 0, 11, d.bots)), skill: oneOf(['facile', 'normale', 'difficile'], p.skill, d.skill),
    items: p.items !== false, laps: Math.round(num(p.laps, 1, 7, d.laps)), battleBots: Math.round(num(p.battleBots, 0, 11, d.battleBots)),
  };
}

function cleanRecords(r) {
  const out = {};
  if (!isObj(r)) return out;
  const entry = (e) => (isObj(e) && Number.isFinite(e.ticks) && e.ticks > 0
    ? { ticks: Math.round(e.ticks), char: pickOf(CHARACTERS, e.char, 'gatto'), body: pickOf(KARTS, e.body, 'classico') } : null);
  for (const [k, v] of Object.entries(r)) {
    if (!isObj(v)) continue;
    const total = entry(v.total), lap = entry(v.lap);
    if (total || lap) out[k] = { total, lap };
  }
  return out;
}

function cleanTrophies(t) {
  const out = {};
  if (!isObj(t)) return out;
  for (const [k, v] of Object.entries(t)) {
    if (isObj(v) && [1, 2, 3].includes(v.rank)) out[k] = { rank: v.rank, stars: Math.round(num(v.stars, 0, 3, 0)), points: num(v.points, 0, 999, 0) };
  }
  return out;
}

/** Classe di cilindrata nei salvataggi: '50'..'200' oppure 'specchio' (150 sulle piste ribaltate). */
export const ccKey = (cc, mirror) => (mirror ? 'specchio' : String(cc));

export function createSave(storage = defaultStorage()) {
  let raw = null;
  try { raw = JSON.parse(storage.getItem(MAIN_KEY)); } catch { /* salvataggio illeggibile: si riparte dai valori predefiniti */ }
  if (!isObj(raw) || raw.v !== VERSION) raw = {};

  const sameDriving = raw.driving === DRIVING;
  const save = {
    options: cleanOptions(raw.options),
    profile: cleanProfile(raw.profile),
    records: sameDriving ? cleanRecords(raw.records) : {},
    oldRecords: cleanRecords(sameDriving ? raw.oldRecords : raw.records),
    trophies: cleanTrophies(raw.trophies),
    extra: isObj(raw.extra) ? raw.extra : {},

    persist() {
      const { options, profile, records, oldRecords, trophies, extra } = save;
      try { storage.setItem(MAIN_KEY, JSON.stringify({ v: VERSION, driving: DRIVING, options, profile, records, oldRecords, trophies, extra })); return true; }
      catch { return false; }
    },
    /** Coppia generica per gli altri moduli (la lobby ci tiene nome e gettone). */
    get(key, def = null) { return Object.hasOwn(save.extra, key) ? save.extra[key] : def; },
    set(key, value) { save.extra[key] = value; save.persist(); },

    record(trackId, cls) { return save.records[`${trackId}:${cls}`] || { total: null, lap: null }; },
    /** Registra una prova a tempo; ritorna quali primati sono caduti. */
    addTime(trackId, cls, { total, lap, char, body }) {
      const cur = save.record(trackId, cls), out = { total: false, lap: false };
      const next = { total: cur.total, lap: cur.lap };
      if (total > 0 && (!cur.total || total < cur.total.ticks)) { next.total = { ticks: total, char, body }; out.total = true; }
      if (lap > 0 && (!cur.lap || lap < cur.lap.ticks)) { next.lap = { ticks: lap, char, body }; out.lap = true; }
      if (out.total || out.lap) { save.records[`${trackId}:${cls}`] = next; save.persist(); }
      return out;
    },

    trophy(cupId, cls) { return save.trophies[`${cupId}:${cls}`] || null; },
    addTrophy(cupId, cls, t) {
      const cur = save.trophy(cupId, cls);
      const better = !cur || t.rank < cur.rank || (t.rank === cur.rank && (t.stars > cur.stars || (t.stars === cur.stars && t.points > cur.points)));
      if (better) { save.trophies[`${cupId}:${cls}`] = { rank: t.rank, stars: t.stars, points: t.points }; save.persist(); }
      return better;
    },

    ghost(trackId, cls) {
      try { return JSON.parse(storage.getItem(`${GHOST_PREFIX}${trackId}:${cls}`)); } catch { return null; }
    },
    setGhost(trackId, cls, data) {
      try { storage.setItem(`${GHOST_PREFIX}${trackId}:${cls}`, JSON.stringify(data)); return true; }
      catch { return false; } // spazio esaurito: il tempo resta comunque nei record
    },

    clearProgress() {
      for (const t of TRACKS) for (const c of ['50', '100', '150', '200', 'specchio']) {
        for (const prefix of [GHOST_PREFIX, OLD_GHOSTS]) try { storage.removeItem(`${prefix}${t.id}:${c}`); } catch { /* storage negato */ }
      }
      save.records = {}; save.oldRecords = {}; save.trophies = {}; save.persist();
    },
  };
  return save;
}
