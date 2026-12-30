// Segue un aggiornamento chiesto da questa pagina: mentre il server si riavvia non risponde nessuno, poi la pagina si ricarica coi file nuovi.
const EVERY = 600, PATIENCE = 90000; // il riavvio dura un paio di secondi; con un ritorno alla versione di prima può volerci di più

/**
 * Da chiamare dopo una POST /api/update accettata. `onStep(passo)`: i passi del contratto, solo quando cambiano.
 * Se va bene ricarica la pagina e non torna; se no → la frase da mostrare.
 */
export async function followUpdate({ onStep = () => {}, fetch = globalThis.fetch.bind(globalThis), reload = () => location.reload(), every = EVERY, patience = PATIENCE } = {}) {
  let step = '', heard = performance.now();
  while (performance.now() - heard < patience) {
    await new Promise((ok) => setTimeout(ok, every));
    let s;
    try { const res = await fetch('/api/update', { cache: 'no-store' }); if (!res.ok) continue; s = await res.json(); } catch { continue; } // si sta riavviando
    heard = performance.now();
    if (s.step !== step) onStep(step = s.step);
    if (step === 'done') { reload(); return new Promise(() => {}); }
    if (step === 'failed') return s.error || 'L\'aggiornamento non è riuscito: resta la versione di prima.';
    if (step === 'idle') return 'L\'aggiornamento si è interrotto: resta la versione di prima.'; // il gioco è stato spento e riacceso
  }
  return 'Il gioco non risponde più. Guarda nel terminale da cui lo hai avviato.';
}
