// Versione e aggiornamenti visti dalla pagina: chiede al server e tiene l'ultima risposta. Non decide nulla: se e perché si può
// aggiornare lo dice lui. Contratto: docs/CONTRATTI.md, «Aggiornamenti» ed «Extra».
import { cleanNews, compareVersions, isVersion } from '/shared/version.js';

const AGAIN = 1200, TRIES = 25;   // finché il server sta controllando si richiede, per mezzo minuto
const text = (s, max) => (typeof s === 'string' ? s.slice(0, max) : '');

/** Risposta di GET /api/version ripulita: la pagina si fida della forma, non del contenuto. null se non è la nostra. */
export function readVersion(raw) {
  if (!isVersion(raw?.version)) return null;
  return {
    version: raw.version, host: raw.host === true, latest: isVersion(raw.latest) ? raw.latest : null, news: cleanNews(raw.news),
    canUpdate: raw.host === true && raw.canUpdate === true, reason: text(raw.reason, 240), code: text(raw.code, 20),
    commands: (Array.isArray(raw.commands) ? raw.commands : []).filter((c) => typeof c === 'string').slice(0, 6).map((c) => c.slice(0, 80)),
    checkedAt: Number.isFinite(raw.checkedAt) ? raw.checkedAt : null, checking: raw.checking === true, failed: raw.failed === true, auto: raw.auto !== false,
    token: text(raw.token, 200),
  };
}

/** `follow({onStep}) → frase dell'errore`: segue un aggiornamento fino alla ricarica della pagina. */
export function createUpdates({ fetch = globalThis.fetch?.bind(globalThis), follow, later = setTimeout } = {}) {
  let tries = 0, waiting = false;
  const ask = (path, body) => fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });

  const updates = {
    /** Ultima risposta, o null. */
    info: null,
    /** 'fermo' | 'chiedo' | 'muto' (qui non risponde nessuno). */
    status: 'fermo',
    /** Passo dell'aggiornamento in corso, '' se non ce n'è. */
    step: '',
    /** Perché l'ultima richiesta non è andata. */
    error: '',
    /** Numero della versione nuova, o ''. */
    get newer() { const i = updates.info; return i?.latest && compareVersions(i.latest, i.version) > 0 ? i.latest : ''; },

    /** Rilegge lo stato. Un guasto non disturba chi gioca: resta 'muto'. */
    async load() {
      if (updates.status === 'chiedo') return updates.info;
      updates.status = 'chiedo';
      try {
        const res = await ask('/api/version'), info = res.ok ? readVersion(await res.json()) : null;
        if (info) updates.info = info;
        updates.status = info ? 'fermo' : 'muto';
      } catch { updates.status = 'muto'; }
      if (!updates.info?.checking || updates.status === 'muto') tries = 0;
      else if (!waiting && tries < TRIES) { tries++; waiting = true; later(() => { waiting = false; updates.load(); }, AGAIN); }
      return updates.info;
    },
    /** Controlla adesso. `auto`: accende o spegne il controllo da solo. */
    async check(auto) {
      updates.error = '';
      // Il gettone vale una volta sola: se ne prende uno fresco.
      const info = await updates.load();
      if (!info?.host || updates.status === 'muto') { updates.error = 'Il gioco non risponde: riprova tra poco.'; return false; }
      try {
        const res = await ask('/api/check', { token: info.token, ...(auto === undefined ? {} : { auto }) });
        if (!res.ok) throw new Error(String(res.status));
      } catch { updates.error = 'Richiesta non riuscita: riprova tra poco.'; return false; }
      tries = 0;
      await updates.load();
      return true;
    },
    /** Parte l'aggiornamento e lo segue. Se va bene la pagina si ricarica; altrimenti `error` dice perché. */
    async update() {
      if (updates.step) return;
      updates.error = ''; updates.step = 'check';
      try {
        const info = await updates.load(), res = await ask('/api/update', { token: info?.token || '' });
        if (!res.ok) updates.error = text((await res.json().catch(() => null))?.error, 240) || 'Adesso non si può aggiornare: riprova tra poco.';
        else updates.error = (await follow({ onStep: (s) => { updates.step = (typeof s === 'string' ? s : s?.step) || updates.step; } })) || '';
      } catch { updates.error = 'Il gioco ha smesso di rispondere. Guarda nel terminale da cui lo hai avviato.'; }
      updates.step = '';
      updates.load();
    },
  };
  return updates;
}
