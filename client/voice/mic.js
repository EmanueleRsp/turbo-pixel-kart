// Il microfono: acceso solo quando lo si chiede. Spento vuol dire rilasciato, e il segno del browser si spegne. Contratto: docs/CONTRATTI.md, sezione 30.
const WANT = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false };
const WHY = {
  NotAllowedError: 'Il browser ha bloccato il microfono: consentilo dall\'icona accanto all\'indirizzo.',
  NotFoundError: 'Nessun microfono trovato: collegane uno e riprova.',
  NotReadableError: 'Il microfono è occupato da un altro programma: chiudilo e riprova.',
};

/** `getMedia`: null se il browser non ha microfoni da dare. `secure()`: la pagina è protetta. `lost()`: il microfono è stato staccato. */
export function createMic({ getMedia, secure, say, lost }) {
  let track = null, asked = 0;     // asked: il numero della richiesta in corso, 0 se nessuna: chi arriva con un altro numero è in ritardo
  let turn = 0, device = '';
  const drop = () => { if (!track) return; track.removeEventListener('ended', ended); track.stop(); track = null; };
  function ended() { track = null; say('Il microfono si è scollegato.'); lost(); }

  return {
    get state() { return track ? 'acceso' : asked ? 'chiedo' : 'spento'; },
    get can() { return !secure() ? 'pagina' : getMedia ? 'si' : 'no'; },
    get track() { return track; },
    /** → la traccia; null se il browser ha detto di no, undefined se intanto si è cambiata idea. */
    async open() {
      const mine = asked = ++turn;
      let got = null, error = null;
      try { [got] = (await getMedia(device ? { ...WANT, audio: { ...WANT.audio, deviceId: { ideal: device } } } : WANT)).getAudioTracks(); } catch (e) { error = e; }
      if (asked !== mine) { got?.stop(); return undefined; }
      asked = 0;
      if (!got) { say(WHY[error?.name] ?? 'Il microfono non è disponibile.'); return null; }
      drop();
      track = got;
      track.addEventListener('ended', ended);
      return track;
    },
    close() { asked = 0; drop(); },
    /** Quale microfono, tra quelli di `enumerateDevices`; '' per quello predefinito. Se non c'è più il browser ne prende un altro. */
    set device(id) { device = id; }, get device() { return device; },
  };
}
