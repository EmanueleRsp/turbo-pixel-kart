// Il pulsante di un gamepad può non bastare al browser per concedere l'audio: se resta muto, lo si dice.
const WAIT_MS = 1500, AGAIN_MS = 45000;

/** `audio.ready` dice se il suono è davvero partito. Ritorna {pad(now), update(now)}. */
export function createAudioHint({ audio, show, wanted = () => true, device = () => 'keyboard' }) {
  let since = null, last = -Infinity;
  return {
    /** Un gamepad è stato usato: si prova a sbloccare l'audio con quello. */
    pad(now) { if (audio.ready) return; audio.unlock(); since ??= now; },
    update(now) {
      if (since === null) return;
      if (audio.ready || !wanted()) { since = null; return; }
      if (now - since < WAIT_MS) return;
      since = null;
      if (now - last < AGAIN_MS) return;
      last = now;
      show(device() === 'touch' ? 'Tocca lo schermo per l\'audio' : 'Premi un tasto o clicca per l\'audio');
    },
  };
}
