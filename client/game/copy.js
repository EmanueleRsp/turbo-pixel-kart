/** Copia un testo negli appunti anche dove la pagina non è «sicura» (in LAN): serve un gesto vero, dal gamepad può non riuscire. */
export function copyText(text) {
  const box = document.createElement('textarea'), was = document.activeElement;
  box.value = text; box.readOnly = true;
  box.style.cssText = 'position:fixed;left:0;top:0;opacity:0;user-select:text;-webkit-user-select:text';
  document.body.append(box);
  box.select(); box.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* non permesso */ }
  box.remove(); was?.focus?.({ preventScroll: true });
  return ok;
}
