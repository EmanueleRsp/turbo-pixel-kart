// Chi ha fatto questo gioco e da che cosa parte. Solo ciò che risulta da LICENSE, README e package.json: nessun nome in più.
const REPO = 'https://github.com/EmanueleRsp/turbo-pixel-kart';

export const LINKS = Object.freeze({ repo: REPO, issues: `${REPO}/issues` });

export const CREDITS = Object.freeze([
  { title: 'Un gioco di', lines: ['Emanuele Respino'] },
  { title: 'Fatto tutto di codice', lines: ['Kart, piste, scritte, musiche ed effetti nascono da codice JavaScript, senza un solo file di grafica o di audio.', 'Nomi, grafica e musiche sono originali.'] },
  { title: 'Con l\'aiuto di', lines: ['Node.js, che lo avvia', 'ws, per giocare in LAN', 'playwright-core, per le prove nel browser'] },
  { title: 'Il fratello', lines: ['Turbo Pets Kart: stesso gioco, ma al volante ci sono i pets di Herdr Pets.'] },
  { title: 'Licenza', lines: ['MIT, © 2026 Emanuele Respino', 'Progetto amatoriale e gratuito.'] },
]);
