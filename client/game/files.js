// Un file di testo dal gioco al computer e viceversa. Funziona anche in LAN, dove la pagina non è un contesto sicuro.

export function saveFile(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Fa scegliere un file e ne passa il testo a `onText`. Ritorna false se il browser non apre la finestra: la concede solo a un
 * tasto, a un clic o a un tocco, non al pulsante di un gamepad.
 */
export function openFile(onText, onFail) {
  if (navigator.userActivation && !navigator.userActivation.isActive) return false;
  const el = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  el.addEventListener('change', () => { const f = el.files[0]; if (f) f.text().then(onText, onFail); });
  el.click();
  return true;
}
