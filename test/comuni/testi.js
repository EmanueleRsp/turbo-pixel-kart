// Ciò che legge chi gioca, tirato fuori dal codice: tutte le stringhe, commenti esclusi, e i nomi di prima che non ci devono più essere.
// Contratto: docs/CONTRATTI.md, sezione «Nomi per chi gioca».

/** Le stringhe di un file JavaScript → [{line, text}]. Un modello esce intero, con «…» al posto di ciò che cambia: `Giro ${n}%` → «Giro …%». */
export function textsOf(src) {
  const out = [], lineAt = (i) => { let n = 1; for (let k = src.indexOf('\n'); k >= 0 && k < i; k = src.indexOf('\n', k + 1)) n++; return n; };
  let i = 0;
  const quoted = (q) => {
    const from = i++; let text = '';
    while (i < src.length && src[i] !== q) {
      if (src[i] === '\\') { text += src[i + 1] === 'n' ? ' ' : src[i + 1]; i += 2; } else if (q === '`' && src.startsWith('${', i)) { i += 2; text += '…'; code('}'); } else text += src[i++];
    }
    i++; out.push({ line: lineAt(from), text });
  };
  const regex = () => { for (let set = false; ++i < src.length && (set || src[i] !== '/');) { if (src[i] === '\\') i++; else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; } i++; };
  function code(end) {
    let last = '(', word = '';     // una barra dopo un valore è una divisione, altrimenti apre un'espressione regolare
    while (i < src.length) {
      const c = src[i];
      if (c === end) { i++; return; }
      if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (src.startsWith('/*', i)) { const to = src.indexOf('*/', i + 2); i = to < 0 ? src.length : to + 2; continue; }
      if (c === '\'' || c === '"' || c === '`') { quoted(c); last = 'x'; word = ''; continue; }
      if (c === '/' && (/[(,=:[!&|?{};+\-*%<>~^]/.test(last) || /^(return|typeof|case|in|of)$/.test(word))) { regex(); last = 'x'; word = ''; continue; }
      if (c === '{') { i++; code('}'); last = '}'; word = ''; continue; }
      if (/\s/.test(c)) { i++; continue; }
      word = /[\w$]/.test(c) ? (/[\w$]/.test(src[i - 1] ?? '') ? word : '') + c : '';
      last = c; i++;
    }
  }
  code('');
  return out.sort((a, b) => a.line - b.line);
}

/** [com'era, come si dice adesso]. Le parole comuni che hanno anche un altro senso si riconoscono da ciò che hanno intorno. */
export const OLD = [
  [/[Gg]rande [Gg]iro|\b([Ii]l|[Dd]el|[Aa]l|[Nn]el|[Dd]al|[Ss]ul)\s+Giro\b|\bGiro\s+…?\d*%/, 'Avventura'],
  [/andatur/i, 'Cilindrata'], [/\btranquilla\b/i, '50cc'], [/\bsvelta\b/i, '150cc'],
  [/terre di casa/i, 'Valle Verde'], [/terre estreme/i, 'Isole Estreme'], [/terre che cambiano/i, 'Terre Mutanti'],
  [/\bterre?\b(?!\s+mutanti)|\bterra\b/i, 'mondo'], [/\brival[ei]\b/i, 'boss, o avversari'],
  [/prov[ae] (della )?reliquia/i, 'Corsa reliquia'], [/^\s*getton[ei]\b(?!\s+(TPK|viola|…))/i, 'gettone TPK'], [/copp[ae] dell[ae] gemm/i, 'Coppa Gemma'],
  [/\bserat[ae]\b/i, 'Torneo a sorpresa'], [/passaport/i, 'Profilo'], [/\bimpres[ae]\b/i, 'Obiettivi'],
  [/\bbucc(ia|e)\b/i, 'Banana'], [/dischett/i, 'Disco'], [/cercator/i, 'Disco a ricerca'], [/calamai/i, 'Inchiostro'], [/razzo pilota/i, 'Super razzo'],
  [/acchiappamosche/i, 'Pianta carnivora'], [/cassa a tempo|\bcassa\b(?!\s+(TNT|instabile))/i, 'Cassa TNT'], [/[Bb]olla scudo|\bbolla\b/, 'Scudo'], [/ampoll/i, 'Pozione'], [/\bjolly\b/i, 'Otto in uno'],
  [/\bbots?\b/i, 'avversari, o computer'], [/(prim|second|terz)a scintilla/i, 'scintille azzurre, arancio, viola'],
];
/** I nomi di prima rimasti in un testo → [«parola: adesso si dice …»]. «Bolla» maiuscola è il kart. */
export const oldNames = (text) => OLD.flatMap(([re, now]) => { const m = re.exec(text); return m ? [`«${m[0].trim()}»: adesso si dice ${now}`] : []; });
