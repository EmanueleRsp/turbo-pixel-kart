// Valori generici etichettati e dizionari a differenze: portano anche i campi che la tabella compatta del codec
// non conosce, così un campo nuovo della simulazione arriva ai client senza toccare la rete.
export const TAG = Object.freeze({ NULL: 0, FALSE: 1, TRUE: 2, INT: 3, F32: 4, STR: 5, JSON: 6, GONE: 7 });

/** Tabella di stringhe condivisa: ognuna viaggia per esteso una volta, poi vale un indice. */
export class StringTable {
  constructor() { this.list = []; this.map = new Map(); }
  id(s) {
    let i = this.map.get(s);
    if (i === undefined) { i = this.list.length; this.list.push(s); this.map.set(s, i); }
    return i;
  }
  get(i) {
    if (i >= this.list.length) throw new RangeError('stringa sconosciuta');
    return this.list[i];
  }
  /** Scrive le stringhe da `from` in poi. */
  write(w, from) { w.varu(this.list.length - from); for (let i = from; i < this.list.length; i++) w.str(this.list[i]); }
  read(r) { const n = r.varu(); for (let i = 0; i < n; i++) this.id(r.str()); }
}

export function writeValue(w, st, v) {
  if (v === undefined) w.u8(TAG.GONE);
  else if (v === null) w.u8(TAG.NULL);
  else if (v === false) w.u8(TAG.FALSE);
  else if (v === true) w.u8(TAG.TRUE);
  else if (typeof v === 'number') {
    if (Number.isInteger(v) && Math.abs(v) < 2 ** 40) { w.u8(TAG.INT); w.vari(v); } else { w.u8(TAG.F32); w.f32(v); }
  } else if (typeof v === 'string') { w.u8(TAG.STR); w.varu(st.id(v)); } else { w.u8(TAG.JSON); w.str(JSON.stringify(v)); }
}
export function readValue(r, st) {
  switch (r.u8()) {
    case TAG.NULL: return null;
    case TAG.FALSE: return false;
    case TAG.TRUE: return true;
    case TAG.INT: return r.vari();
    case TAG.F32: return r.f32();
    case TAG.STR: return st.get(r.varu());
    case TAG.JSON: return JSON.parse(r.str());
    case TAG.GONE: return undefined;
    default: throw new RangeError('etichetta sconosciuta');
  }
}

// Per confrontare con l'ultimo invio basta il valore per gli scalari e il testo JSON per oggetti e liste.
const imageOf = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v);

/** Scrive solo le chiavi di `obj` diverse da `base` (Map chiave → immagine), che viene aggiornata. `skip`: Set di chiavi escluse. */
export function writeDictDelta(w, st, base, obj, skip) {
  let n = 0;
  const changed = [];
  for (const key in obj) {
    if (skip.has(key)) continue;
    const v = obj[key];
    if (v === undefined) continue;
    const img = imageOf(v);
    if (base.has(key) && Object.is(base.get(key), img)) continue;
    base.set(key, img);
    changed.push(key, v);
    n++;
  }
  for (const key of base.keys()) {
    if (obj[key] === undefined) { base.delete(key); changed.push(key, undefined); n++; }
  }
  w.varu(n);
  for (let i = 0; i < changed.length; i += 2) { w.varu(st.id(changed[i])); writeValue(w, st, changed[i + 1]); }
  return n;
}
/** Applica un delta a `target` (oggetto semplice). */
export function readDictDelta(r, st, target) {
  const n = r.varu();
  for (let i = 0; i < n; i++) {
    const key = st.get(r.varu()), v = readValue(r, st);
    if (v === undefined) delete target[key]; else target[key] = v;
  }
  return target;
}
