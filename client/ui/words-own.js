// Le parole dell'interfaccia che cambiano da un gioco all'altro. Il resto dei testi è comune.

/** Come si chiama chi guida (maschile in tutti e due i giochi), e il plurale. */
export const PILOT = 'Pilota';
export const PILOTS = 'piloti';
/** Di chi sono i disegni, sul titolo; '' se non c'è niente da dire. */
export const CREDIT_LINE = '';
/** Che cosa vende il Garage, detto nel menu principale. */
export const GARAGE_SELLS = 'cappelli, tinte e livree';
/** Che cosa dice il Garage delle schede che dipendono dai piloti. */
export const HINT_OWN = { rarity: 'Aggiunge al pilota una sciarpa o un mantello. Le più alte hanno anche un\'aura.', hat: 'Il cappello che il pilota porta in gara.', eyes: 'La forma degli occhi del pilota.' };
/** Che cosa aggiunge ogni rarità, nell'ordine di RARITIES. */
export const GIVES = ['', 'Sciarpa verde.', 'Mantellina blu.', 'Mantello viola e un\'aura che pulsa.', 'Mantello, aura, scintille e scia d\'oro.'];
/** Ciò che nel Garage cambia solo l'aspetto, detto dal «?». */
export const GARAGE_KINDS = 'Cappelli, tinte, livree e clacson';
