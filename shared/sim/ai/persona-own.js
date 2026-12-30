// Il carattere con cui guida ciascun pilota di questo gioco. Lo legge persona.js.

// aggr: cerca il contatto e spara presto · drift: ama derapare · greed: devia per monete e scatole ·
// cuts: tenta le scorciatoie · calm: conserva gli oggetti come scudo · lane: corsia preferita (−1 sinistra, 1 destra)
export const PILOTS = {
  gatto:    { aggr: 0.5,  drift: 0.6, greed: 0.6, cuts: 0.6, calm: 0.5, lane: 0 },
  rana:     { aggr: 0.3,  drift: 0.5, greed: 0.9, cuts: 0.7, calm: 0.6, lane: -0.5 },
  robot:    { aggr: 0.6,  drift: 0.4, greed: 0.4, cuts: 0.4, calm: 0.8, lane: 0.2 },
  volpe:    { aggr: 0.5,  drift: 1,   greed: 0.5, cuts: 0.9, calm: 0.3, lane: 0.5 },
  polpo:    { aggr: 0.6,  drift: 0.6, greed: 0.8, cuts: 0.8, calm: 0.4, lane: -0.3 },
  orso:     { aggr: 1,    drift: 0.3, greed: 0.4, cuts: 0.4, calm: 0.3, lane: 0.3 },
  drago:    { aggr: 0.8,  drift: 0.8, greed: 0.3, cuts: 0.7, calm: 0.2, lane: 0 },
  pinguino: { aggr: 0.25, drift: 0.7, greed: 0.7, cuts: 0.5, calm: 0.9, lane: -0.1 },
  squalo:   { aggr: 0.8, drift: 0.5, greed: 0.3, cuts: 0.5, calm: 0.2, lane: -0.2 },
  elefante: { aggr: 0.7, drift: 0.3, greed: 0.5, cuts: 0.3, calm: 0.8, lane: 0.1 },
  scimmia:  { aggr: 0.4, drift: 0.9, greed: 0.9, cuts: 0.9, calm: 0.3, lane: 0.4 },
  unicorno: { aggr: 0.3, drift: 0.8, greed: 0.6, cuts: 0.6, calm: 0.6, lane: -0.4 },
  dinosauro:{ aggr: 0.9, drift: 0.4, greed: 0.4, cuts: 0.5, calm: 0.3, lane: 0 },
  procione: { aggr: 0.5, drift: 0.7, greed: 1, cuts: 0.8, calm: 0.4, lane: 0.3 },
  mucca:    { aggr: 0.2, drift: 0.4, greed: 0.7, cuts: 0.5, calm: 0.9, lane: -0.3 },
  alieno:   { aggr: 0.6, drift: 0.6, greed: 0.5, cuts: 0.7, calm: 0.5, lane: 0.5 },
};
