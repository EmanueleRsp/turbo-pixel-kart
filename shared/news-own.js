// Le novità di ogni versione di questo gioco, dalla più recente: le mostra il gioco la prima volta che si apre e da Extra.
// L'elenco è JSON puro: così il server di chi ha una versione vecchia lo legge dal repository come testo, senza eseguirlo.
// `figure`: il disegno della scheda, tra quelli di client/ui/news-art.js e client/ui/news-own.js. Come si prepara un'uscita: docs/USCITE.md.
export const NEWS = [
  {
    "version": "2.0.0",
    "date": "2026-12-30",
    "title": "L'Avventura",
    "cards": [
      { "figure": "giro", "title": "Nuova modalità: l'Avventura", "text": "Tre mondi e quattro boss da affrontare da soli: se batti un boss vinci il suo kart. Scegli tu la cilindrata, da 50cc a 200cc." },
      { "figure": "nuovi:squalo,unicorno,alieno,procione,elefante,scimmia,dinosauro,mucca", "title": "Otto piloti nuovi", "text": "Pinna, Trombone, Liana, Stellina, Dentone, Mascherino, Macchia e Zorp. Ora sono sedici: in gara il computer non ne usa più due uguali." },
      { "figure": "garage", "title": "Il Garage", "text": "Con le monete vinte in gara compri cappelli, tinte, livree, clacson e rarità per i tuoi piloti. Puoi provare tutto prima." },
      { "figure": "passaporto", "title": "Il Profilo", "text": "Vittorie, medaglie, premi e dodici obiettivi, ognuno con un titolo. Ci sono fino a otto account sullo stesso computer, ognuno col suo profilo." },
      { "figure": "piste:rovine,laguna,scalo,crinale", "title": "Dodici piste che cambiano", "text": "Arriva la Coppa Bussola. Le strade sono più larghe e cambiano a ogni giro. I record ripartono da zero." },
      { "figure": "oggetti:cassa,scudo,ampolla,velo", "title": "Oggetti nuovi e potenziati", "text": "Cassa TNT, Scudo, Pozione e, in battaglia, l'Invisibilità. Con dieci monete la casella è d'oro e gli oggetti sono più forti." },
      { "figure": "serata", "title": "Tre nuove modalità", "text": "Eliminazione, battaglia a squadre e Torneo a sorpresa: quattro prove di fila su piste a sorpresa, coi punti sommati." },
      { "figure": "lezioni", "title": "Impara a guidare", "text": "Dieci lezioni brevi in pista, una alla volta e senza gara: se sbagli riprovi subito. Si aprono da Come si gioca." },
      { "figure": "moviola", "title": "Replay finale", "text": "Dopo la gara rivedi il colpo più crudele, il sorpasso decisivo e l'arrivo. Poi la classifica si completa man mano che gli altri tagliano il traguardo." },
      { "figure": "rete", "title": "Lobby in LAN", "text": "Trovi le lobby aperte nella tua rete, inviti gli altri giocatori e decidi chi può entrare. Ognuno gioca col proprio account." },
      { "figure": "voce", "title": "Chat vocale", "text": "In LAN ci si parla: nella lobby senti tutti, in gara chi ti è vicino. Un simbolo accanto al nome dice chi puoi sentire. Usa le cuffie." },
      { "figure": "telefono", "title": "Multigiocatore da telefono", "text": "Inquadra il codice QR della lobby. Con i comandi di movimento inclini per sterzare e scuoti per saltare; se preferisci, ci sono i comandi touch." },
      { "figure": "kart", "title": "Bilanciamento", "text": "Statistiche dei kart ribilanciate. Dopo un colpo resti invulnerabile più a lungo. Se finisci sull'erba, i muri non ti chiudono più fuori pista." }
    ]
  },
  {
    "version": "1.0.0",
    "date": "2026-12-22",
    "title": "La prima versione",
    "cards": [
      { "figure": "piloti", "title": "Otto piloti e sei kart", "text": "Ognuno ha velocità, scatto, peso, sterzo e tenuta suoi. Quando li guida il computer, anche un carattere." },
      { "figure": "piste:prato,vulcano,ghiaccio,stelle", "title": "Otto piste in due coppe", "text": "Prati, vulcani, ghiaccio e un'autostrada tra le stelle, con scorciatoie, salti e tratti in antigravità." },
      { "figure": "oggetti:corona,peperoneoro,razzo", "title": "Oggetti e colpi bassi", "text": "Chi è indietro trova gli oggetti più forti. La Corona invece insegue sempre chi è primo." },
      { "figure": "rete", "title": "Da soli o in compagnia", "text": "Fino a quattro sullo stesso schermo e fino a dodici in LAN, con coppe e battaglia a palloncini." }
    ]
  }
];
