// Piloti di partenza, aspetto del fantasma del maestro e vecchi salvataggi: ciò che del salvataggio è di questo gioco. Lo riesporta own.js.
export const DEFAULT_PICKS = Object.freeze([
  { char: 'gatto', body: 'classico' }, { char: 'rana', body: 'bolla' }, { char: 'robot', body: 'freccia' }, { char: 'volpe', body: 'moto' },
].map(Object.freeze));

/** Qui cappelli e occhi nascono col Garage: nelle scelte di un salvataggio di prima non c'è niente da adottare. → garage. */
export const adoptLooks = (garage) => garage;

/** Come si presenta il fantasma del maestro. */
export const MASTER_LOOK = Object.freeze({ hat: 'tocco', eyes: 'round' });
