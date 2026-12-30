# Contratti tra i moduli

Gioco di kart in pixel art nel browser: JavaScript puro (moduli ES), **nessun build, nessun framework,
nessun file grafico o audio esterno** (tutto generato da codice). Node ≥ 20 serve i file e ospita la LAN.
Materiali originali: niente nomi, musiche, sprite o loghi di giochi esistenti. Testi per il giocatore in italiano
corretto (accenti compresi). Identificatori di dominio in italiano o come in `shared/constants.js`, meccanica in inglese.

`shared/constants.js` e `shared/math.js` sono la fonte unica: si importano e non si ricopiano. Una costante nuova si
aggiunge lì solo se serve a più moduli; quelle esistenti cambiano solo insieme a chi le usa.

## Vincoli tecnici
- In LAN la pagina è `http://192.168.x.x:4242`: **contesto non sicuro**. Vietati AudioWorklet, crypto.randomUUID,
  clipboard, service worker, SharedArrayBuffer. La Gamepad API può mancare: si degrada senza errori.
- `shared/**` gira identico in Node e nel browser: niente DOM, niente Node API, niente `Math.random`/`Date` (si usa `race.rng`).
- Il server serve `client/` su `/` e `shared/` su `/shared/`. Nel client si importa con percorsi assoluti
  `/shared/...` da file sotto `client/`; tra file di `client/` con percorsi relativi. **Eccezione**: un modulo client che va
  provato anche in Node può essere importato con un loader di prova, non cambiando i percorsi.
- 60 tick fissi al secondo. Obiettivo: simulazione di 12 kart < 1 ms a tick, disegno < 8 ms a fotogramma.

## Coordinate
Mondo 4096×4096, x a destra, y in basso (vista dall'alto), z in alto. Angolo 0 = +x, cresce verso +y (orario sulla mappa).
Avanti = (cos a, sin a). Destra = (−sin a, cos a). `steer` positivo = destra = angolo crescente.

## 1. Piste: `shared/track/`
`index.js` esporta:
- `getTrack(id, {mirror=false}={}) → Track` (costruita una volta e messa in cache; per id di piste, arene, terre e `SPARE_DEFS`: piste che nessun menu elenca, come quella delle lezioni)
- `hazardState(h, tick) → {x,y,z,ang,active,scale}` posizione deterministica di un ostacolo mobile, funzione pura del tick.
- `surfAt(track,x,y) → SURF` (fuori dal mondo: VOID).
- `trackPreview(id, {state=1}) → {pts:[[x,y]...] in 0..1}` (i tre giri alla stessa scala) leggero, senza costruire la griglia, per i menu.

`Track`:
```
{ id, name, theme, laps, mirror, arena: bool, length,          // length: unità lungo la linea centrale (0 per arene)
  surf: Uint8Array(GRID*GRID),                                  // SURF per cella
  edge: Uint8Array(GRID*GRID),                                  // dentro la strada: distanza dal bordo in unità (max 255); fuori 0
  along: Uint16Array(GRID*GRID),                                // dentro la strada: ascissa lungo la linea centrale in unità
  path: [{x,y,ang,hw,s}],                                       // linea centrale CHIUSA a passo ~16 unità; hw = semilarghezza
  line: [{x,y,speed}],                                          // traiettoria ideale, stesso numero di campioni di path;
                                                                // speed: frazione 0.5..1 della velocità massima consigliata lì
  starts: [{x,y,ang}] (12, in griglia a due file sfalsate dietro il traguardo; arene: 12 sparsi),
  finish: {x,y,ang,hw},                                         // il traguardo è path[0]
  walls: [{pts:[[x,y]...], h, tex:'barrier'|'fence'|'rock'|'neon'|'ice'|'wood'}],  // polilinee; già rasterizzate in surf come WALL
  boxes: [{x,y}], coins: [{x,y}],
  pads: [{x,y,ang,w,l}],                                        // freccia turbo (già rasterizzata BOOST)
  ramps: [{x,y,ang,w,l,kind:'ramp'|'glide',power}],             // rasterizzate RAMP/GLIDE; power = vz impressa (tipico 190 rampa, 300 planata); sulle rampe kart.js la divide per PACE, così il salto resta lungo come lo disegna la pista
  decals: [{kind:'finish'|'arrow'|'conveyor'|'crack'|'puddle'|'rails', x,y,ang,w,l}], // solo grafica
  tube: Uint8Array(GRID*GRID/8),                                // un bit per cella: dove si può arrivare guidando; solo piste, si legge con inTube(track, x, y)
  scenery: [{kind,x,y,scale,solid:bool,r}],                     // cartelloni e oggetti; se solid il kart ci sbatte (raggio r)
  hazards: [{kind,x,y,r,hit:'spin'|'tumble'|'squash'|'bump', ...parametri per hazardState}],
  shortcuts: [{pts:[[x,y]...], hw, needsBoost:bool}],           // per i bot: percorsi alternativi
  nodes: [{x,y,links:[idx]}] // solo arene: grafo navigabile per i bot
  respawnAt(s) → {x,y,ang}                                      // punto sicuro sulla strada più vicino all'ascissa s
}
```
`scenery.kind` ammessi per tema (E li disegna tutti, A usa solo questi):
prato: albero, cespuglio, fiore, staccionata, mulino · spiaggia: palma, ombrellone, roccia, conchiglia, barca ·
fabbrica: cassa, bidone, ingranaggio, ciminiera, cartello · bosco: alberomorto, zucca, lapide, lanterna, fungo ·
ghiaccio: pino, pupazzo, cristallo, iceberg, bandiera · vulcano: rocciascura, geyser, teschio, colonna, cactus ·
neon: lampione, insegna, palazzo, cono, semaforo · stelle: stellina, pianeta, satellite, anello, cristalloneon.
Comuni: `gomme` (barriera), `freccia` (cartello di curva), `arco` (traguardo).
`hazards.kind`: mucca, granchio, pressa, pipistrello, palladineve, fiammata, auto, asteroide.

## 2. Simulazione: `shared/sim/`
`race.js` → `createRace(config) → Race`
```
config = { trackId, mode: MODE.*, cc: 50|100|150|200, laps?, mirror?, seed, items: true|false, power?: true|false (assente = true), waitAll?,   // waitAll: aspetta tutti gli umani
           players: [{id, name, char, body, color?, bot: bool, skill?: 0..1}] }        // al massimo 12, ordine = griglia
Race = {
  config, track, rng, tick, phase, countdown (tick rimasti), karts:[Kart], entities:[Entity], nextEid,
  boxes: Int16Array/array (tick al ritorno; 0 = presente), coinsT: idem per le monete,
  events: [Event] (solo quelli dell'ultimo step), finishOrder:[idx], timeLeft (tick, solo battaglia), hazardTick,
  setInput(idx, input), step(), snapshot() → oggetto JSON-serializzabile, applySnapshot(snap),
  emit(type, data), standings() → [idx in ordine], isOver() }
```
- `step()`: svuota events; conto alla rovescia (i kart fermi, si carica la partenza razzo); input (bot: `thinkBot`);
  `stepKart` per ciascuno; urti kart-kart; ostacoli e scenario; scatole e monete; `stepItems(race)`; progresso, giri, classifica; fine.
- La gara finisce (`FINISHED`) quando tutti gli umani hanno finito (gli altri si classificano per progresso) o 30 s dopo il primo umano (`LAST_CALL` in `shared/sim/arrival.js`; mai per tempo con `waitAll`, usato sullo stesso schermo). `lastCall(race)` dice i tick che restano, e si ricava dai kart: vale anche in rete.
  Da lì la classifica è congelata: chi taglia il traguardo dopo non cambia ordine né punti.
  Chi ha finito continua a guidare da solo (bot) ed è intoccabile.
- `snapshot()/applySnapshot()` round-trip esatto di tutto lo stato mutabile (tick, phase, karts, entities, boxes, coinsT, rng.s, …), non della pista.

`kart.js` → `createKart(player, idx, race)`, `stepKart(race, kart, input)` (solo fisica del singolo kart: usata anche per la
previsione in LAN, quindi dipende solo da kart, input e pista e può essere rieseguita), `applyBoost(race,kart,kind)` (kind in BOOSTS),
`hitKart(race, kart, kind, {by, item}) → bool` con kind `'spin'|'tumble'|'squash'|'zap'` (gestisce invulnerabilità, perdita monete e palloncini, eventi; false se immune),
`dropRespawn(race,kart)`, `kartMaxSpeed(race,kart)`, `isUntouchable(kart)`.

**Statistiche.** Quella del pilota e quella del kart si sommano. Quanto pesano sta in una tabella sola, `WORTH` in `kart.js`, e un punto vale più o meno lo stesso dovunque:
| Statistica | Effetto |
|---|---|
| velocità | punta (±2,2% agli estremi) |
| scatto | spinta da fermo e dopo un colpo; durata del mini-turbo |
| peso | chi sposta chi negli urti; quanto poco si resta in testacoda (`stunScale`) |
| sterzo | prontezza; meno velocità persa girando; scintille più rapide |
| tenuta | presa a terra e sui fondi difficili; durata delle spinte prese dalla pista (frecce, salti, scie, urti in antigravità) |

**Pareggio dei kart.** Ognuno vince tra 0,85 e 1,15 volte l'atteso, a 100 e a 150cc. Chi tocca `WORTH`, le schede in `KARTS`, i bot o le piste lo rimisura con
`node tools/sim-races.mjs --equilibrio=6000 --processi=6` (6000 gare per riga: circa 25 minuti, il doppio dove ci sono i kart da vincere; con 1500 è solo indicativo). `test/sim/statistiche.test.js` ferma gli errori grossi in pochi secondi.

**Mischia.** `shared/sim/truce.js` tiene insieme le regole contro le botte a catena; valgono solo quando `crowded(race)`, cioè non in battaglia e con più di due
kart (duelli, prova a tempo e reliquie restano com'erano). Dopo un colpo, fulmine compreso, `invT` dura 4 s da quando si riprendono i comandi: nessun altro colpo, nemmeno il fulmine (né piccoli né senza oggetti), e
gli altri kart gli passano attraverso (`passThrough`), con uno scostamento lento al posto dell'urto (in rete il proprio kart lo prevede: `driftAside`, da `near(i, tick)` di `createPredictor`). La trasparenza vale nei due versi: chi è in tregua non ferisce
con scudi, bolla o peso (`inTruce`), e se lancia o usa un attacco scende subito a 2 s (`spendTruce`). Fuori dalla tregua gli urti trasmettono 0,8 volte la spinta e
gli scudi feriscono chi li tocca, di bot e di persone allo stesso modo. I bot tengono un'arma circa 5 s prima di cercare il tiro, i Facili 6 (`HOLD` in
`ai/gadgets.js`), e risparmiano solo chi è ancora in tregua. A video: anello di luce a terra che si stringe, sfarfallio alla fine.
`tools/brawl.mjs` misura colpi, urti forti, catene, tempo fermo e distacco; gli obiettivi sono nella sua intestazione. Con `--dettagli` dice anche se i
bot usano le armi, dopo quanto (`tools/weapon-watch.mjs`) e quanto è mossa la gara: meno colpi ottenuti con bot passivi o gare piatte non valgono.

**Bravura dei bot.** Facile 0,25, Normale 0,6, Difficile 0,88 (`NET_SKILLS`, gli stessi nei menu). Sotto 0,46 i bot vanno anche più piano, così chi comincia li supera.
`tools/novice.mjs` → `createNovice(race, idx, seed, wanted?) → novice()`: principiante simulato, da chiamare prima di ogni `race.step()`; punta a ciò che `wanted() → [{x,y}]` dice
di raccogliere, se lo vede. Contro undici Facili vince quasi sempre a 50cc, 8 gare su 10 a 100cc e circa metà a 150cc; `test/ai/facile.test.js` lo controlla.

**I bot a 200cc.** Col turbo acceso alzare il gas non rallenta e i salti si allungano: dove vale `isFast(cc)` i bot guidano con `ai/fast.js`. Frenano contando lo spazio di
frenata e il volo (`brakingLimit`), evitano le rampe da cui si atterra fuori (`tooFar`), rinunciano alle scorciatoie in cui non si entra (`cutFits`) e usano turbo e acrobazie
solo se c'è strada (`roomToRun`). La fisica è quella di tutti. Fino a 150cc e a specchio nulla di questo entra in gioco. I binari si chiedono sempre con la cilindrata,
`courseOf(track, cc)`: a 200cc i margini dai vuoti sono più larghi e le scorciatoie si imboccano da più lontano (`r.lead`). `test/ai/duecento.test.js` lo controlla.

`Kart` (solo dati semplici, tutti i timer in tick):
```
idx, id, name, char, body, color, bot, skill,
x,y,z, vx,vy,vz, ang, steer (levigato), speed (con segno, lungo l'avanti), surf, onGround,
drift: -1|0|1 (direzione), charge, driftLv 0..3, hopT, gliding, pitch (-1..1 in planata), trickOk (finestra per l'acrobazia), trickT, 
boostT, boostMul, boostKind, slipT (carica scia), antigrav,
spinT, spinKind ('spin'|'tumble'|'squash'), invT (tregua dopo un colpo: vedi «Mischia»), squashT, 
starT, shrinkT, bulletT, inkT, ghostT, plantT, pepperT (peperoncino d'oro attivo),
crateT (cassa in testa: tick allo scoppio), crateN (saltelli che servono ancora per scrollarsela; 0 = nessuna cassa), shieldT (bolla scudo), cloudT (nuvola), veilT (invisibile: tick che mancano),
pow (segni di `POW`: quali effetti in corso sono potenziati),
coins, items:[{id,charges}|null, {id,charges}|null], roulette:[t,t] (>0 = sta girando), held: null|{id} (dietro il kart), orbit: null|{id,n,phase},
startCharge, stallT,
seg (indice in path), s (ascissa), lap (1..laps, 0 prima del via), prog (progresso totale in unità, monotono per la classifica), cp (controlli passati), 
rank (1..n), finished, finishTick, lapStart, lapTimes:[tick], wrongWay, respawnT,
balloons, score, out (eliminato, solo battaglia), prevItem (fronte del pulsante), ai: {} (stato del bot) }
```
Controllo del giro: 8 settori; un giro vale solo se attraversati in ordine (scorciatoie previste comprese); tagli e retromarcia non danno giri.

Comandi: `drift` premuto = saltello; tenuto con sterzo ≥ 0.3 a terra = derapata nella direzione, che si stringe o allarga con lo sterzo;
rilascio = mini-turbo del livello. `drift` premuto in volo dopo una rampa = acrobazia (turbo all'atterraggio). `brake` da fermo = retromarcia.
Partenza: accelerare tra i 2 e gli 1 tick-secondi dal via dà il turbo; prima, il motore si ingolfa (stallT).
Scia: ~1,2 s dietro un kart (distanza < 170, cono stretto) → turbo 'slip'.

`items.js` → `initItems(race)`, `stepItems(race)` (roulette, uso, entità, collisioni entità-kart/muro, orbite, effetti a tempo di stella/razzo/pianta/peperoncino d'oro),
`giveRandomItem(race,kart)` (chiamata da race.js quando si prende una scatola; assegna al primo slot libero e avvia la roulette, ~2,5 s, abbreviabile col pulsante),
`itemOdds(race,rankFrac) → {id: peso}`. `items.js` non importa `race.js`.
Uso: `item` premuto → se `hold`, l'oggetto passa in `held` finché il pulsante è tenuto e parte al rilascio; `aim` (+1 avanti, −1 indietro) decide la direzione
(predefinito: bucce e casse indietro, il resto avanti). Finito il primo slot, il secondo avanza.
**Ciò che si porta addosso** (`items/burden.js`): `stickCrate(race,kart,by)` e `cloudOver(race,kart,by)` → bool. Regole:
- *Cassa a tempo*: tre secondi, poi scoppia (`tumble`, prende anche chi è a contatto). Servono `CRATE_HOPS` saltelli, cioè eventi `hop`: tenere premuto non conta.
  Un colpo, una caduta, stella, razzo, l'arrivo e l'eliminazione la tolgono. Chi è invulnerabile o ne ha già una rompe quella che tocca, senza effetti.
- *Bolla scudo*: `absorbHit(race,kart,by,item)` in `kart.js` si prende un colpo, compresi fulmine, inchiostro, megafono, cassa e ampolla, e lascia 45 tick di respiro. `hitKart` la chiama
  da sé; chi agisce su un kart **senza** passare da `hitKart` la deve chiamare prima. Toccando un avversario colpibile lo manda in testacoda e si consuma; con stella o razzo accesi no.
  Un oggetto tenuto dietro o in orbita para per primo.
- *Ampolla*: la nuvola abbassa la velocità massima (anche nella previsione) e cambia l'oggetto nello slot 0, se è pronto e non è già in uso, con uno pescato come se si fosse più avanti.
  Non fa danno, quindi in battaglia non scoppia palloncini.
- `clearBurden(kart)` toglie tutto, invisibilità compresa.

**Molla** (`stepLeap` in `items/effects.js`, numeri in `MOLLA` di `tuning.js`): un salto con spinta in avanti (`push` volte la velocità di crociera, o quella che si ha se è maggiore), quindi scavalca buche e oggetti
e in volo si può fare l'acrobazia. In battaglia schiaccia chi sta sotto per tutto il volo e gli porta via un palloncino; in gara solo scendendo sotto `low`, cioè atterrando addosso, e mai mentre si è nella tregua dopo un colpo.
- *Niente pezzi di giro saltati*: se il volo ha scavalcato un vuoto, da terra lo si segue ancora per `watch` tick (il triplo più in fretta con la strada sotto): se l'ascissa cresce più di `skip` unità oltre la strada fatta, il kart
  torna dov'era come per un taglio, e il progresso con lui. Serve perché chi atterra su un altro tratto dello stesso settore non farebbe scattare `cut`. Le scorciatoie vere (`onShortcut`) non contano.
  Il razzo usato durante il volo conta come un atterraggio, e il controllo finisce quando arriva sulla strada; una planata allunga il volo. Se la pista cambia dopo l'atterraggio il controllo finisce; se cambia in volo, ciò che si era guadagnato resta misurato su quella di prima.
- *Bot*: guardano che attorno al punto d'arrivo ci sia strada (`landsWell`), anche per scansare; altrimenti la usano sul dritto, subito se atterrano addosso a qualcuno (`fallsOn`), se no dopo un po'.

**Invisibilità** (`velo`, `items/veil.js`): esce solo in battaglia. `ITEMS[id].battle` tiene un oggetto fuori da ogni altra modalità: in `odds.js` ha il peso solo in `BATTLE`, e la roulette non lo mostra altrove.
- *Chi vede chi*: `canSee(viewer, k)`: sé stessi, i compagni e chi guarda da fuori (`viewer` null) sempre, gli avversari no. La usano simulazione, bot, disegno, mappa e suoni.
- *Finisce* (`veilOff`, uno solo) a tempo, `T.velo`; con un colpo ricevuto (`hitKart`), una cassa o una nuvola addosso, una caduta; con un attacco: un lancio (`announce`, per `THROWN` e `HOSTILE`) o un colpo
  dato addosso (`hitKart` con `touch`: pezzi in orbita e oggetto tenuto dietro, stella, peperoncino, bolla, molla, pianta, grande contro piccolo; più la cassa, la nuvola e la bomba portate addosso a qualcuno); non lasciando a terra buccia,
  cassa, ampolla o bomba, nemmeno quando poi colpiscono. Finisce anche per tutti con la battaglia. Urti semplici, colpi parati e inchiostro non la tolgono. Chi è invisibile si colpisce come chiunque.
  Si può usare con una cassa o una nuvola già addosso: chi non lo vede non ne vede il bagliore e non ne sente i rintocchi.
- *Potenziata*: dura `POWER.velo` volte, e finché c'è il segno `POW.velo` il primo attacco toglie solo quello.
- *Bersagli*: `hunterTarget` e `ricochet` saltano chi non si vede; un cercatore in volo che perde il bersaglio va dritto. I bot (`ai/sight.js`): `sees` è `canSee` più chi hanno notato entro `SHIMMER`; la preda sparita
  la cercano per poco dove l'hanno vista (`seekT`), poi scelgono altro. La usano se presi di mira o con un'arma pronta e qualcuno davanti.
- *A video* (`client/game/veil.js`): `veilLevel(eyes, k)` → niente, tremolio (entro `SHIMMER`), trasparenza, normale; negli ultimi `VEIL_END` tick lampeggia per tutti. `eyes` (lista) viene dalla vista: chi gioca, i suoi; il riquadro di chi è fuori,
  quelli di chi su quello schermo è ancora in campo, e non segue chi è invisibile a uno di loro. Il vetro (`glass` in coda) tiene la tinta di stella, fantasmino e oro. Le particelle nate da un kart
  invisibile portano il suo indice (`by`), le sgommate non si scrivono. `isHushed`: eventi di cui chi non lo vede non ha né scintille né suono, compresi stella, clacson e molla. Con «Meno scosse e lampi» alla fine non lampeggia (`stillVeil`).

**Oggetti potenziati** (`items/power.js`, numeri in `POWER` di `tuning.js`): con `MAX_COINS` monete addosso l'oggetto parte in versione potente. Le monete non si spendono, si perdono
come sempre quando si viene colpiti. Valgono in gara e in battaglia, per persone e bot; mai nella prova a tempo, né con `config.power === false`.
- *Domande*: `isPowered(race, k)` (adesso), `powersUp(race, k, id)` (quell'oggetto partirebbe potente: la casella d'oro), `hasPow(k, POW.x)` (l'effetto in corso è potente),
  `entity.pow` (oggetto già in pista). Conta il momento in cui l'oggetto parte; per ciò che si tiene dietro o in orbita, quello del contatto.
- *Che cosa cambia*: cassa, scoppia al contatto (mai addosso a chi la porta dietro di sé; chi ripassa sulla propria sì); bolla, non scade finché non para; ampolla, buccia, fulmine e calamaio, effetto più lungo su chi li subisce; stella,
  razzo e peperoncini, durano di più; bomba e megafono, raggio più ampio; dischetto e cercatore, più veloci; corona, vola bassa e travolge chi incontra. Tripli e jolly passano il potere a ogni pezzo.
  In più: *dischetto*, se il colpo va a segno `ricochet` (`motion.js`) gli toglie il potere e lo manda sul più vicino davanti alla sua corsa, a linea libera, o dritto; `mask` è chi ha già colpito,
  `skip` chi l'ha lanciato fino al prossimo muro; parato, si ferma. *Cercatore*, sfonda una difesa (tenuta o in orbita) e perde il potere: la seconda, la bolla, la stella e il megafono lo fermano.
  *Buccia*, fa perdere `POWER.spill` monete invece di 3. *Calamaio*, `groundGrip` vale `POWER.slick` volte finché dura: gira anche nella previsione, quindi dipende solo da `inkT` e `pow`.
- *Monete perse*: `scatterCoins` le fa cadere a ventaglio dietro e ai lati del muso, senza velocità ereditata; dopo `OWNER_GRACE` le prende chiunque tranne `owner`, che le ha perse. I bot ignorano le proprie.
- *Segni*: `setPow` accende il bit in `kart.pow`, `stepPower` lo spegne quando l'effetto finisce. Un effetto nuovo aggiunge il suo bit in `POW` e la sua riga in `LASTS`.
- *Compenso*: `coinWorth(race, k)`: nella seconda metà del gruppo una moneta di pista vale 3, finché non si è al massimo. Nel premio di fine gara resta una moneta sola.
- *Bot*: chi è a 8-9 monete, è bravo e non è minacciato tiene l'oggetto qualche secondo in attesa delle ultime; con un oggetto in mano le monete lo attirano di più.
- *A video e in audio*: casella e contatore d'oro, `gild()` in `client/render/karts.js` (tinta 6 di `blit`) su ciò che è potente, una pozza d'oro sotto agli oggetti in pista (`renderer.js`), suono `potenza` all'evento `powerUp`.

**Rimonta** (`items/odds.js`): la tabella si legge con `recoveryFrac` (posizione 42%, distacco dal primo 58%, pieno a 12,5 s). Obiettivi a 150cc con 12 kart, oggetti forti (stella, razzo,
fulmine, peperoncino d'oro o triplo): 4° 10-15%, 6° 25-30%, 8° 40-50%, ultimi due 75-85%, al primo mai; monete e bucce quasi assenti dal 5° in giù. Con 4 kart o meno pesano meno.

`Entity = {eid, type, x,y,z, vx,vy,vz, ang, owner, ttl, state, target, r, t}` solo dati semplici.

`ai.js` → `initBot(race,kart)`, `thinkBot(race,kart) → input`.

### Eventi `race.emit(type, {k, ...})` → `{type, k, x, y, ...}` (k = indice del kart, −1 se nessuno)
countdown{n} go rocketStart stall hop driftStart driftLevel{lv} miniTurbo{lv} boost{kind} trick land bump{k2,pow} wall{pow} fall{surf} respawn
slipstream glideStart glideEnd antigravBoost{k2} boxHit{box, o gift,x,y nella prova dei cristalli} itemGot{item} itemUse{item,back,pow: true se potenziato} powerUp (raggiunto il massimo delle monete) itemHit{by,item,kind} blocked{item} coin{n: solo se più di una} coinsLost{n}
explosion{pow} shellBounce entityGone{etype} lightning ink{by} starStart starEnd bulletStart bulletEnd horn honk steal{from,item} plantBite
crateOn{by} crateTick{n: secondi che mancano} crateShake{left} crateOff (scrollata via) shieldOn shieldPop{by,item} shieldEnd (scaduta) veilOn{pow, again: era già invisibile} veilOff cloudOn{by} itemSwap{item}
lap{lap,time} finalLap finish{rank,time} lateFinish{time} wrongWay raceOver balloonLost{by} balloonStolen{from} eliminated redWarning{dist} blueWarning{dist}
Gli eventi continui (redWarning, blueWarning) al massimo uno ogni 15 tick.

## 3. Sessione: chi fa girare la gara
Interfaccia comune a `client/game/local-session.js` (`createLocalSession(config, localIdxs)`) e `client/net/net-session.js`:
```
{ kind:'local'|'net', race (stato corrente leggibile), track, localIdxs:[idx], 
  setInput(localN, input), update(nowMs) → void,           // avanza i tick dovuti
  frame() → Frame, drainEvents() → [Event] (accumulati dall'ultima chiamata), paused, setPaused(b) (solo local), destroy() }
Frame = { tick, time (s, continuo), phase, countdown, karts:[Kart interpolati: x,y,z,ang; il resto dall'ultimo stato],
          entities:[interpolate], boxes, coinsT, race }
```

## 4. Disegno: `client/render/`
`renderer.js` → `createRenderer(ctx)`: ctx 2D di un canvas SCREEN.W×SCREEN.H (ingrandito via CSS, `image-rendering: pixelated`).
```
await renderer.loadTrack(track, art)      // prepara mappe colori, pareti, sprite
renderer.render(frame, views, dtSec, outs?) // outs: un ctx per schermo, e ogni vista va su outs[view.screen ?? 0] (sezione 21)
                                          // views: [{kartIdx, x,y,w,h, screen?, lookBack:bool, mode?:'chase'|'orbit'|'flyover'|'podium', t?, eye?, eyes?}]
                                          // eye: {x,y,z,ang,cut?} da seguire al posto del kart; cut: la visuale stacca invece di girare
                                          // eyes: indici dei kart con i cui occhi si guarda: chi è invisibile a uno di loro non c'è; vuoto o assente, si vedono tutti
renderer.handleEvents(events)             // particelle, scuotimento, lampi
renderer.setCalm(on)                      // «meno scosse e lampi»: niente scosse né lampi, aura ferma e senza scia (vale anche per i menu)
renderer.project(viewN, x,y,z) → {sx,sy,scale,visible}
```
Software: suolo Mode 7 per riga su un Uint32Array con **profondità per pixel**; pareti come quadrilateri verticali con texture; sprite come cartelloni
ordinati e provati contro la profondità; fondale con parallasse legato all'angolo; nebbia/oscurità con la distanza a gradini di palette; ombre; scie di derapata,
polvere, scintille colorate per livello, fiamme del turbo, stella arcobaleno, sagoma piccola col fulmine, palla razzo, aliante in planata.
Per i suoni e il HUD ci pensano altri. Il renderer finisce con putImageData sull'area della vista: il HUD disegna dopo, sullo stesso ctx.

**Aura e scia delle rarità più alte** (`client/render/aura.js`). Uno sprite di kart col campo `aura` (3 = viola, 4 = oro) riceve un contorno a gradini dietro al corpo:
in gara lo mette il pittore dei kart, nei menu `drawKart` di `kit.js`. `haloOf(sprite)` calcola una volta distanze e spicchi, `auraNow(rango, tempo, {glow, show})` dà la
tavolozza dell'istante. `auraLevel(k)` dice quanto si vede: 1 piena, 0.5 attenuata mentre parla un effetto di guida, 0 spenta. La scia di polvere segue `k.rarity === 4` in
`effects.js`, solo a livello 1: due fili d'oro intrecciati, corti e al centro. `auraLight(nome)`, chiamata dal renderer, dice la luce della pista: di notte e al tramonto i colori di aura e
scia si correggono (`underLight` in `mood.js`) perché restino viola e oro. Un effetto nuovo sui kart con un colore suo si aggiunge ad `auraLevel`. Il campo lo scrive
`client/art/karts.js` per Epica e Leggendaria; i ritratti hanno l'aura già nel disegno (`haloed` in `extras.js`), da 14 pixel in su.

## 5. Grafica: `client/art/`
`index.js` → `createArt() → Art` (sincrona e leggera; il pesante è pigro e in cache). Sprite = `{w,h,px:Uint32Array (ABGR little-endian, alfa 0 o 255), ax, ay (punto d'appoggio), ppu (pixel per unità di mondo)}`
```
art.kart(char, body, color?, look?) → {angles: KART_ANGLES, frames: Sprite[24], lean: {l: Sprite[24], r: Sprite[24]}}  // frame 0 = visto da dietro; i = giro orario di i*15° del kart rispetto alla telecamera
art.kartAt(char, body, i) → Sprite  // solo l'angolo i, senza preparare gli altri: per le caselle dei menu
art.entity(type, t) → Sprite        // ENTITY_TYPES + 'scatola' (scatola oggetti), 'monetapista', 'orbita_<item>'
art.scenery(kind) → Sprite          art.hazard(kind, t) → Sprite
art.fx(name) → Sprite[]             // scintilla1..3, polvere, fumo, fiamma, stella, schizzo, esplosione, fulmine, vento, nota, inchiostro, allarme, sudore
art.glider(char) → Sprite[24]       art.balloon(color) → Sprite
art.ground(theme) → {mats: {[SURF]: Uint32Array(64*64)}, matsVoid?: [Uint32Array] (animazione; 64×64, o 256×256 dove la ripetizione si vedrebbe), kerb:[c1,c2], line: colore, edgeLine: colore, fog: colore, side?: colore del fianco verso il vuoto}
art.wall(tex) → {w,h,px}            art.backdrop(theme) → {sky:{w,h,px}, layers:[{w,h,px,parallax,y}]}  // larghezze ripetibili, un giro completo = larghezza intera
art.detour(theme) → {turn, ahead: cartello con la freccia che piega a destra o va dritta, back: il retro vuoto, lit: fa luce, lamp: [spenta, accesa], post: [spento, acceso] (paletto di un buco), rim: nastro a terra attorno al buco}
art.icon(itemId, size=24) → canvas  art.portrait(char, size=32) → canvas   art.logo() → canvas  art.cup(cupId, rank?) → canvas
art.toCanvas(sprite) → canvas (in cache; se la tinta è cangiante lo si chiede a ogni disegno, e torna aggiornato)
art.text(ctx, str, x, y, {color='#fff', shadow='#000', scale=1, align='left'|'center'|'right', font:'small'|'big'}) → larghezza
art.measure(str, {scale,font}) → px
```
**Tinta che cambia colore** (`cangiante`, `client/art/cangiante.js`). Il kart si prepara una volta sola, come tutti: i pixel della vernice nascono con un segno, `dyeing(sprite)` li raccoglie in
`sprite.dye = {at, tone, step}` e `dyeNow(sprite)` riscrive solo quelli, da una tabella di `HUES` (32) passi, quando il passo è cambiato. Lo chiamano la gara, appena mette in coda il fotogramma, e `toCanvas`; `mipOf` rifà
le copie ridotte. Chi copia i pixel di un kart per conto suo chiama prima `dyeNow`. Il tempo è quello del disegno: `turnHue(dt, calm)`, una volta per fotogramma in `main.js`; un giro dura 7 secondi, 60 con «meno scosse e
lampi». Uno sprite senza `dye` segue la strada di sempre. La livrea smeraldo copre anche questa tinta.
**Grandezza nei menu.** `client/ui/kart-stand.js`: `standKart(body, tallOf(fotogrammi), {by, top, drop, max}) → {scale, by}`. La scala viene dal kart (`TALLEST` in `client/art/pilots-own.js`, il pilota più alto
che ci si può sedere) e dal posto, mai da chi guida: a parità di kart sono tutti grandi uguali, e chi è alto sporge o scende. Una schermata non sceglie la scala guardando `ay`; con un pilota, un cappello o un
kart nuovo `TALLEST` si rimisura, e la prova dice i numeri giusti. Tutti i piloti su tutti i kart, nelle schermate vere: `node test/menu/prova-piloti.mjs [cartella]`.
**Comune e proprio nella grafica.** I moduli `*-own.js` di `client/art/` sono di questo gioco, gli altri non nominano nessun pilota: `pilots-own.js` (`PILOTS[id] = {z, hat, neck, shine, portraitBody?, body, head}` e `TALLEST`),
`dens-own.js` (le tane) e `logo-own.js` (`WORD`, la seconda parola del marchio, e `ornament(b)` facoltativo).
Il carattere bitmap copre A-Z a-z 0-9, punteggiatura, àèéìòù ÀÈÉÌÒÙ, ° ′ ″ → ← ↑ ↓ ★ ♥ ©. Kart e piloti sono solidi convessi disegnati pixel per pixel a 24 angoli all'avvio (ombre a gradini, contorno scuro, palette ridotta).

## 6. HUD e audio: `client/ui/hud.js`, `client/audio/`
- `createHud(art) → { draw(ctx, frame, session, views, dt, again?), handleEvents(events, session), reset(track, session) }`: posizione, giro, tempo, monete, due slot con roulette,
  minimappa, avvisi (contromano, disco in arrivo), conto alla rovescia, ultimo giro, inchiostro sullo schermo, classifica laterale coi ritratti, palloncini e tempo in battaglia, arrivo.
  Si adatta a viste intere (480×270), a metà (480×135) e a quadranti (240×135). `view.player` (0..3) è il giocatore locale della vista: a schermo diviso ne mostra la targhetta G1..G4 nel suo colore.
  `drawOverview(ctx, frame, session, area)`: mappa e classifica nel quarto riquadro quando si gioca in tre. `setTouch(bool)`: disposizione per i comandi a tocco, con la classifica in fila sotto gli oggetti.
  Con più schermi `draw` si chiama una volta per schermo, con le sole viste di quello: dal secondo in poi `again: true`, perché il tempo del fotogramma è già passato.
- `audio/index.js` → `createAudio() → { unlock() (gesto utente), music(key|null, {final:bool}), jingle(name), sfx(name,{vol,pan,rate}), handleEvents(events, session, frame), updateEngines(frame, localIdxs, seats: chi gioca qui), stopEngines(), setVolumes({music,sfx}), suspend(), resume() }`. In gara suona il brano della pista (`trackId`), in arena `battaglia`; chi avvia la gara lo cambia con `job.music`.
  Chiavi musica: `menu`, `lobby`, `podio`, i temi delle piste, `battaglia`, `stella`. Musica chiptune originale composta a codice con sequencer WebAudio.

## 7. Menu e flusso: `client/index.html`, `client/style.css`, `client/main.js`, `client/ui/*`, `client/game/*`
Tutto disegnato sul canvas in pixel art, con tastiera, mouse, gamepad e tocco. `client/game/input.js` → `createInput(canvas)`:
`read(n, {waiting, flick}) → input` del giocatore n (`flick: false`: i lanci diretti non contano come pulsante), `menu(n?) → {up,down,left,right,ok,back,pause,help}` a fronte singolo (di tutti, o del solo giocatore n), `pointer()`,
`device` (ultimo usato: `keyboard|mouse|pad|touch`), `devices()` (dispositivi presenti col loro menu), `on({gesture, blur, hotkey, pad})`:
`gesture(win, evento)` che ritorna true si tiene il tasto o il clic, `hotkey(codice, win)`. `attach(win, canvas) → stacca()` ascolta un'altra finestra del gioco, `focused` dice se il fuoco è su una delle nostre.
Posti del multigiocatore locale: con `seated` acceso ogni giocatore ha il suo dispositivo in `seats` (`k0` WASD, `k1` frecce, `p0..p3` gamepad; fino a `MAX_LOCAL` = 4); spento, tutti i dispositivi comandano il giocatore unico.
`missing` elenca i giocatori il cui gamepad è scollegato: la gara locale va in pausa e il gamepad, tornando, riprende il suo posto. In LAN `seated` è spento: un giocatore per computer.
Schermate nuove: `players` (chi gioca); `app.go('main', {page: 'solo'|'local', sel})`, `app.go('howto', {page, entry, from})` (sezione «Il manuale e i «?»»).
Salvataggi in `client/game/save.js` (localStorage versionato e tollerante): opzioni, trofei, record, fantasmi.
`main.js` crea art, audio, renderer, hud, input e guida le schermate. La lobby LAN sta in `client/ui/lobby.js` (di H) con
`createLobbyScreen({art, audio, input, save, startNetRace(session), exit}) → {enter(), update(dt), draw(ctx), leave()}`: è l'interfaccia di TUTTE le schermate.
Dopo una gara in rete `main.js` torna alla stessa schermata lobby (la connessione resta aperta).

## 8. Rete: `server/`, `shared/net/`, `client/net/`
Server autorevole a 60 tick che fa girare lo stesso `createRace`; istantanee a 30 Hz; il client prevede il proprio kart (`stepKart`) e riconcilia,
e mostra gli altri nello stesso istante, estrapolandoli; chi guarda soltanto li vede interpolati. Una lobby per server: il primo entrato è l'host e sceglie modo (gara singola, coppa, battaglia), pista, cilindrata, bot, oggetti, specchio;
gli altri scelgono pilota e kart e si dichiarano pronti. Chi si scollega in gara resta in pista fermo e può rientrare col suo gettone; dopo 20 secondi è ritirato. Chi arriva a gara iniziata guarda e gioca la successiva.
Il server stampa gli indirizzi LAN e li mostra nella lobby. Il server non si fida di nulla: valida, limita dimensione e frequenza dei messaggi, non serve file fuori da client/ e shared/.

## Prove
`npm test` → `test/<modulo>/*.test.js` con `node:test`; chiede Node 22.15 o più recente, mentre per giocare basta il 20. Controlli visivi con `node tools/shot.mjs` (vedi l'intestazione del file): guarda davvero le immagini con Read.

# Il Grande Giro: contratti comuni

Le sezioni 9-20 descrivono ciò che si costruisce per il Grande Giro. Dove contraddicono le sezioni 1-8 valgono queste.
Un campo o una funzione si aggiunge qui nello stesso commit che lo introduce.

## Regole per lavorare in tanti
- **Dove nasce il codice.** Comune (Pixel): piste, simulazione, rete, disegno, salvataggio, account, monete, statistiche, medaglie,
  moviola. Solo nell'altro gioco: piloti, cappelli, rarità, rivali, terre, kart da vincere, contenuti del negozio.
- **Interruttore.** `GIRO_OPEN` (constants.js) decide se Giro, Garage e Passaporto compaiono. Si legge nei menu, non nella logica:
  i moduli funzionano e si provano anche da spenti.
- **`PLANNED`** (constants.js) tiene gli identificatori di ciò che manca. Chi finisce una pista, un'arena, un tema o un kart sposta la
  riga nella tabella vera nello stesso commit che la rende completa (def, tema, musica, prove). Da lì compare da sola in menu,
  stanza LAN, record e simulazioni. La coppa si sposta per ultima.
- **Mai indici fissi.** Le liste crescono: niente `% 8`, `% 6`, coordinate per «due coppe» o «otto piste». Chi disegna una lista la misura.
- **Funzioni pure.** Le regole stanno in `shared/` e ricevono dati, restituiscono dati nuovi e non toccano il salvataggio.
- **Un modulo per file.** Un sistema nuovo ha i suoi file; nei file di tutti (`race.js`, `renderer.js`, `race-screen.js`, `flow.js`,
  `room.js`, `main.js`) entra solo la chiamata.

## 9. Piste che cambiano
**Scelta: tre `Track` complete già costruite per pista, un suolo intero più le differenze.** Misure della prova, su un tracciato da
17.200 unità, 12 bot, un computer da 20 core con altri lavori in corso:

| Che cosa | Misura |
|---|---|
| Costruire uno stato (`buildTrack`) | 110-175 ms |
| Griglie di uno stato (`surf`, `edge`, `along`) | 4,2 MB: 12,6 MB per tre |
| Preparare i binari dei bot (`courseOf`) | 15-25 ms per stato: da fare prima del via |
| Cambiare stato in gara, 12 kart | 0,1-0,4 ms |
| Tick con 12 bot | 0,12-0,18 ms, uguale con e senza cambi |
| Suolo intero (`bakeGround`, Chromium) | 620-770 ms e 22,4 MB |
| Differenza di uno stato, cambio locale (176 tessere da 64×64) | 154 ms e 1 MB; si applica in 3 ms |
| Differenza di uno stato, percorso rifatto (1.448 tessere) | 497 ms e 8 MB; si applica in 25 ms |
| Pareti e rampe di uno stato | circa 2 ms |
| Fotogramma a 480×270 | mediana 2,3 ms, p99 5,5 ms |

Tre suoli interi costerebbero 67 MB e circa 2 secondi: si tengono un suolo e due differenze. Una differenza grande si applica in più
fotogrammi (circa 200 tessere alla volta, prima quelle vicine alle telecamere).

**Il mondo resta 4096×4096.** Un tracciato da 17.200 unità (+65%) ci sta con 410 unità tra i bordi di tratti diversi; oggi le piste
occupano un quadrato di 2.100-3.100 unità. A 8192 le griglie sarebbero 16,8 MB per stato e il suolo 89,5 MB (1,6 s invece di 0,7), e
`edge`, `along` e i salvataggi dei fantasmi andrebbero rivisti. Misura intermedia impossibile: il disegno vuole potenze di due.
**Lunghezza obiettivo: 13.000-14.200 unità** (il tracciato di prova, 17.200, dà mediane di 129-139 s; in proporzione 95-110 s).

### Guida per chi disegna una pista (`shared/track/defs/*.js`)
Una pista è un oggetto con questi campi. Esempio completo, coi tre stati: `defs/prato.js`.

**Posizioni.** `[x, y]` nel mondo; oppure `{u, ds, d}` lungo la strada: `u` = indice (anche frazionario) del punto in `points`, `ds` = unità in più
in avanti, `d` = frazione di semilarghezza (−1 bordo sinistro, 1 destro, oltre = fuori); oppure `{u, side: -1|1, off}` = a `off` unità dal bordo.
Tratti: `from`/`to` sono valori di `u`, con `ds0`/`ds1` per gli scarti. Le piste si disegnano in misura
vera: le coordinate stampate dagli strumenti sono le stesse della definizione.

| Campo | Contenuto |
|---|---|
| `points` | `[[x, y, hw?]…]`, anello chiuso in senso di marcia; il traguardo è il primo punto, su un rettilineo |
| `hw` | semilarghezza di norma, 75-170 (kart e telecamera a parte: ne stanno affiancati da 7 a 10) |
| `base`, `road` | superficie del terreno (`OFFROAD`) e della strada (`ROAD`) |
| `terrain` | `[{poly \| circle: [x,y,r] \| river: [[x,y]…] con hw, surf, sharp?, wob?}]`, in ordine: l'ultimo copre |
| `bands` | `[{side: 'l'\|'r'\|'both', w, surf, from?, to?}]`: fasce accanto alla strada |
| `zones` | `[{from, to, d0?, d1?, surf}]`: tratti di strada con un'altra superficie |
| `jumps` | `[{u, ds?, gap, power?, kind?: 'ramp'\|'glide', surf?: VOID, cover?: [d0, d1], l?, lip?}]`: rampa e vuoto lungo `gap`; con `cover` prende solo parte della strada e si può aggirare |
| `shortcuts` | `[{id?, pts: [posizioni], hw, surf, needsBoost?}]`. Con `surf: ROAD` è asfalto con cordoli e si vede sulla mappa; `needsBoost`: i bot la prendono solo col turbo. Gli estremi stanno dentro la strada (`d` tra −0,5 e 0,5) |
| `streets` | `[{pts: [a, b], hw}]`: strade laterali finte, chiuse in fondo |
| `pads`, `ramps` | `[{posizione, w?, l?, turn?}]`, per le rampe anche `kind`, `power`. `w` è in unità e non segue la strada: una rampa che deve coprirla si scrive larga quanto serve |
| `walls` | `[{side: 'l'\|'r'\|'both', off, from?, to?, tex, h}]`: dove il muro corre a `off` dalla strada (vedi «Bordi»); oppure liberi `[{pts, smooth?, closed?, divider?, tex, h}]`. `tex`: barrier, fence, rock, neon, ice, wood, gate (`roadblock` è delle transenne) |
| `verge`, `open` | `verge: {w?, tex?, h?}`: larghezza del prato dove non c'è un muro (di norma 190) e aspetto del muro in fondo; `open: [[x, y, r]…]`: cerchi in cui si guida ovunque |
| `fence` | `{tex, h?, margin?}`: recinto ai margini del mondo |
| `boxes` | `[{id?, u, ds?, n?, d?, spread?} \| {id?, at: [posizioni]}]` |
| `coins` | `[{id?, u, ds?, n, step?, d?, d1?, wave?} \| {id?, at: [posizioni]}]` |
| `hazards` | `[{kind, a, b, period?, phase?, rest?}]` (avanti e indietro) · `{kind, pts \| lane: {from, to, d, closed?}, speed?, wait?}` (percorso) · `{kind, u, d, period?, on?}` (fermo a tempo); `r` e `hit` cambiano quelli del tipo |
| `scenery` | `[{kind, at, scale?, solid?, r?}]`; `scatter`: `[{kinds, n, min, max, scale?, solid?, r?, gap?, on?}]`, sparso tra `min` e `max` dal bordo |
| `signs` | `{off?, minCurve?}` o `false`: gomme e frecce nelle curve strette |
| `decals` | `[{kind: 'arrow'\|'conveyor'\|'crack'\|'puddle', posizione, w?, l?, turn?}]`; binari: `{kind: 'rails', pts: [[x,y]…]}`, una polilinea in coordinate del mondo che attraversa a raso strada e ghiaia |
| `via` | `[{u, d, reach?}]`: punti da cui la traiettoria ideale deve passare; `lineMargin`: distanza che tiene dai bordi |
| `mood` | `'giorno'\|'tramonto'\|'brace'\|'notte'`: luce di tutta la scena (`brace` = buio rossastro in cui la lava resta accesa); sfuma in due secondi |
| `states` | `{2: cambio, 3: cambio}`; senza, la pista non cambia |

**Bordi** (`track/tube.js`): strada, prato accanto, scorciatoie, strade laterali e `open` formano un corridoio, e il muro è il suo contorno chiuso. Quindi
dalla strada non si arriva mai dietro un muro, e nessun muro comincia in mezzo a un prato: dove il bordo passa da largo a stretto il muro si accosta a poco a
poco e accompagna in pista. Dove attorno c'è vuoto o acqua il muro non si mette. Tra due tratti di strada vicini il prato si divide a metà. Gli oggetti solidi
stanno ad almeno un kart dal muro o oltre. Lo controllano `test/track/rientro.test.js` e `node tools/return-driver.mjs [id]`, che fa uscire un kart lungo
tutto il bordo e misura quanto impiega a rientrare guidando in avanti.

**Un cambio** parte sempre dalla definizione **base**, non dallo stato prima: ciò che deve durare si ripete.
```
{ set:  { points?, hw?, zones?, mood?, … },          // sostituisce la chiave intera; `points` con lo stesso numero di punti, o gli `u` si spostano
  add:  { walls: […], terrain: […], jumps: […], shortcuts: […], hazards: […], … },   // aggiunge voci
  drop: { walls: ['id'], shortcuts: ['id'], … },     // toglie le voci con quell'`id`
  off:  { boxes: ['id'], coins: ['id'] },            // scatole e monete si spengono (`on` le riaccende): mai aggiungere o togliere
  marks: [{ at: posizione, r?: 90, kind }],
  detour: { arrows: [freccia], barriers: [transenna] } }   // segnali della strada cambiata: vedi «Come si segnala un cambio»
```
`marks` è l'annuncio nei dieci secondi prima, sul posto e sulla mappa piccola: `kind` è `crollo` (crepe e massi), `marea` (acqua che sale), `lava` (scintille),
`cancello` (scintille gialle), `passaggio` (scintille gialle, per una strada che si apre senza un cancello), `notte`. Se il cambio è lungo se ne mettono più d'uno, uno ogni 300 unità circa. Niente scritte:
in gara nessuno le legge, e dopo il cambio parla la strada (`detour`, qui sotto).

#### Come si segnala un cambio
`detour` sta nello stato in cui la strada **è già cambiata**: durante il preavviso la pista è ancora quella di prima, quindi le frecce di quella
che arriva non si vedono. Come ogni voce di un cambio non passa allo stato dopo: al terzo giro si ripete solo ciò che serve ancora (di norma niente:
si segnala la novità). Esempio completo: `defs/neon.js`.

| Voce | Che cosa fa |
|---|---|
| `arrows: [{u, ds?, d}]` | **`d` è dove passare**, in frazione di semilarghezza: `0.5` a destra, `-0.5` a sinistra, `0` dritti. Fa due cartelli con la freccia, uno per bordo |
| … con `side: -1\|1` | un cartello solo, su quel lato. `off`: distanza dal bordo (34) |
| `arrows: [{at: [x, y, ang], dir: -1\|0\|1}]` | un cartello solo in un punto qualsiasi, per chi arriva col muso verso `ang` (radianti, come in `Track`): per l'imbocco di una strada di lato |
| `barriers: [{from, to, side: 'l'\|'r', off, h?}]` | transenna lungo la strada aperta, dove si stacca quella chiusa: è un muro della strada come quelli di `walls`, con la trama a strisce e le lampade |
| `barriers: [{pts: [posizione, posizione], h?}]` | transenna di traverso su una strada morta: un muro libero, che su strada e scorciatoie aperte non si costruisce |

**Da sé, senza dichiararli.** Un salto con `cover` che al primo giro non c'era ha paletti a strisce ai due lati, un nastro a terra e spruzzi (o polvere, sul vuoto):
la sua rampa coprirebbe il buco, e da lontano si vedrebbe solo un invito a salirci. E un cartello giallo di curva tace se, da 150 unità prima a 300 dopo una freccia,
direbbe il contrario.

**Quanti cartelli e dove.** Uno per ogni punto in cui bisogna scegliere, e a terra niente: le uniche frecce sulla strada sono quelle dipinte, le spinte (arancio)
e i galloni blu delle rampe, che dove si apre l'aliante portano anche due ali bianche. Se si apre una strada di lato va **sulla punta** dove l'imbocco si stacca (`at`), nel vuoto o nell'erba tra le due strade e non più in là: chi segue la freccia gira lì. Se c'è un
buco o una pozza da scansare va accanto, dal lato chiuso (`side`), con la freccia verso quello libero. Due cartelli ai bordi servono solo dove è tutta la strada a
spostarsi. Un cartello si legge da 700 unità in giù e deve vedersi un secondo prima del cambio; dove una transenna in vista dice già tutto, il cartello non serve.

**La veste** la sceglie il tema (`DRESS` in `client/art/detour.js`): assi di legno (prato, spiaggia, bosco, laguna), legno con la neve (ghiaccio), lamiera blu (fabbrica,
scalo, crinale), pietra incisa (rovine, vulcano), insegna al neon (neon, stelle). La freccia ha sempre la stessa forma, e con la luce di tramonto, brace o notte la
vernice resta accesa come sotto i fari.

**Quando la transenna.** Solo dove la strada è chiusa davvero. Un buco che si salta non è chiuso: lì va il cartello verso il lato buono. Per vestire un
muro che c'è già si dà lo stesso `off` (vince l'ultimo a pari distanza): cambia solo qualche cella ai due capi. Un `off` più piccolo stringe la strada, e allora si
rifanno `track-lab` e `return-driver`. La trama `roadblock` non si usa per altro.

**Controlli** (`tools/track-checks.mjs`): transenna senza muro, cartello piantato sulla strada, primo punto cambiato o buco nuovo che nessun segnale annuncia
(cartello o transenna sullo schermo tra 900 e 250 unità prima) sono difetti; freccia che porta sul salto è un'osservazione di `track-lab`. Il primo punto cambiato conta anche le scorciatoie che si chiudono.

**Fotografare un punto** (server: `node tools/static.mjs 4300`):
```
node tools/shot.mjs "http://127.0.0.1:4300/test/hud/demo.html?r=1&p=neon&stato=3&u=15.72&guarda=400" foto.png "eval:new Promise((r) => { const f = () => (window.pronto ? r(1) : setTimeout(f, 50)); f(); })"
```
`u` = punto della definizione (o `s0` = unità dal traguardo), `guarda` = unità prima di lì (300), `corsa` = secondi di guida prima dello scatto (0.4),
`davanti` = kart davanti (3), `s=due|quarti` schermo diviso, `calmo=1`, `specchio=1`, `luce=notte|tramonto|brace|giorno`. Si guarda almeno da 600, 400 e 200 unità.

**Regole**, controllate per ogni pista da `test/track/stati.test.js` e dallo strumento:
- partenza, traguardo, primo 6% e ultimo 5% di giro uguali nei tre stati; anello sempre chiuso, tratti diversi ad almeno 40 unità;
- i cambi stanno di norma **tra il 6% e il 50% del giro**. Quando il primo comincia il giro 3 il 90% dei bot è entro il 48% di giro dietro
  di lui (al giro 2 entro il 29%): lì non c'è nessuno. Oltre è permesso, ma lo strumento lo segnala e conta i kart sollevati;
- niente scatole o monete accese dove non si arriva: si danno un `id` alla fila e la si spegne;
- vuoto e acqua profonda (`VOID`, `WATER`) mai nella stessa pista, contando tutti gli stati;
- chi ricompare davanti a un salto e tiene solo l'acceleratore deve passare, da ogni posto e a ogni cilindrata;
- niente `Math.random`, `Date` o altro che non sia uguale su ogni computer.

**Come si lavora.** `node tools/track-lab.mjs <id>` in meno di dieci secondi dice lunghezza, che cosa cambia e dove, tempi per classe, cadute coi punti, dove si arriva alla terza scintilla, scorciatoie,
preavvisi, kart sollevati, bot bloccati, e finisce con BUONA o NON BUONA (uscita 1). `--semi=60` per i numeri definitivi (mezzo minuto).
`node tools/render-tracks.mjs <id> --stato=2` la disegna dall'alto (`--prove`: anche lettere, casse, cristalli e ciò che ci sta attorno). A schermo, senza giocare:
`node tools/static.mjs 4300` e `/test/hud/demo.html?p=<id>&r=1&s=preavviso&stato=2&guarda=250` (`s=cambiata` per il dopo, `guarda` = unità prima del segno).

### `Track` e funzioni (`shared/track/index.js`)
- `getTrack(id, {mirror=false, state=1}) → Track`, in cache per id, specchio e stato. `trackStates(id, {mirror}) → [Track, Track, Track]`
  (la stessa tre volte se non cambia). `trackPreview(id, {state=1})`.
- Campi nuovi: `state` (1..3), `lapUnit` (la `length` dello stato 1, uguale nei tre), `mood` (`'giorno'|'tramonto'|'brace'|'notte'|null`),
  `marks: [{x,y,r,kind}]` = ciò che cambierà **passando allo stato dopo** (vuoto nell'ultimo), `shortcuts[].id` e `.surf`,
  `detour: {arrows: [{x, y, ang, s, d, dir, panels: [[x, y]…]}], barriers: [{pts}], holes: [{edges: [[[x, y]…], [[x, y]…]]}]}` = i segnali di **questo** stato (`shared/track/detour.js`),
  `gaps[].d0/.d1` (parte di strada presa dal salto), `boxes[].off`, `coins[].off`.
- `buildStates(def, meta?) → [Track×3]` senza cache, per prove e strumenti. `respawnAt(s, x, y, slot, fast)`: `slot` = indice del kart, ognuno ha il suo posto
  (tre corsie per quattro file), così due kart non ricompaiono mai sovrapposti; con `fast` (dai 200cc) si evita di ripartire
  sopra una freccia turbo, salvo dove solo da lì il salto si passa tenendo il gas.
- `buildTrack` resta pura: riceve la definizione già composta da `stateDef(def, n)` (`shared/track/states.js`).

### In gara (`shared/sim/track-state.js`)
`initTrackState(race)`, `stepTrackState(race)` (ultima cosa prima della verifica di fine gara), `setTrackState(race, n)`.
```
race.states: [Track×3]      non è stato mutabile (va in NOT_STATE)
race.trackState: 1..3       stato mutabile, nelle istantanee
race.stateWarn: tick        >0 durante il preavviso: tick stimati al cambio; 0 altrimenti
race.track                  sempre race.states[race.trackState - 1]
```
- **Quando:** lo stato è `min(3, giro più alto tra i kart)`. Non torna mai indietro. Una gara di un giro resta allo stato 1. Vale solo in
  `MODE.RACE` e `MODE.TRIAL`.
- **Preavviso:** quando al primo mancano meno di `STATE_WARN` tick di strada al ritmo tenuto fin lì, più l'8% perché a fine giro si corre più della media. `stateWarn` non risale mai. Evento
  `trackWarn {state}` una volta sola; `trackChange {state}` al cambio. Entrambi con `k: -1`.
- **Al cambio**, per ogni kart: `seg` e `s` si ricalcolano sulla pista nuova; `safeS` si riporta cercando sulla pista nuova il punto dov'era;
  `lap` resta; `cp` resta, salvo che il ricalcolo da solo abbia spostato di settore un kart in regola (`!k.lost`): allora segue il settore
  nuovo, mai oltre il traguardo. Il bot lascia la scorciatoia (`ai.rail = 0`, `ai.cut = -1`, `ai.i = k.seg`).
- **Nessuno intrappolato:** chi è a terra dove prima c'era strada o scorciatoia e ora c'è muro, vuoto, acqua o niente strada torna in pista con
  `dropRespawn(race, k, {lift: true, free: true})`: nessuna moneta persa, nessun evento `fall`. Chi è in volo prosegue; per 2 s dal cambio (`GRACE`) una caduta
  non costa monete.
- **Rete di sicurezza** (`astray` in `progress.js`, fuori dai cambi): chi resta quattro secondi a terra con un muro tra sé e la strada torna in pista allo stesso
  modo, all'altezza raggiunta. Non vale su un prato aperto, in una scorciatoia, né per chi si sta già avvicinando alla strada.
  Fuori dal corridoio si arriva solo in volo, sopra acqua o vuoto: lì i quattro secondi contano anche in aria e il muro in mezzo non serve. Chi plana
  sul vuoto fuori dal corridoio perde quota in fretta (`STRAY_SINK` in `kart.js`), così non salta un pezzo di pista.
- **Oggetti:** le entità che seguono il percorso ricalcolano il loro campione; quelle rimaste in un muro o nel vuoto spariscono (`entityGone`).
- **Progresso:** `k.prog = (giro - 1 + s / track.length) × track.lapUnit`, monotono; al cambio si ricalcola per tutti. Distacchi, classifica e fantasma usano solo `prog`, mai
  `s` di stati diversi.
- **Cache per pista:** ogni cosa calcolata da una pista sta in una `WeakMap` con chiave `Track` (`courseOf`, che ne ha una a parte per i 200cc, `shortcuts`, solidi). `initTrackState`
  le prepara tutte per i tre stati, così il cambio non costa un fotogramma.

### Chi legge lo stato
| Chi | Come |
|---|---|
| Simulazione, bot, oggetti | `race.track` a ogni tick; vietato tenerlo in una variabile tra un tick e l'altro |
| Sessioni | `session.track` è un getter su `race.track`; `session.states = race.states`; `Frame` ha `trackState` e `stateWarn` |
| Disegno | `renderer.loadTrack(track, art, {states})` prepara tutto; `render` nota da sé che `frame.trackState` è cambiato e applica la differenza; coi `marks` disegna crepe, polvere e tremolio mentre `stateWarn > 0`, e con `detour` cartelli, lampade e paletti (`art.detour(theme)`): seguono la pista mostrata, quindi in LAN e in moviola non serve altro; da dietro i cartelli sono vuoti; con `setCalm` le lampade restano accese. `loadTrack` senza `states` funziona come prima |
| Suolo | `bakeGround(track, ground, {states}) → baked` disegna uno stato con la tavolozza comune ai tre; `bakeStates(states, ground, pause) → baked` con `baked.patches: Map(Track → Map(tessera → pixel di ogni livello))`, stato 1 compreso. `createSwitch(baked)` → `to(track, vicino)` e `step(n)`: poche tessere a fotogramma, dalle più vicine; durante il passaggio le sgommate stanno ferme |
| Mappa piccola | una mappa per `Track` (cache per oggetto); durante il preavviso i `marks` lampeggiano, dopo il cambio il tratto nuovo resta evidenziato 3 s |
| HUD e suoni | `trackWarn` e `trackChange`: `sfx('preavviso')`, `sfx('cambio')`, niente scritte. `hud.reset(track, session)` |
| Rete | un byte in `writeHead` (stato) e `stateWarn`; il client aggiorna `race.trackState` appena arriva l'istantanea, prima della correzione, e non sposta nessuno: posizioni, giri e `cp` arrivano già giusti dal server. Il server resta l'unico a decidere |
| Fantasma | nulla di nuovo: è una posizione nel tempo, e nella prova a tempo il primo è chi guida |
| Specchio | `mirrorTrack` di ciascuno stato, `marks` e `detour` compresi |
| Anteprime e caricamento | stato 1 |

Temi nuovi e voci ammesse. Grafica, musica (`SONGS` ha una chiave per tema) e pista usano questi nomi:

| Tema | Scenario | Ostacolo (`hazards.kind`) |
|---|---|---|
| `rovine` | capitello, statua, anfora, braciere, rampicante, isolotto (sospeso, solo sul vuoto) | `masso`: rotola lungo un percorso |
| `laguna` | faro, lampara, boa, canne, pontile, relitto (arco: la strada ci passa sotto, scala 1,55 per circa 130 di mezza larghezza) | `medusa`: avanti e indietro, sospesa |
| `scalo` | vagone, segnale, respingente, gru, balla | `carrellino`: percorso su binario |
| `crinale` | abete, baita, funivia, bandierina, spuntone | `slitta`: scende lungo un percorso |

Parete per i cancelli che deviano, in tutti i temi: `tex: 'gate'` (galloni gialli che puntano nel verso dei `pts`: per i muri lungo la strada, avanti).

## 10. Regole di gara aggiuntive: `shared/sim/rules/`
`config.rules` dice che cosa si gioca oltre alla gara; assente = gara normale.
```
rules = { knockout?: true,                         // eliminazione
          teams?: true,                            // battaglia a squadre: player.team 0|1
          letters?: true, crates?: true,           // gettone, reliquia
          crystals?: { seconds },                  // con MODE.CRYSTALS
          duel?: { rival, level: 1|2 },            // uno contro uno; 2 = rivincita
          roam?: { land, at?, shut? },                         // con MODE.ROAM
          school?: true }                                      // le lezioni, sezione 22
```
`rules/index.js` → `initRules(race)`, `stepRules(race)`, `rulesOver(race) → bool|null` (null = decide la gara), `rulesRank(race) → [idx]|null`.
Ogni regola è un file che esporta `init(race) → stato`, `place(race)` (ciò che mette in pista quando gli oggetti sono pronti: `placeRules`, dopo `initItems`), `step(race)`, `over(race) → bool|null`, `rank(race) → [idx]|null`, tutte facoltative, e ha una riga nella tabella `RULES` di `index.js`. Il suo stato sta in `race.rule` (dati semplici, uno solo per gara), quindi
finisce da sé in `snapshot()`. In LAN viaggiano solo eliminazione e squadre: il codificatore scrive i loro campi, non `race.rule` intero.
- **Eliminazione** (`knockout.js`): a ogni giro escono gli ultimi `KNOCKOUT_PER_LAP` a tagliare il traguardo, cioè chi è ancora per strada quando passa l'ultimo che si salva (`lastSafe(race)`), mai scendendo sotto uno; i giri sono quanti
  ne servono, e la pista resta allo stato 3 dopo il terzo. `k.out = true`, `k.outRound`. Evento `eliminated {k, round}`. `race.rule = {round, cut:[idx]}`:
  `cut` sono quelli sotto la riga adesso (`cutOf(race)` li ricava dai kart: è ciò che legge l'HUD, anche in LAN). La classifica è l'ordine inverso
  d'uscita. Con `config.endAlone` (LAN) la gara si chiude 12 secondi dopo che è uscita l'ultima persona. Una regola può avere anche
  `shape(config) → config`, applicata prima che la gara nasca: qui decide i giri (`knockoutLaps(n)`).
  Chi è fuori guarda la regia: `client/game/director.js` → `createDirector() → {idx, shot, update(race, dt), turn(race, dir), reset()}`, che segue il duello più
  combattuto (`duels(race)`) o quello scelto a mano. Da soli e sullo stesso schermo, usciti tutti, `session.hurry = true` porta la gara fino in fondo di corsa.
  Le viste di chi guarda un altro hanno `guest: true`. `client/game/people.js` → `peopleColors(players) → Map(idx → colore)`: le persone in classifica e sulla mappa.
- **Squadre** (`teams.js`): niente colpi tra compagni (`mates(race, a, b)` in `shared/sim/teams.js`); `race.rule = {score:[a,b]}`; vince la squadra, poi si ordina per punti personali.
  Vince chi ha più punti quando scade il tempo o quando resta in piedi una squadra sola, anche se è quella ferma. Le squadre sono `TEAMS`: 0 Sole, cerchio; 1 Luna, rombo. Un colore non
  compare mai senza il suo simbolo (`teamMark` in `client/ui/hud/teams.js`). `shape` dà a tutti il colore della squadra e toglie pittura e livrea: solo nella gara, non nei dati di chi corre.
  Chi forma le squadre: `shared/net/teams.js` → `dealTeams(people, bots)` (rispetta le scelte, i bot pareggiano numero e bravura) e `snakeTeams(classifica)` (la battaglia della Serata).
- **Lezioni** (`school.js`): vedi la sezione 22.
- **Lettere** (`letters.js`): `track.letters: [{x,y,ch}]`, tre, uguali nei tre stati. `race.rule = {got:[bool×3]}`. Evento `letter {k, ch, n}`.
- **Casse** (`crates.js`): `track.crates: [{x,y,s}]` con `s` 1, 2 o 3. `race.rule = {broken:[bool], stop, frozen, bonus}`; `stop`: tick
  che il cronometro resta ancora fermo, `frozen`: quanti ne ha già tolti, `bonus`: quelli tolti da tutte le casse rotte. Il tempo della prova lo dice `relicClock(race, kart)`. Evento `crate {k, s, left, crate}`. Si corre in `MODE.RACE`, da soli, senza oggetti:
  così non è una prova a tempo e non tocca record e fantasmi.
- **Cristalli** (`crystals.js`): `track.crystals: [{x, y, z?}]`, 20, solo nelle arene. `race.rule = {got:[bool], left, gifts:[tick in cui la scatola torna | 0]}`. Evento `crystal {k, left, crystal}`;
  `timeLeft` come in battaglia. Con `z` il cristallo sta in aria: si prende solo in volo e all'altezza giusta (13 di scarto), mai da chi è sbalzato da uno scoppio; gli altri solo da terra.
  `rampTo(track, p)` (`shared/track/arena.js`) dice da che rampa ci si arriva: la usano il disegno, le prove e i guidatori simulati.
  Attorno ci sono, solo in questa prova e sempre negli stessi posti: `track.tnt` e `track.unstable: [{x, y}]`, casse ferme che nascono come entità `cassa` (l'oggetto Cassa TNT di sempre)
  e `instabile` (scoppia appena toccata, raggio `BLAST.instabile`); saltate non tornano. `track.gifts: [{x, y, item}]`, scatole che danno sempre `peperone` o `bomba`
  e tornano dopo 3 secondi; a mani piene restano lì. La bomba che tocca una cassa, o cade lì in mezzo con chi l'ha lanciata lontano, scoppia subito.
  Finita la prova la cassa in testa e le bombe già lanciate spariscono e niente scoppia più addosso a nessuno (`isParked`). `config.items` resta `false`: le scatole della battaglia non ci sono.
  In battaglia nessuno legge questi campi. `test/track/prove.test.js` controlla distanze da partenze e rientri veri (dove si torna cadendo), quote, il turbo per la rampa larga della darsena, e che i venti cristalli si prendano anche senza oggetti a ogni cilindrata.
  `tools/crystal-driver.mjs` è la persona simulata, che prende una scatola solo se le serve più della strada che costa: `runCrystals({track, cc, skill, seed, seconds, route, quick, barren})`; `bestRoute(id, cc)` è il giro di chi conosce il posto, trovato provando i migliori alla guida.
- Lettere, casse e cristalli li prendono solo le persone, passandoci sopra e non in volo, cristalli in aria a parte (`pickup.js`).
- **Duello** (`duel.js` e un file per rivale in `duel/`): vedi la sezione 14.
- **Come si vedono:** `client/render/trials.js` → `trialProps(race) → [{x, y, i, sprite, r, float, z?, arc?}]` (ciò che resta da prendere; `arc`: i puntini dalla rampa), `trialGifts(race)`, `trialHazards(race)` e `trialSprites(rules)`; gli sprite stanno in
  `client/art/trials.js` (`cassa_1..3`, `lettera_T|P|K`, `cristallo`, `cristallo_alto`, `puntino`). Nel HUD `client/ui/hud/trials.js`: `trialOn(race)`, `trialClock(race, kart)`, `trialCard(race, kart, clock)`, che dà anche
  titolo e righe alla tabella dei risultati. `renderer.loadTrack(track, art, {states, rules})` prepara gli sprite della prova durante il caricamento.
- `letters` (tre, nell'ordine T P K), `crates` (con `s`) e `crystals` si scrivono nelle definizioni con le posizioni solite, `{u, d}` o `{at: [x, y]}`; nelle arene `[x, y]`, coi cristalli in aria `[x, y, quota]`, `tnt` e `unstable` `[x, y]`, `gifts` `[x, y, oggetto]`. Valgono quelle
  dello stato 1 anche dove poi la strada si sposta: `test/track/prove.test.js` controlla che si prendano in ogni stato.

Ordine nel passo: `stepItems`, `stepRules`, `#progress`, `stepTrackState`, fine gara.

**Dopo la bandiera** chi taglia il traguardo non cambia classifica né punti, ma il suo tempo si conserva: `k.lateTick` ed evento
`lateFinish {k, time}`. Serve al fotofinish, alla targhetta per un pelo e alla tabella d'arrivo. Una persona fuori tempo la porta al traguardo il computer.
`shared/sim/arrival.js` legge l'ordine d'arrivo vero, uguale ovunque: `arrivalOrder(race) → [idx]` (chi c'era alla bandiera, poi `lateTick`, poi chi è in pista com'è adesso),
`stillOut(race) → [kart]`, `trickling(race)`: falso in battaglia, prova a tempo ed eliminazione, dove l'ordine resta quello di `standings()`.

## 11. Esito di una gara: `shared/progress/`
Un solo oggetto, prodotto in un solo modo, da cui dipendono monete, statistiche, imprese, shiny, medaglie e campagna.
`tally.js` → `createTally(race) → { step(), outcome({id, kind, skill, context, people, table}) → Outcome }`. `people`: `[{idx, seat, account, name}]`; `table`: classifica finale della coppa, `{id: {place, points}}`. `step()` si chiama **dopo ogni `race.step()`** (legge `race.events`):
in locale lo fa `local-session.js`, in LAN `server/match.js`. Nessun altro conta eventi per dare premi.
```
Outcome = {
  v: 1, id,                          // id unico della gara: chi incassa due volte lo stesso id riceve zero
  kind: 'solo'|'schermo'|'lan', mode, rules (config.rules|null), trackId, cc, mirror, laps, items: bool, skill: 'facile'|'normale'|'difficile'|null,
  ticks, complete: bool,             // complete: arrivata alla fine, non abbandonata
  context: null | { event }                                      // prova del Giro
                | { event, cup: {id, cls, race: 1..4, last: bool} },   // nelle coppe di gemme
  rows: [{                           // in ordine d'arrivo
    idx, id, name, account: codice|null, tag: impronta|null (`hashCode(code)` di `shared/hash.js`, per gli scontri diretti), char, body, bot, team, seat (giocatore locale o -1),
    rank, finished, ticks|null, late|null (tick dopo la bandiera), laps: [tick], out: giro d'uscita|null, score,
    drove: 0..1,                     // parte della gara guidata dalla persona
    coins,                           // raccolte in tutto, anche se poi perse; moneta-oggetto compresa
    hitsTaken, hitsBy: {idx: n}, itemsUsed, drifts: [n1,n2,n3], falls, rankLastLap, worstRank,
    letters: 0..3, crates: {broken, all, ticks}|null, crystals: n|null,
    cup: {place, points}|null }],      // posto e punti finali di ciascuno, solo all'ultima gara di una coppa
}
```
Chi legge, tutte funzioni pure: `coins.js` → `raceCoins(outcome, idx) → {picked, place, total}`, `dues(account) → {chiave: monete}`, `settle(account) → {wallet, paid: [{id, n}]}`;
`stats.js` → `addToStats(stats, outcome, idx) → stats`; `feats.js` → `newFeats(account, outcome, idx) → [id]`;
`shiny.js` → `shinyTile(outcome, idx) → {char, trackId}|null`; `medals.js` → `medalFor(trackId, ticks) → 0..4`.
- Una persona è un avversario Difficile se `drove ≥ 0.6` (`DROVE_MIN`) e ha finito. Sotto quella quota ha guidato il computer: la gara non le si registra (`drove(row)`).
- `worstRank` conta dal primo giro finito in poi, perché al via la posizione la decide la griglia. `rankLastLap` è la posizione all'inizio dell'ultimo giro (null con un giro solo).
- `shiny.js` → anche `SHINY_TRACKS` e `shinyWorth({mode, rules, trackId, cc, laps, people, bots, skill}) → bool`: se una gara preparata così può dare una casella, per dirlo prima del via; `cups.js` → `trophyOf(place, points, races)`, `betterTrophy(nuovo, vecchio)`.
- `raceCoins`: nessun giro finito = zero; meno di `COIN_PAY.laps` giri = tetto e premio in proporzione, più giri = come tre; prova a tempo e
  reliquia = pista vuota; battaglia e cristalli = come una gara di tre giri se durano almeno 90 s, altrimenti in proporzione.
- `dues` ricava dallo stato dell'account tutto ciò che si paga una volta sola: `coppa:<coppa>:<classe>`, `trofeo:<pista>`, `gettone:<pista o terra>`, `reliquia:<pista>`,
  `gemma:<colore>`. `settle` paga la differenza con `wallet.paid`. Chi fa vincere una di queste cose scrive solo il proprio stato (`trophies`, `giro`): alle monete pensa l'ultimo passo.
- `tools/monete.mjs` misura quanto rende una gara su ogni pista. Si rilancia quando cambiano le monete di una pista, `COIN_PAY` o i prezzi.

`client/game/rewards.js` → `applyOutcome(save, outcome) → [{account, seat, items: [Reward]}]`: **unico punto che scrive premi**. Per ogni riga con un account
di questo computer aggiorna una volta sola portafoglio, statistiche, caselle, imprese, medaglie e Giro, poi salva.
Ogni premio è un passo in `STEPS`: `(account, outcome, row) → {change, items}|null`, puro; chi ne aggiunge uno scrive il suo passo e basta, prima di `coins`, che resta l'ultimo. Un ospite riceve la
lista ma non resta nulla. La campagna è il passo `campaign`, che sta in `client/game/own.js` con `cleanGiro` e `giroWords`: è ciò che cambia da un gioco all'altro. Oggi ci sono statistiche, caselle shiny, trofei di coppa (`{kind:'coppa', id:'saetta:150', n: posto, total: stelle}`; in LAN niente trofei)
e monete: `{kind:'monete', id:'gara', n, total: quante ne ha adesso, picked, place}` e una voce per ogni premio una tantum, con la sua chiave come `id`.
`client/ui/receipt.js` le racconta in fondo ai risultati: un tipo nuovo di premio aggiunge la sua frase in `WORDS`. Le monete stanno in una voce sola: la somma di tutto ciò che è entrato con quella gara, da dove
viene e il portamonete di adesso. Come si chiama un premio una tantum («per il trofeo») lo dice ogni gioco in `client/ui/coins-own.js`, per tipo di chiave; uno senza nome conta lo stesso ed è «di premio». Il
trofeo di coppa appena vinto (`cupPay`) resta fuori da somma e totale: lo paga davanti a tutti il podio, che viene dopo e mostra il totale finale (`flow.cupPays`, per posto a sedere).
In locale lo chiama `race-screen.js` con ciò che dice `job.close(out)`; in LAN la lobby quando arriva `outcome`. Da lì `session.earned = {outcome, rewards}`.
`Reward = {kind: 'monete'|'coppa'|'impresa'|'shiny'|'medaglia'|'trofeo'|'reliquia'|'gettone'|'gemma'|'chiave'|'kart'|'articolo'|'titolo', id, n, total}`.
La schermata dei risultati mostra questa lista e non ricalcola nulla.
`collectResults` resta per la tabella d'arrivo; ha in più `outcome` e `rewards`.

**Tabella viva.** `refreshResults(data) → [righe appena arrivate]` (`client/ui/results.js`) aggiorna le stesse righe a gara chiusa: `ticks`, `pos`, `points` e `racing` (deve ancora
arrivare). La colonna dei tempi è sempre crescente e chi era arrivato alla bandiera non si muove. L'esito invece legge `standings()`, fermo alla bandiera: monete, statistiche e
premi non dipendono da chi arriva dopo, e si scrivono una volta sola, all'apertura della tabella.
- **Coppe:** i punti si sommano quando si preme Avanti, con l'ordine della tabella in quel momento (`cup.addResults(finishers(out))` nel pulsante, non in `close`); `cup.closing(ids)`
  dà all'esito gara, coppa e classifica finale senza sommare. All'ultima gara il trofeo dipende dagli arrivi: finché è in bilico (`job.pending(out)`, di solito
  `cup.undecided(finishers(out), racingIds(out))`) l'esito aspetta, al più fino ad Avanti (la tabella si ferma, si leggono i premi e si prosegue), così il podio e il premio dicono la stessa cosa. `actions` può quindi leggere `out.rewards` e
  `out.outcome` subito solo se il lavoro non ha `pending`; altrimenti li legge nel pulsante.
- **In LAN** decide il server: sezione 17.

## 12. Salvataggio e account: `client/game/save.js`, `client/game/account.js`
Tutto ciò che riguarda i progressi si legge e si scrive da `save`. Nessun altro file tocca `localStorage`. È il punto a cui un giorno si
aggancia un server facoltativo: per questo ogni scrittura di progressi passa da `save.update(code, fn)`.

Chiave nuova `<gioco>:v2`; la vecchia `<gioco>:v1` si legge una volta per creare il primo account e **non si tocca più**.
```
{ v: 2,
  machine: { options, books: { [generazione]: records }, places: [codice|null ×4], last: codice, extra: {} },   // extra: save.get/set, del computer
  accounts: [Account] }                       // 1..MAX_ACCOUNTS
Account = {
  v: 1, code, name, char,                     // code: 16 caratteri [a-z0-9] da getRandomValues, o da Math.random se manca
  profile: { picks:[{char, body, ...look}], cc, cup, trackId, arenaId, bots, skill, items, laps, battleBots },
  trophies: { 'coppa:classe': {rank, stars, points} }, medals: { trackId: 1..4 },
  wallet: { coins, earned, paid: { chiave: monete } },     // paid: premi una tantum già pagati ('coppa:saetta:150', 'trofeo:neon')
  garage: { owned: [id], rarity: { char: 0..4 }, looks: { char: Look } },
  shiny: { char: [trackId] }, feats: { id: true }, title: id|'', stats: Stats, giro: Giro|null,
  seen: [id] }                                // ultimi 32 Outcome incassati
```
- `save.options`, `save.profile`, `save.record`, `addTime`, `trophy`, `addTrophy`, `ghost`, `setGhost`, `get`, `set` **restano come sono**: `profile` e i trofei
  puntano all'account attivo. Nuovi: `save.accounts`, `save.active`, `save.use(code)` (siede anche al primo posto), `save.rename(code, name)`, `save.create({name, char}) → code|null`, `save.remove(code)`
  (mai l'ultimo), `save.account(code)`, `save.update(code, fn)`, `save.placeAt(n)` e `save.setPlace(n, code|null)` (posti dello schermo diviso,
  null = Ospite), `save.exportAccount(code) → testo`, `save.readAccount(testo) → {account, clash: Account|null}|{error: frase}`, `save.putAccount(account)`, `save.pickAt(n)` (pilota e kart del posto; nel flusso si usa `flow.pick(n)`), `save.riderAt(n)` (lo stesso col vestito; nel flusso `flow.rider(n)`: è ciò che corre e che si disegna), `save.arrears` (monete arretrate appena pagate), `save.books`, `save.timeBy(tempo) → nome`.
- **`update(code, fn)`:** `fn(account)` restituisce le parti cambiate (o cambia sul posto). Prima rilegge ciò che può aver scritto un'altra scheda: non si tiene da parte
  un pezzo di account tra una chiamata e l'altra.
- **File:** `account.js` (forma, pulizia, file esportato), `save.js` (localStorage), `own.js` (ciò che il salvataggio chiede al gioco: `DEFAULT_PICKS`, `lookFor(account|null, char)`, `adoptLooks(garage, picks)`; la parte propria è in `picks-own.js`, sezione «File propri»),
  `files.js` (scarica e apre un file), `rewards.js`. Un salvataggio v2 illeggibile finisce in `<gioco>:v2:rovinato` e si riparte dalla riserva v1.
- **Nomi:** finché nessuno lo cambia un account si chiama «Giocatore N» (`isNamed`); in LAN la prima volta si chiede, e il nome scritto lì è quello dell'account.
- **Ospite:** `account(null)` è una copia temporanea con i valori iniziali; ciò che guadagna si mostra e si perde uscendo.
- **Record:** `books` tiene una voce per ogni generazione di guida (`DRIVING`), senza mai cancellarne; i vecchi `records` e `oldRecords` diventano le
  generazioni 2 e 1. Chi cambia guida alza `DRIVING` e non fa altro: il resto dell'archivio resta. Ogni tempo ha `by: {code, name}`. I fantasmi restano sotto il prefisso della loro generazione.
- **Esportazione:** `{app: GAME, v: 1, account, sum}`; `sum` è un controllo d'integrità, non una difesa. Testo oltre 200 kB, versione o gioco diversi, o campi
  fuori misura: rifiutato con un messaggio. Ogni lettura passa da `cleanAccount`, che non lancia mai e scarta ciò che non torna.
  **I campi che non conosce restano** (nell'account, in `profile`, `wallet`, `garage` e nel Giro), entro i limiti di `plain`: li ha scritti una versione più nuova, e riaprire il salvataggio con questa non li deve perdere.
- **Primo avvio:** aprendo il salvataggio `payArrears` paga ciò che è già stato vinto e il menu lo annuncia una volta; gli articoli d'aspetto in uso nei `picks` entrano in
  `garage.owned` e sul pilota che li portava (`adoptLooks`).

## 13. Aspetto: `shared/look.js`
Un solo elenco di campi, usato da salvataggio, stanza LAN, roster, kart, codificatore e grafica:
```
Look = { paint: ''|id, livery: ''|id, charm: ''|id, horn: ''|id, party: ''|id, rarity: 0..4, shiny: bool, ...campi propri del gioco (hat, eyes) }
```
I campi e i loro valori stanno in `LOOK_FIELDS` (constants.js, vuoto dove l'aspetto non si sceglie). `LOOK_KEYS`, `plainLook(campo)`, `cleanLook(v) → Look` (valori sconosciuti → predefiniti).
I campi stanno **piatti** su `player` e su `kart`, come `char` e `body`. Non toccano mai fisica, urti o classifica. Il codificatore li salta (arrivano con la
configurazione). `art.kart(char, body, color, look)` e `art.portrait(char, size, look)`: la chiave della cache comprende solo i campi che cambiano il disegno.
In LAN il server fa `cleanLook`, ma non sa che cosa uno possiede: l'aspetto si dichiara, e vale solo come vanto. Fanno eccezione le tinte che danno l'Avventura vinta per intero o le dodici reliquie: `earnedLook(look, card)` le lascia
solo a chi ha una scheda che le giustifica, e senza scheda il kart torna alla tinta di serie.

`horn` vuoto è il clacson di serie; il suono lo sceglie `hornSound(horn, char)` in `sfx-defs.js`. Il clacson suona quando una persona preme il pulsante degli oggetti a mani vuote: evento `honk {k}`, senza effetti sulla gara.
`party` cambia i coriandoli dell'arrivo e del podio.

## 14. Duelli e rivali: `shared/sim/duel/`
Il motore (`index.js`) è comune; chi sono i rivali sta in `RIVALS` (constants.js), che cosa fanno in `cast.js`: `CAST = { id: voce }`.
```
voce = { front, back, weak?, drive?, haste?,       // fuori dai duelli: mosse rade, ogni `every` tick
  duel: { top, chase, wear?,                      // tabelle [[bravura, valore], …]: andatura e quanto recupera; quanto perde a ogni serie schivata
    moves, gap, rest, tired: {t, pace},           // la serie: quante mosse, attesa tra l'una e l'altra, pausa, e il fiato corto
    tough?: {stun, guard}, haste?, front, back, weak?, drive? },
  rematch?: stessa forma di duel }                // rivincita (`level: 2`); se manca vale duel
mossa = { every?, reach?, time?, wind?(race,k,foe), start?(…), run?(…), end?(race,k), big?: mossa }
haste(race,k) → moltiplicatore delle attese; weak(race,k) → bool; drive(race,k,input)
k.duel = { id, solo, base, level, move: ''|'front'|'back', big, turn, landed, restT, judgeT, cueT, cue, runT, foe, next, aim, weakT, weak, pace, size, push, hold, fury, cap, struck: {kart: {colpo: n}} }    // dati semplici, nelle istantanee
```
- `config.rules.duel = { rival, level, push?, hold?, fury? }` accende il duello: il rivale è il pilota con `player.rival` e non prende oggetti. `push`: quanto va più forte (o più piano)
  di come dice la sua tabella, in parti di andatura; se è positivo recupera anche di più e supera il tetto, se è negativo recupera meno, fino a niente. `hold`: all'ultimo giro, quante unità in più di vantaggio si prende prima di aspettare.
  `fury`: di quanto si accorciano le attese tra una mossa e l'altra e le pause (negativo: si allungano), anche dopo una mossa interrotta; la pausa non scende mai sotto `JUDGE`; da 0,2 le serie hanno una mossa in più. Il preavviso non cambia.
- **Serie:** `moves` mosse a intervalli fissi, l'ultima nella versione `big`, poi la pausa `rest`. Dopo `JUDGE` tick (1,2 s), quando anche l'ultima è arrivata, se sono state schivate tutte resta senza fiato (`tired`) e non riparte prima di averlo ripreso: è il
  momento di passarlo, e per il resto della gara va più piano di `wear`. Una mossa partita su chi è in tregua non conta come schivata.
  Intervalli e pause si allungano coi meno bravi, ancora di più a ogni colpo che hanno preso. Se dove arriva il colpo la strada è troppo stretta per scansarsi (`roomy` in `steer.js`) la mossa aspetta.
- **Elastico** (`tether`): davanti di oltre 360 unità rallenta, fino a metà andatura a 1060: resta dove le sue mosse contano. Dietro recupera fino a `chase`; in un duello il tetto
  dell'andatura è `cap`, di solito 1,25 (`kartMaxSpeed`), altrove 1,12. Non recupera durante la pausa, né finché è senza fiato (`winded`), né da quando il primo è negli ultimi `SPRINT` giri (0,4): chi è davanti lì se l'è guadagnato.
- **Tregua:** chi subisce una mossa non può essere colpito per 2,5 secondi più 2 per ogni colpo preso fin lì, a meno che non attacchi lui (`spendTruce`). Con `tough` è il rivale a riprendersi prima da un oggetto e a non fermarsi di nuovo
  per `guard` tick.
- `front` si usa quando è davanti, `back` quando è dietro. Preavviso di almeno 60 tick: evento `rivalCue {k, id, move}`; poi `rivalMove {k, id, move}`; a punto
  debole scoperto `rivalWeak {k, id, t}`; chi subisce una mossa che non è un oggetto `rivalHit {k, by, item}`. Colpirlo durante il preavviso gliela fa perdere.
- Le mosse di `rematch` sono diverse o più fitte, il preavviso è lo stesso.
- Fuori dai duelli un pilota con `player.rival = id` usa le mosse di base con `every` triplicato, senza serie, elastico né andatura propria.
- Entità nuove: il tipo in `ENTITY_TYPES` e il comportamento in `duel/entities.js`: `{ step?, touch(race,e,kart) → true se si consuma, danger, lying, quiet }`.
- In gara nessuna scritta dice che cosa fa il rivale né come si batte. Davanti si guarda lui: `allarme` sopra la testa per tutto il preavviso, `sudore` finché è
  `weak`, mai più piccoli di una ventina di pixel e con un filo chiaro attorno per le piste rosse e di notte. Dietro, solo per il `foe`: il suo ritratto in
  basso a sinistra, al centro o a destra (`drawRivalWarning` in `client/ui/hud/effects.js`), con gli angoli tagliati e un punto esclamativo che lo distinguono
  dal riquadro quadrato di un disco. Lampeggia per il preavviso (fermo con «meno movimento») e resta acceso finché la mossa partita, o ciò che ha
  tirato, può raggiungerlo; chi guarda indietro non lo ha.
- Client: effetti in `client/render/rival-fx.js`, scelti dal campo `fx` del rivale in `RIVALS` (`clacson`, `fuoco`, `acqua`, `stazza`), suoni `rivale_<id>` (preavviso) e `mossa_<id>`. Un lavoro di gara con
  `job.duel = { before, won, lost, advice, names }` mostra le battute sul sorvolo (`duel-talk.js`) e l'esito del duello al posto della tabella (`duel-card.js`).
  Il punto debole (`advice`) si legge solo con `data.advised`: lo apre e lo chiude il pulsante «Vuoi un consiglio?» dell'esito (un'azione con `advice: true`, che non porta altrove).

## 15. Terre da guidare: mappe e schermata
Una terra è una pista senza percorso, costruita come un'arena: `buildArena` con in più `portals`, `doors` e `spawn`. `getTrack` cerca l'id anche in `LANDS`.
```
Track di una terra = arena + { land: true, spawn: {x,y,ang}, portals: [Gate], doors: [Gate], gates: [...portals, ...doors],
                               toys: [{kind,x,y,r,scale}],                        // birilli, palle, casse: volano via e poi tornano
                               region, regions, strips, moods }                    // suolo a zone, bordo esatto delle strade, momenti del giorno
Gate = { id, kind: 'pista'|'rivale'|'cristalli'|'gemma'|'finale', events: [prova, …], track?, x, y, ang, r, stand: {x,y,ang} }   // `ang` guarda in fuori
porta = { to: idTerra, x, y, ang, r, stand }
```
Un portale di pista tiene **tre** prove (`trofeo`, `reliquia`, `gettone`), quello finale due: per questo `events` è un elenco. `stand` è dove si riparte, già a tiro della scheda.
La definizione sta in `shared/track/defs/lands.js` (`LAND_DEFS`), la costruzione in `shared/track/land.js`: `outline`, `base`/`floor` (il fuori può essere vuoto o acqua),
`roads`, `terrain`, `over`, `regions`, `portals`, `doors`, `toys`, `groves`, `scatter`, `walls`, `ramps`, `pads`, `rim` (recinto, facoltativo).
Si guida con `createRace({trackId, mode: MODE.ROAM, items: false, rules: {roam: {land, at?, shut?}}, players: [persona o due]})`: niente conto alla rovescia, bot, oggetti, giri o fine.
Un `at` che non è più terreno buono porta all'ingresso. `shut` sono gli indici in `track.gates` dei varchi chiusi. `rules/roam.js` tiene
`race.rule = {near: [indice in track.gates o -1 per kart], ring: [0..1 per kart], spent: [kart][varco], shut, brake}` ed emette:
- `ring {k, n, s}` a ogni quinto dell'anello (`s` da 0 a 4; `n` è l'indice in `track.gates`): solo un suono, che sale di una nota per volta;
- `portal {k, n}` / `door {k, n}` quando l'anello è pieno, oppure subito se si preme `item` lì vicino. Vale anche davanti a un varco chiuso, ma solo col tasto.

**L'anello.** I numeri stanno in `RING`. Si carica in 1,1 s davanti a un varco (entro il suo raggio `r`, da qualunque lato) a chi va piano: pieno fino a 85, nullo oltre
135, contro i circa 300 di chi corre. Chi ha il muso verso il centro e ci guida dentro lo carica a qualunque velocità, e lì viene trattenuto. Chi cerca di andarsene non carica
niente, nemmeno da fermo contro un muro: sterza dall'altra parte, dà gas col muso altrove, fa retromarcia, si allontana; l'anello si svuota in un terzo di secondo. Il freno con
cui ci si è fermati trattiene il kart lì davanti finché non lo si lascia; ripremuto, o sterzando, è una retromarcia.
Un varco è `spent`, cioè non tira, per chi ci riparte davanti, per chi era lì quando si è aperto e per chi ci sta davanti quando si chiama
`hush(race)` (la schermata lo fa alla fine di ogni pausa); si riaccende a 164 dal centro. Un varco spento o chiuso si apre, o dice perché no, solo col tasto.
Chi travolge un birillo produce `toy {k, toy, x, y, pow}`. Nel fotogramma `frame.props = [{sp, x, y, z?, scale?, glow?, pool?, ring?: {k, z, r, color}, …}]` aggiunge cartelloni a ciò che il renderer disegna già.
La schermata `client/ui/land.js` usa la sessione locale e il renderer come `race-screen.js`:
```
app.go('land', { land, at?: {x,y,ang},                  // giro.at, se la terra è la stessa
  rider: {id, name, char, body, …aspetto},              // chi guida
  guide: () => createGuide(giro, { isOpen, keysOf, percent }),            // richiamata a ogni ingresso e dopo un cambio di cilindrata: legge il Giro com'è adesso
  start(prova),                                         // si parte: la posizione è già stata ricordata, davanti al portale di quella prova
  remember({land,x,y,ang}), setCc(cc), change(), exit() })      // `at` e `cc` da scrivere nel Giro; cambio di pilota e kart; uscita dall'Avventura
```
`client/game/land-guide.js` traduce il Giro in parole: `landName(terra)`, `describe(prova)` (`label` il nome della prova, `short` quello che sta nella scheda di un portale), `taken(giro, prova)`, `createGuide`. Le regole (`isOpen`, `keysOf`, `percent`) arrivano da `shared/giro/rules.js` (sezione 22);
le prove usano `test/menu/giro-prova.js`. Dalle regole la terra si aspetta anche che `why` non sia mai vuoto quando `open` è falso.
**Gli stati.** Che cosa è nuovo, da fare, fatto o chiuso lo decide solo la guida, in `event(id).state` e `gate(portale).state`; mappa, varchi, cartellini, scheda, elenco e scelta lo leggono da lì:
- `'todo'`: aperto e mai vinto. Rombo rosso col «!», l'unico che saltella; fermo con `calm` sulla mappa e nei menu;
- `'left'`, solo per una prova: reliquia, lettere e rivincita, che si aprono dove si è già vinto. Cerchio vuoto, fermo;
- `'part'`, solo per un portale o una porta: niente di nuovo, ma resta almeno una prova `'left'`. Disco d'oro mezzo pieno, fermo;
- `'done'`: preso tutto ciò che oggi è aperto, anche se altro si aprirà poi. Disco d'oro con la spunta, fermo; il vortice del portale sta fermo finché non lo si carica;
- `'shut'`: lucchetto grigio. Una porta è `door(terra).state`, lo stato di tutte le prove di quella terra insieme. Sulla mappa è un arco colorato, col segno accanto se di là c'è `'todo'` o `'part'`, o una saracinesca grigia se è chiusa.

Sulla mappa i segni stanno sopra al ritratto di chi guida. Il cartellino di un portale con più prove aperte mette il segno accanto a ognuna.

`gate(portale).won` dice che qualcosa si è già preso: ne cambia la figura, non il segno. Le sagome stanno in
`client/art/signs.js` (`signOf(stato, small)`), usate da `gates.js` per i varchi e da `stateSign` di `client/ui/prize-icons.js` per il resto: un segno si cambia lì, una volta sola.
Le tane dei boss sono in `client/art/dens-own.js` (`DENS[id]({open, won, keys}) → {m, z, size, sign}`: il modello, dove va il ritratto e dove il segno; in `dens.js` gli aiuti comuni): una capanna sullo stagno, una fucina con le ali, un batiscafo e, per il boss finale, un fortino di tronchi con le orecchie e tre serrature. Sagome e materiali sono diversi,
ma l'ingresso sta sempre al centro, alto una cinquantina, perché anello e risucchio (`MOUTH` in `land.js`) valgono per tutte; il posto del segno (`sign`) lo dà ogni tana. Nessuna supera 130: più alta, da vicino finirebbe sotto al cartellino.
Il nome lo dà solo `denName(id)` di `land-guide.js` («Capanna di Ranocchia»): «Garage» è soltanto il negozio.
Le porte tra le terre e il salto dalla pausa li gestisce la schermata da sola. All'uscita da un varco (`leaving`) il kart viene risucchiato
(`size` ne rimpicciolisce lo sprite), poi il cerchio si chiude attorno alla bocca; con `calm`, o partendo dall'elenco della pausa, c'è solo il cerchio. Musica: `audio.music(land)`. I brani fuori dalle piste sono in `songs/giro.js` (`garage`, `duello`, `finalissima`), gli stacchi `premio`, `tesoro` e `varco` in `jingles.js`. Prova dal vivo: `node test/menu/prova-terre.mjs`.
Obiettivo di resa: come una gara con due viste.

## 16. Moviola e targhetta: `client/game/replay.js`, `shared/progress/quip.js`
La moviola lavora solo sui `Frame`, quindi vale uguale da soli, sullo stesso schermo e in LAN, senza dati in più sulla rete.
```
createReel(session) → { push(frame, events), scenes() → [Scene], bytes, length }
Scene = { kind: 'colpo'|'sorpasso'|'arrivo', seconds, key (tick che conta), peak (0..1), focus: [idx, idx|null], photo: bool, gap: tick|null, hit: {item,kind,lost,self,victims,out,last}|null, pass: {by,on,up,place,tick,left}|null,
          at(t) → Frame, tick(t), rate(t), spot(idx, t), stateAt(t), eventsIn(t0, t1) }                      // t: 0..1
```
- `push` a ogni fotogramma mostrato, al massimo 30 pose al secondo; `scenes()` una volta sola, a gara finita. Tiene gli ultimi 8 s, più il pezzo del colpo più
  crudele finora, più i sorpassi in sospeso (due al massimo per persona, solo tra i primi tre), più l'arrivo fino a 1,5 s dopo. Pose compatte (posizione, angolo e i campi che cambiano il disegno) riusate da una all'altra, sotto i 2 MB.
  **Chi aggiunge al kart un campo che cambia il disegno in gara lo aggiunge a `NUMS` o `FLAGS`**, o nella moviola resta quello di fine gara.
- La pista della scena è quella del suo momento: `Frame.trackState` è nella posa, e il renderer mostra subito quello stato.
- **Dopo la bandiera** chi completa la gara riceve `k.lateTick` ed esce `lateFinish {k, time}`: la classifica non cambia.
- **Arrivo** (3 s): la prima persona al traguardo e il kart più vicino a lei nel tempo, contando `lateTick`; `photo` se il distacco è sotto 6 tick (3,6 s, col fermo immagine).
  **Colpo** (5 s): `cruelty()` pesa posizioni perse, vicinanza al traguardo, persona contro persona; sotto la soglia nessuna scena, e tra bot nemmeno. In battaglia il colpo che la chiude si rivede sempre.
- **Sorpasso decisivo** (3,4 s, tra il colpo e l'arrivo): `client/game/passes.js`, mai in battaglia. All'ultimo giro, per la persona della scena d'arrivo: chi le ha tolto il
  primo posto, se non l'ha più ripreso; altrimenti l'ultimo cambio di posto, se arriva tra i primi tre. Si guarda la strada fatta nel punto in cui i kart si disegnano, non `rank`, e
  il sorpasso vale se tiene 1,5 s. Nessuna scena se chi è superato era ripartito da meno di 3 s, se i due erano a più di 160 unità, se mancano fotogrammi proprio lì o se si vede già
  nella scena del colpo. Negli ultimi 3 s di gara sta nella scena dell'arrivo, che parte prima e lo scrive nella frase. `pass`: `by` supera `on` e prende il posto `place`; `up` se
  `by` è la persona; `left` i tick che le mancavano al traguardo.
- `renderer.render(frame, [{mode: 'scene', scene, kartIdx, focus, t, x,y,w,h}])`: le inquadrature (davanti, di lato, dall'alto) stanno in `client/render/shots.js`.
- `client/ui/replay-screen.js` non è una schermata di `main.js`: la tiene `race-screen.js`, stato `replay` tra `finish` e `results`, a tutto schermo anche a
  schermo diviso; un tasto di chiunque a quel computer salta tutto. In tutto 12 s al massimo. Mai nella prova a tempo.
- **Targhetta:** `quipFor(outcome, idx) → {id, title, text}|null`, la battuta all'arrivo. Una voce nuova è una riga in `RACE` o `BATTLE`: peso, titolo entro 18 caratteri, frase entro 42.

## 17. LAN: protocollo 3
`PROTOCOL = 3` si alza **una volta sola**, da chi tocca per primo la rete, e i campi qui sotto sono già suoi.
- **Ingresso:** `{t:'hello', v, game: GAME, name, char, body, look, code, token?}`. Gioco diverso: chiusura `4007`; versione diversa: `4003`. Il testo dice che cosa fare.
- **Le schermate della lobby:** `client/net/ui-room.js` tiene chi c'è, la prossima gara e il via; `ui-race.js` la pagina delle regole (`ruleRows(s)`, `changed(s, id, d)`, `summary(s, karts)`): l'host le cambia,
  gli altri le leggono; `ui-invite.js` la pagina «Invita» (sezione 29). Quando parte una gara si torna sempre alla lobby. Le schede di chi c'è si stringono con `cardGrid(n)`, fino a
  `LIMITS.clients`. La latenza non si scrive: oltre `SLOW_PING` compaiono le tacche del segnale.
- **Da un altro computer** si passa dal proprio server (sezione 29): `Origin` ammessa è solo la propria (`trustedOrigin(origin, host)` in `server/app.js`), tutto il resto riceve 403. Il link o l'indirizzo si scrive in `client/net/ui-address.js`,
  si passa a `conn.goTo({host, port}|null, segreto)` e si convalida con `parseAddress(testo) → {host, port}|null` (`shared/net/address.js`).
- **Impostazioni nuove della stanza** (`DEFAULT_SETTINGS`, `mergeSettings`): `mode` ammette anche `'eliminazione'`, `'squadre'`, `'serata'`; `lend: true` (kart da vincere
  prestati a tutti); `night: ['gara','eliminazione','senzaoggetti','squadre']` è fisso, non un'impostazione.
- **Kart:** con `lend: false` chi dichiara un kart con `unlock` che non è tra i suoi (`card.karts`) corre col primo kart; la sala lo dice.
  I kart vinti viaggiano in `karts: [id]` dentro `hello` e `profile` (`cleanKarts`, `lentBody` in `protocol.js`) e vengono da `kartsOf(account)` (`client/game/own.js`).
  Un kart in prestito non finisce tra le scelte salvate dell'account.
- **Squadre:** `{t:'team', v: 0|1|null}` in sala (`null`: decide il server, che pareggia). Fino a 6 contro 6; se una squadra resta vuota non si parte. `results.teams = {win, score}`.
- **Serata:** quattro prove, punti di `POINTS` sommati; il podio finale vale per tutta la stanza. Usa lo stesso stato della coppa, con `cup.id = 'serata'`. Prove, piste e numero di kart (sempre pari)
  stanno in `shared/night.js`; le squadre dell'ultima prova vengono dalla classifica, a serpentina. `start` porta `cup: {id, round, total}`: lo mostra il caricamento.
- **Chi cade durante una coppa o una serata** tiene posto e punti finché non finisce, anche oltre il tempo di grazia; nelle gare che salta corre un bot. Rientra
  col gettone o, se ha chiuso la pagina, col codice del suo account; la classifica può quindi avere più righe dei kart (`shownRows` in `client/net/ui-room.js`). Chi esce di sua volontà lascia la classifica.
  Se cade chi ospita il comando passa a un altro, che lo legge in un avviso, e chi torna non glielo toglie.
- **Ritiro** (`shared/sim/retire.js`): `retire(race, idx)` toglie un kart (`out`, `quit`), evento `eliminated` con `quit: true`; in `standings()` i ritirati stanno in fondo, chi è uscito per ultimo davanti
  agli altri. Lo decide `server/match.js`: dopo 20 s senza comandi (`GONE_TICKS`; da 3 s di silenzio, o subito se cade il collegamento, `k.gone`), dopo 20 s senza muoversi in una gara (`IDLE_TICKS`), e subito per
  chi esce dalla stanza o ne è tolto. `k.awayT`: tick che mancano al ritiro, 0 se non è in vista. Chi alla bandiera è ancora `gone` è ritirato. Niente punti (`addPoints` con `quit`), monete né premi (`drove`).
  Ritirate tutte le persone la gara finisce; nell'eliminazione chi resta solo ha vinto. In rete nessuna persona passa mai al computer prima dell'arrivo.
- **Dopo `end`** i kart dietro alla tabella li muove il client da solo (`client/net/encore.js`), su una gara a parte: tempi e posti restano quelli del server.
- **Esito:** a fine gara, due secondi dopo la bandiera, `{t:'outcome', race, o: Outcome}` a chi ha corso (a chi è caduto, quando rientra; a chi ha lasciato la gara prima dell'arrivo, no). L'`id` è `<casuale del server>-<numero gara>`. Il client passa da `applyOutcome`.
- **Dopo la bandiera** il server tiene viva la gara finché manca qualcuno, da 4,5 a 20 secondi (`after`, `arrivals` in `server/room.js`): la chiude quando sono arrivati tutti, quando chi ospita va
  avanti o quando non la guarda più nessuno. Allora `{t:'end', race, order: [idx], late: [lateTick per kart]}` porta l'ordine definitivo: `session.final`, da cui la tabella di tutti; punti di coppa e
  `results.rows` usano lo stesso. Intanto lo stato della stanza ha `ending: true`. All'ultima gara di una coppa `outcome` aspetta che i posti delle persone siano decisi.
- **Biglietto da visita:** `{t:'card', card}` dal client all'ingresso, dopo ogni esito e quando torna in stanza; `{t:'card?', id}` → `{t:'card', id, card: Card|null, tag}`, solo a chi lo chiede.
  `cleanCard(v)` (`shared/net/card.js`) ricostruisce solo campi noti: `Card = {title, races, wins, lanRaces, lanWins, cups:[oro,argento,bronzo], medals:[bronzo..maestro], feats:[id], karts:[id],
  giro: 0..101, honors:[premi dell'Avventura], relics: 0..3, pilot, body}`, interi limitati, vittorie mai più delle gare, titolo solo se la sua impresa è tra le `feats` o il suo premio dell'Avventura è tra gli `honors`, o se `relics` (il grado che hanno tutte e dodici le reliquie; chi non lo manda ha 0) arriva a quello che chiede. Lo ripulisce il server e di nuovo il client. `cardOf(account, {giro, karts, honors, relics})` la prepara. Il campo `crowns` delle versioni di prima si ignora.
  Nello stato della stanza e in `config.players` va solo `title`, preso da lì: `hello` non lo porta. «Tra voi due» si legge dalle statistiche di chi guarda, con `tag` (`stats.duels[tag]`): gli
  scontri con terzi non viaggiano. La scheda sta comoda in `LIMITS.json` (1024). A schermo: `client/net/ui-card.js`, aperta scegliendo un nome in stanza o nella classifica tra le gare di coppa.
- Il `code` di un account non si mostra mai e agli altri non arriva: il server compila `rows[].account` **solo** nella copia dell'esito di chi lo possiede; a tutti manda `tag`, l'impronta
  (`hashCode(code)`) con cui si riconoscono gli scontri diretti.
- **Istantanee:** testata con `trackState` e `stateWarn`; nei kart `team`, `outRound`. Chi è fuori riceve tutto come chi guarda.

## 18. Statistiche, imprese, medaglie, record
```
Stats = { races, wins, podiums, ticks, lanRaces, lanWins, coins, byChar: {id:{n,w}}, byBody: {id:{n,w}}, byTrack: {id:{n,w,sum}},   // sum: somma dei piazzamenti
          comeback: {from, trackId}|null, duels: {impronta: {name, w, l}}, battles: {n,w}, knockouts: {n,w} }
```
- Contano le gare `complete`; `lanRaces` se c'era almeno un'altra persona con `drove ≥ 0.6`. `duels` al massimo 60, esce il meno recente.
  Letture pronte in `stats.js`: `favorite(tabella)`, `tracksByPlace(stats)`, `rivalries(stats)`.
- `FEATS` (`shared/progress/feats.js`): dodici `{id, name (titolo), lan, text, test(account, outcome, row)}`. Tutte visibili dall'inizio. `test` riceve l'account già aggiornato con la gara, quindi in `STEPS`
  le imprese vengono dopo coppe, medaglie e Giro. «Gara valida» (`REAL_RACE`) è la stessa asticella delle caselle shiny. `account.title` è l'id dell'impresa, o di un titolo che dà l'Avventura (`GIRO_TITLES`) o le dodici reliquie (`RELIC_TITLES`); `titleName(id)` il testo da scrivere accanto al nome, `titlesOf(account)` tutti quelli che si possono portare.
- `shared/data/medals.js` (generato da `tools/medals.mjs --scrivi`, non si scrive a mano): `{trackId: [bronzo, argento, oro, maestro]}` in tick a `MEDAL_CC`, 3 giri. Bronzo e argento sono il tempo tipico di un
  Normale e di un Difficile da soli; il maestro è la prova tipica di un guidatore senza errori alla velocità di una persona; l'oro sta a metà tra argento e maestro.
  Fantasma del maestro in `client/data/maestro/<pista>.json`, stesso formato di `ghost.js`, caricato solo quando serve (`client/game/master.js`); è la stessa prova della medaglia. Chi si insegue lo dice `profile.chase` ('mio'|'maestro').
- `shared/progress/medals.js`: `medalTimes(pista)`, `medalFor(pista, tick) → 0..4`, `medalOf(outcome, idx) → 0..4` (solo prova a tempo intera a 150cc, dritta), `medalCount(medals) → [n ×4]`. Si disegnano con `client/ui/medal-art.js`.
- Ciò che della campagna serve qui passa da `own.js`: `giroFor(account) → {giro: percentuale, karts: [id], honors: ['rivincita'|'tutto'], relics: 0..3}`.
- Chi cambia guida, kart o piste alza `DRIVING` in `save.js` una volta sola per rilascio (per questo è già a 3) e rigenera medaglie e fantasmi.

## 19. Opzioni, feste, vibrazione
`options` ha in più `replay: true`, `rumble: true`, `parties: true`, `power: true` (oggetti potenziati nelle gare di questo computer: `flow.js` la mette in `config.power`), `screens: false` (sezione 21), `voice: 0.85` (volume delle voci nella chat vocale), `talk: false` (la pagina si è già riaperta in `https` per il microfono). `client/game/season.js` → `SEASONS: [{id, name, greet}]`, `seasonOf(date) → ''|id`: solo qui si legge la data, e mai in `shared/`.
Le feste sono sette (`natale`, `capodanno`, `sanvalentino`, `carnevale`, `pasqua`, `ferragosto`, `halloween`) e cambiano solo titolo e menu di questo computer: piste e gara restano sempre uguali.
`app.checkSeason()` guarda la data a ogni cambio di schermata e a ogni opzione, e avvisa chi disegna i menu: `art.setSeason(id)` (`seasonBits()`, in `client/art/season.js`)
e `scene.setSeason(id, art)`. `app.season` è la voce di `SEASONS`, o null.
`input.rumble(n, {strong, weak, ms}) → bool` non fa nulla se il controller o il browser non lo permettono, o se l'opzione è spenta. Quale evento fa vibrare e quanto: `client/game/rumble.js`.

### Comandi a tocco: `client/game/touch.js`, `client/ui/touch-overlay.js`, `client/ui/stage.js`
Da una parte lo sterzo, relativo a dove si appoggia il pollice, dall'altra i pulsanti: SALTO, OGG, FRENO e DIETRO. Il kart accelera da solo. In partenza tenere SALTO carica la partenza razzo. OGG si trascina in su o in giù per mirare l'oggetto.
Le misure sono in punti CSS, cioè quanto è grande un dito su qualunque telefono. `TOUCH_SIZES` ha tre grandezze (`piccoli`, `medi`, `grandi`); sotto `TALL` i comandi rimpiccioliscono per non coprire la pista. `save.options.touch = {size, lefty, tilt, shake}`: per i mancini si scambiano i lati; `tilt` e `shake` sono il movimento, qui sotto.
`touchLayout(area, {size, lefty}) → {buttons: [{id, x, y, r, label}], steer: {x, y, r}, middle, side, unit}`: le posizioni in punti logici del quadro, calcolate da `area` (la parte utile della finestra: `stage.area`, con `{left, top, right, bottom, px}`). `px` è quanti punti CSS vale un punto logico. `unit = k / px`: punti logici per punto CSS.
Il foglio (`stage.sheet()`) è un canvas trasparente grande quanto la finestra, sopra al gioco, che disegna i comandi nella stessa grana del quadro anche nelle bande laterali. `drawControls(ctx, art, spots, {held, steer, icon, aim, label})` li disegna: leggeri a riposo, accesi se premuti; `icon` è l'oggetto in mano, `aim` (−1, 0, 1, da `touch.aiming`) la freccia del lancio. `createTouchView` li gestisce in gara.
Il tasto della pausa sta accanto al centro: in mezzo, prima del via, c'è il semaforo.
`client/ui/touch-panel.js` → `createTouchPanel(app, {leave, manual})`: grandezza, lato e movimento, coi comandi veri disegnati attorno. Lo aprono le opzioni, la pausa di gara e quella dell'Avventura.
Nei menu una voce si accende quando il dito si appoggia e vale quando si alza nello stesso punto; un tocco annullato dal telefono non preme. Una zona `drag` (le barre del volume) segue il dito. `createTextField` → `typing(pointer)`: vero mentre si scrive; un dito fuori dal campo chiude la tastiera e preme ciò che tocca.
Su un telefono il gesto Indietro arriva a `input.back()` e vale come Esc per un fotogramma; dalla schermata del titolo esce dal gioco.
`input.rumble` vibra anche il telefono (`navigator.vibrate`): un motore solo, niente forza, i colpi più deboli diventano più corti. Dove il browser non lo permette non fa nulla.

### Sterzare col telefono: `client/game/motion.js`, `client/game/crossing.js`, `server/secure.js`
`createMotion(win, now) → {can, state, want({tilt, shake}), tilting, steer, hop}` sta dentro `createTouch()` come `touch.motion`. Inclinare sterza (`leanOf`: quanto un lato è più alto dell'altro, quindi vale col telefono dritto o quasi piatto); uno scossone preme SALTO per un attimo. Il pollice vince sull'inclinazione. Durante il conto alla rovescia lo scossone non conta, o ingolferebbe il motore. Per derapare si tiene SALTO.
`can` è vero solo su una pagina sicura: i browser non danno i sensori alle altre. `state`: `va`, `attesa`, `negato` (iPhone chiede il permesso, e solo mentre si tocca), `muto` (nessuna lettura dopo un secondo e mezzo).
**Una porta sola per `http` e `https`.** `addSecure(server, pem)` guarda il primo byte di ogni collegamento: se è cifrato lo decifra e lo passa allo stesso server, con gli stessi limiti. `ownCert(root, {name, ips})` crea il certificato la prima volta e lo tiene in `.turbo/https.pem`, leggibile solo da chi ospita: finché è quello, chi l'ha accettato non rivede l'avviso. Con un indirizzo che non c'era se ne fa uno nuovo, che vale anche per quelli di prima. Il codice QR e gli indirizzi restano in `http`.
**Il passaggio.** Per il browser `http` e `https` sono due siti, con due salvataggi. `save.carry({touch, note}) → testo` raccoglie account, tempi e opzioni (non i fantasmi); `cross(testo, sicura)` apre l'altra pagina col testo dopo il «#», che non arriva al server; `arrival() → {text, own}` lo legge e ripulisce l'indirizzo; `createSave(storage, text, own)` lo unisce. Di un account che c'è da tutte e due le parti si tiene quello andato avanti dall'ultimo passaggio (`markOf`, impronte in `extra.passaggio`); se lo sono entrambi restano in due copie, e il menu lo dice (`save.met`). Dei tempi si tiene il migliore solo se `own`, cioè se un cookie lasciato da `cross` ha la stessa impronta del testo: un indirizzo può scriverlo chiunque, e uno che non viene da questo browser (o viene da un altro computer) aggiunge i tempi che mancano ma non ne sostituisce.
La pagina sicura lascia un cookie (`remember`): aprendo di nuovo l'indirizzo normale ci si torna da soli, una volta per scheda, così chi torna indietro dall'avviso resta dov'è. Se dalla pagina sicura non si entra in stanza ma il server risponde, `app.roomBlocked` riporta alla pagina normale e alla levetta.

## 20. Schermate nuove
Tutte hanno `{enter(params), update(dt), draw(ctx), leave()}`, usano `createFocus` e si registrano in `main.js`:
`accounts` (Scegli l'account), `passport`, `garage`, `land`, `giro`, `giro-intro`, `prize`, `finale` (sezione 28). Si aggiunge la riga in `main.js` solo quando la schermata è finita.
Tornare indietro riporta sempre da dove si è venuti.

## 21. Più schermi in locale: `client/game/screens.js`, `client/ui/other-screens.js`, `client/schermo.html`
Una gara e una pagina sola: per ogni schermo in più si apre una finestra (`schermo.html`) che da sé non fa niente, la disegna e la ascolta la pagina del gioco. `app.screens`:
`possible` (ha senso offrirlo), `on`, `count` (schermi su cui si disegna adesso, col principale), `set(v)`, `need(giocatori)`, `gesture(win, codice)`, `flip(finestra)`, `take(n) → ctx[]`, `list`, `close()`.
- **Un gesto, un passo.** Il browser apre una finestra o la ingrandisce solo per un tasto o un clic, mai per un gamepad, e ogni volta lo consuma. `gesture` fa il passo che manca: chiedere dove sono gli schermi,
  aprire, riempire (il gesto della principale passa all'altra con `postMessage(…, {delegate: 'fullscreen'})`), rimettere a schermo intero la principale. In piena gara (`busy`) non fa nulla.
  F resta della finestra in cui la si preme: nella principale non viene spesa per un'altra; nelle altre (`flip`) rimpicciolisce per spostare a mano, e da lì vale lo schermo su cui la finestra è finita.
  Se invece è il browser a uscire dallo schermo intero (Esc), il gesto dopo la riempie di nuovo.
- **Dove il browser dice dove sono gli schermi** (`getScreenDetails`, su Chromium in `https` o `localhost`) la finestra va da sola al suo. Su Wayland la posizione viene ignorata, ma lo schermo intero su un monitor
  scelto no: per questo nasce piccola e la riempie il gesto dopo. Negato il permesso, o dove manca, se ne apre una sola, da trascinare: il primo tasto premuto lì la ingrandisce e non arriva al gioco.
- **Chi va dove**: `areasOn(giocatori, schermi)` in `split.js` dà i riquadri con `screen`. Si divide solo mentre si corre; ogni altra schermata si copia dalla principale in `main.js`, coi suoi avvisi.
- **Chi non si vede non conta**: una finestra chiusa, nascosta o in caricamento esce da `count`; se succede in gara, pausa e schermo diviso. Chiuderne una spegne tutto finché non si riaccende (anche dalla pausa),
  ma `options.screens` resta. Uno schermo scollegato si porta via solo la sua finestra, e ricollegato la riapre il gesto dopo. Staccare una finestra rilascia i tasti: il rilascio non arriverebbe più. Le finestre si chiudono con la pagina del gioco, giocando da soli e nella lobby.

## 22. Impara a guidare: `shared/sim/school/lessons.js`, `shared/sim/rules/school.js`, `client/ui/school.js`
Dieci lezioni sulla pista `scuola` (`shared/track/defs/scuola.js`, in `SPARE_DEFS`: fuori da `TRACKS`, quindi da menu, coppe, record, medaglie e LAN). Una persona e due kart che muove la lezione.
Niente esito: monete, statistiche, trofei e scelte non cambiano. `app.go('school', {from})` la apre; uscendo dalla pausa si torna a `from`, dalla schermata finale si va a una gara, al manuale o al menu.
- **Il ritmo**, in `race.rule = {n, rep, phase, t, hold, armed, shown, begun, why, tries, passed, d}`: `card` (riquadro, tempo fermo) → `try` → `done` oppure `again` (torna all'inizio di quel tratto) → … → `end`. `release`: alla partenza da soli
  il conto aspetta che si lasci il gas. Con `rule.hold` la sessione locale non fa passi: ogni regola può fermare il tempo così. A tempo fermo si chiama `answer(race, input, {auto})` a ogni fotogramma: riparte solo
  col comando di quella lezione, premuto da quando c'è il riquadro. Chiudendo una pausa si chiama `resume(race)`: il tasto ancora giù non vale come gesto. `helm(race, input)` è ciò che si passa alla gara, `skip(race)` va alla prossima senza darla per fatta. `auto`: il kart accelera da solo (tocco).
- **Una lezione** è una riga di `LESSONS`: dove comincia, che comando la fa ripartire (`want`), che cosa fanno gli altri due (`cast`), quando è riuscita (`check` → `'ok'`, il nome dell'errore o `null`). Titoli, righe e una frase
  per ogni errore stanno in `client/ui/school-text.js`, con la stessa chiave: la frase dice l'errore vero, quindi chi ha avuto le scintille giuste e non ha lasciato (`oltre`) è diverso da chi ha lasciato prima (`presto`).
  Il conto alla rovescia passa da `count` (`countRules` in `rules/index.js`), perché `stepRules` lì non gira. Il disco della lezione sulla difesa parte sempre nello stesso istante; le scatole danno sempre Disco e Banana.
- **L'invito** (`client/ui/invite.js`) compare sul menu principale a chi non ha tempo di gioco, gare né trofei (`toInvite(account)`: `stats.ticks` conta anche battaglie e prove a tempo), una volta per account: il segno è `INVITED` in `account.seen`. Chi arriva da un salvataggio senza account ce l'ha già.
- **Tasti mostrati**: `input.keyHalf(azione)` dice quale metà della tastiera l'ha comandata per ultima, così chi guida con le frecce vede le frecce. Conta solo ciò che si preme guidando, e una metà rimasta senza tasti per quell'azione cede all'altra.
- `tools/school-driver.mjs`: la persona simulata. `runSchool({char, body, lag, keys, wrong})` fa tutte le lezioni senza schermo (`test/sim/scuola.test.js`); da sola stampa come va a ogni pilota e kart. Nel browser
  `node test/menu/prova-scuola.mjs [cartella] [tasti|frecce|pad|ps|tocco] [errori]` le fa coi comandi veri e le fotografa.

## 29. Lobby in rete: `server/lan/`, `shared/net/lan.js`, `client/net/presence.js`
A schermo si dice **lobby**, **host**, **CPU**, **espelli**, **spettatore**: nel codice restano `room` e `host`.

**Trovarsi** (`server/lan/discovery.js`). Ogni gioco manda ogni 3 secondi una riga UDP sulla porta `LAN_PORT` (42425) a tutta la sottorete, e di persona a chi ha già trovato:
`TURBO <gioco> <protocollo> <id> <porta> <timbro|-> [?]`. Il timbro cambia quando c'è qualcosa di nuovo; `-` è il saluto di chi chiude; `?` chiede agli altri di annunciarsi. Dopo 10 secondi di silenzio un gioco sparisce.
Il resto lo si chiede con `GET /api/lan` all'indirizzo da cui l'annuncio è arrivato, e si ricostruisce campo per campo (`cleanPeer`). Se la porta non si apre si gioca lo stesso, con il link.

**Presenza** (`server/lan/hub.js` ↔ `client/net/presence.js`): un WebSocket su `/rete`, aperto in ogni schermata.
- Dal client `{t:'here', key, name, char, …aspetto, doing: 'menu'|'lobby'|'gara', at, visible}` a ogni cambiamento, e `{t:'refuse', pass}`. `key` è della scheda del browser: ricaricando si resta la stessa persona (`pid = <id del gioco>.<n>`).
  Il nome è quello dell'account, lo stesso nel menu, in rete e nella lobby: finché chi gioca non ne sceglie uno è «Giocatore 47», col numero preso dal codice (`defaultName`, `isPlainName`). Lo si chiede la prima volta che si entra in LAN; `options.online: false` è «Appari offline».
- Al client `{t:'lan', on, id, you, own, lobbies, people, home, invites}`. `lobbies[].old`: `'loro'` o `'qui'`, chi dei due ha la versione vecchia. `own`: la pagina è aperta sul computer dove gira il server.
  `home: {door, port}`: chi ha aperto il gioco di un altro ne ha uno acceso anche sul suo computer. `door` è l'indirizzo con cui lì si apre di solito, tenuto in `.turbo/porta.json`: è quello sotto cui il browser ha account e tempi.
- Tra giochi: `POST /api/lan/{invite, cancel, refuse}`, accettate solo da un gioco trovato, dal suo indirizzo e senza `Origin`.

**Il ponte** (`server/lan/bridge.js`): `/ponte?a=host:porta`. La pagina resta quella di casa, con account e tempi, e il suo server inoltra i messaggi. Chi siede al computer va dove vuole; gli altri solo verso reti private o giochi trovati.
Motivo e codice di chiusura passano uguali. `UNREACHED`: di là non risponde nessuno. `HOME`: si è spento il gioco di casa, e la pagina propone di continuare su quella dell'host (`app.moveTo`, col salvataggio nel frammento come in `crossing.js`).

**Accesso** (`room.setAccess`): `aperta`, `richiesta`, `invito`. L'host di una lobby la cambia quando vuole; vale da lì in poi, chi è dentro resta.
- *Su richiesta* chi entra riceve `{t:'waiting', host, label, busy, left}` e l'host `{t:'desk', link, asks}`; risponde `{t:'answer', id, yes}`. 60 secondi per rispondere; in gara si aspetta la fine, al massimo 5 minuti. Dopo un no si può richiedere
  passato un minuto; dopo due l'host non vede più quella persona.
- *Solo su invito* la lobby non compare nell'elenco. Il segreto in `desk.link`, che ha solo l'host, apre la lobby a chi ha il link: `http://host:porta/#lobby=<segreto>`; senza segreto è `#lobby`. `#lobby=host:porta/<segreto>` è la lobby di un altro computer (`lobbyLink`, `lobbyMark` in `crossing.js`).
- **Inviti:** `{t:'invite', to: pid|[pid]}`, dall'host o da chiunque se la lobby è aperta. Valgono 5 minuti e una persona sola. Rifiuto e scadenza hanno lo stesso testo per chi ha invitato. L'avviso (`client/net/ui-notice.js`) esce solo nei menu,
  mai in gara, non risponde ai tasti per i primi 0,7 secondi e parte da «Più tardi», che lo lascia nell'elenco.
- **Espellere** (`{t:'kick', id}`): chi è stato espulso rientra solo con una richiesta accettata o un invito nuovo, anche a lobby aperta. Non si espelle chi siede al computer che ospita.

**Host:** `{t:'host', id}` nomina un altro; chi siede al computer che ospita può riprendersi il ruolo (`claim`) in lobby o ai risultati. Se l'host abbandona passa al primo della lista; se cade o cambia pagina passa in prestito, e gli torna se rientra entro 2 minuti (`times.lent`, `room.lent`), a gara in corso solo alla fine. Se intanto chi lo tiene nomina un altro, il prestito finisce; `{t:'close'}` chiude per tutti.
Spegnendo il server tutti ricevono `SHUTDOWN` subito, o `RESTART` se si sta aggiornando. «Ricrea la lobby» apre la propria e invita chi c'era.
**Nome della lobby** (`room.label()`, `label` nello stato e in rete): quello di `--lobby`, o quello scelto creandola (`{t:'name', v}`, solo dall'host, fino a 16 caratteri, `client/net/ui-create.js`), se no «Lobby di <host>». In rete non ce ne sono due uguali:
uno già usato non si può scegliere, e se due nascono insieme cede il gioco con l'id più alto, che aggiunge un numero (`hub.unique`). Quello scelto resta anche se cambia l'host, e finisce quando la lobby si svuota.
**Lobby sempre aperta:** `npm start -- --lobby "Nome"`: compare nell'elenco anche vuota, e quando escono tutti torna aperta.

Di proposito non ci sono: elenco di persone bloccate per sempre, password, gioco fuori dalla rete locale, più lobby nello stesso programma.

## 30. Chat vocale: `client/voice/`, `shared/net/voice.js`
In una lobby ci si parla. Le voci vanno **da browser a browser** (WebRTC, senza server esterni: niente STUN né TURN); il server della lobby passa solo i messaggi con cui due pagine si mettono d'accordo.
Il microfono è **spento a ogni ingresso** in una lobby, lo accende solo chi gioca, e resta com'è tra una gara e l'altra e dopo una breve caduta di rete. Se intanto il posto è scaduto si rientra da nuovi, col microfono spento. Spento vuol dire rilasciato: `track.stop()`, e il segno del browser si spegne.

**Regola dell'host** (`settings.voice`, in `DEFAULT_SETTINGS` e `mergeSettings`): `'prossimita'` (di partenza), `'tutti'`, `'no'`. È una riga della pagina delle regole, «Chat vocale»: «Di prossimità», «Tutti», «No». Con `'no'` il microfono si
rilascia, i collegamenti si chiudono e i comandi spariscono.

**Chi sente chi** (`shared/net/voice.js`, puro):
- `drives(room, m)`: sta correndo, cioè `stage` è `RACE` e `m.seat >= 0 && !m.out && !m.done`. Vale lo stato della lobby per tutti, così le due parti giudicano allo stesso modo.
- `reach(room, me, other, {ears, mouth}) → {vol: 0..1, pan: -1..1, late?, high?}`. `ears`: `[{x, y, ang, team}]`, i kart da cui si ascolta (il proprio, o quello che si sta guardando); `mouth`: il kart di chi parla, `{x, y, team, shrinkT}`; assenti se non c'è una gara a schermo.
  - `'tutti'`, o fuori dalla gara (`LOBBY`, `LOADING`, `RESULTS`): volume pieno, al centro.
  - `'prossimita'`, chi parla sta correndo: volume e lato dalla distanza in linea d'aria tra i kart, sia per chi corre sia per chi guarda, uguale a ogni cilindrata: pieno fino a 200 unità (7 kart), 12 dB in meno verso 870, silenzio da `VOICE_DIST` = 1200 (43 kart), poco oltre i suoni degli altri kart. Senza posizioni: silenzio.
  - `late`, solo tra kart in `'prossimita'`: i secondi che il suono impiega ad arrivare. È l'**effetto doppler**: il mixer ritarda la voce di tanto, e il ritardo che cala o cresce la fa più acuta o più grave. Un salto di posizione (un kart riportato in pista) si copre con un attimo di silenzio, senza fischi.
  - `'prossimita'`, **compagni di squadra** (`mates`): mai sotto 0,6 di volume, a qualsiasi distanza, e senza `late`. Il lato resta.
  - `high`, con ogni regola: chi parla sta correndo ed è rimpicciolito (`shrinkT > 0`). Il mixer alza la voce di una volta e mezza con due ritardi che calano a turno: `AudioWorklet` fuori da una pagina protetta non c'è.
  - `'prossimita'`, chi parla non corre (arrivato, eliminato, spettatore, in attesa): lo sente a volume pieno chi non corre; **chi corre non lo sente**, così chi guarda non può dargli indicazioni.
- Un giocatore silenziato non si sente mai, da nessuna parte, e non compare tra chi parla.

**Protocollo** (`PROTOCOL` resta 3):
- Client → server `{t:'mic', v: bool}`: il microfono è acceso. Il server lo riporta in `members[].mic`; lo azzera quando il collegamento cade.
- Client → server `{t:'rtc', to: id, n, k: 'offer'|'answer', sdp}` → al destinatario `{t:'rtc', from: id, visit, n, k, sdp}`. Il server non legge `sdp`. Lo passa solo tra due persone collegate alla stessa lobby e se `settings.voice` non è `'no'`; se no lo butta, senza contarlo come errore.
- `LIMITS.signal` (16384 byte) è la misura massima di un `rtc`, e quindi il `maxPayload` del WebSocket e del ponte; ogni altro messaggio resta entro `LIMITS.json`. Le offerte hanno una quota loro (`LIMITS.signals` al minuto): oltre, si buttano. Una risposta passa solo se quell'offerta c'è stata, una volta sola.
- `members[]` ha in più `mic`, `seat` (numero del kart, -1 se non corre), `done` (ha tagliato il traguardo) e `visit` (cresce a ogni ingresso o rientro di quella persona: una pagina ricaricata ha lo stesso `id` ma un altro `visit`).

**I collegamenti** (`client/voice/mesh.js`): uno per coppia, solo tra due persone `on` di cui almeno una ha, o ha avuto, `mic`. Offre sempre chi ha l'`id` più basso, quindi non ci sono offerte incrociate. Una sola negoziazione per coppia, con un
canale audio `sendrecv` solo: lo apre l'offerta, e chi risponde parla su quello (`getTransceivers()[0]`), perché uno suo l'altro non lo riceverebbe. Poi accendere o spegnere il microfono è un `replaceTrack`. L'SDP parte una volta sola, a raccolta dei candidati finita (o dopo un secondo). `n` è un numero a caso dell'offerta: una risposta con un altro
`n` si ignora. Se cambia `visit`, da una parte o dall'altra, il collegamento si rifà; se fallisce, o la risposta non arriva, ci riprova chi offre, con attese crescenti. Se dopo 12 secondi non ci si è ancora collegati (una VPN o un firewall che blocca) lo si dice una volta, a tutti e due, col nome dell'altro. Chi ha il microfono acceso ha candidati con l'indirizzo vero: basta una parte perché ci si trovi.

**`createVoice({conn, volume, say, ...finti per le prove})`** (`client/voice/index.js`), creata da `lobby.js` accanto a `conn`, esposta come `screens.lobby.voice` e `app.voice`. Ascolta da sola `room`, `rtc` e lo stato del collegamento.
- `on`: la chat c'è (si è in una lobby e la regola non è `'no'`). `mic`: `'spento' | 'chiedo' | 'acceso'`. `can`: `'si'`, `'pagina'` (il browser dà il microfono solo a una pagina protetta e questa non lo è) o `'no'`.
- `toggle()` → `''` se ci ha pensato lei, `'pagina'` o `'no'` se qui non si può. I comandi passano tutti da `app.toggleMic()`, che in quel caso propone il passaggio o lo dice; in gara rimanda alla lobby. Gli errori del browser li dice con `say(testo)`.
- `mute(id, bool)`, `muted(id)`: vale finché si resta nella lobby. `setVolume(0..1)`, `unlock()` (a un gesto), `update(frame, ears)` a ogni fotogramma di gara e `update()` nella lobby.
- `mark(seat)` → `{vol: 0..1, level: 0..1, off}` o null: il simbolo accanto al nome di chi guida quel kart. null se il suo microfono è spento o se è troppo lontano; `level > 0` sta parlando; `off` l'ha silenziato chi gioca qui, e si vede a ogni distanza. Lo disegna `drawVoiceMark` (`client/net/ui-parts.js`): **altoparlante** bianco con una, due o tre onde secondo `vol` (`voiceWaves`), verde mentre parla, grigio con la croce se silenziato. Sta sopra al kart (`renderer.setVoice`), nella classifica dove ci sono i nomi (col tocco è una fila di soli ritratti) e nell'elenco di chi parla. Il nome di chi parla si vede da più lontano degli altri.
- `talking`: `[{id, seat, level: 0..1}]`, chi si sente parlare adesso, dal più forte; `self`: il livello della propria voce, 0 a microfono spento.
- L'`AudioContext` è suo, non quello del gioco: cambiando scheda la musica si ferma, le voci no. Ogni traccia che arriva va anche in un `<audio>` muto, o Chrome non la fa passare da Web Audio.

- `speaking`: qualcuno parla, chi gioca qui compreso. `hearing`: si sente parlare qualcun altro. `setDevice(id)`: un altro microfono, anche mentre si parla.

**Livelli** (`client/voice/mixer.js`): ogni voce passa da un taglio dei bassi e da un compressore che porta tutti a un volume simile, poi da un guadagno che la mette davanti alla musica; un limitatore tiene i picchi. Un microfono debole si deve capire anche con la musica al volume di partenza.
Il microfono si chiede con cancellazione dell'eco, soppressione dei rumori e volume automatico del browser. Se dopo sei secondi di ascolto ha dato solo zero assoluto (muto, o l'ingresso sbagliato) il gioco lo dice: un microfono vivo ha sempre un po' di fruscio.
**Attenuazione audio di gioco:** `audio.duck(speaking, hearing)`, chiamata dal ciclo di `main.js`, toglie 14 dB alla musica mentre si parla e 8 dB a effetti e motori mentre si sente un altro; tornano su 0,7 secondi dopo l'ultima parola. La propria voce non tocca gli effetti: un rumore
nel microfono li farebbe andare su e giù. Si spegne con `options.duck`, la riga «Attenuazione audio di gioco» delle impostazioni rapide.
**Quale microfono:** `options.mic`, l'`id` del dispositivo, '' per quello predefinito. Se quello scelto non si apre si resta sul precedente, e l'opzione torna a lui. La riga «Ingresso» delle impostazioni rapide c'è solo se i microfoni sono più d'uno e il permesso è già stato dato.

**Comandi:** tasto `V` (riservato, non assegnabile alla guida), il pulsante VIEW del gamepad, il pulsante col microfono nella lobby e, col tocco, uno in gara accanto alla pausa. Funzionano ovunque si sia nella lobby: lista, regole, inviti, classifica, gara.
**Pagina protetta:** `localhost` e `https` danno il microfono, `http://<indirizzo>` no. Lì si ascolta e basta, finché non si accetta di passare a `https` (`app.goSecure({talk: true})`): si rientra nella stessa lobby. `options.talk` ricorda
la scelta, come il movimento. La finestra che lo spiega è una sola, `app.secure.ask('voce' | 'moto' | 'link', {yes, no})` (`client/ui/secure.js`): sta sopra a ogni schermata e nomina i pulsanti dell'avviso del browser in uso.
**Rientrare:** `welcome.back` è un permesso di 16 cifre, uno per persona (chi rientra dopo che il posto è scaduto ritrova il suo), che apre la lobby anche se è su richiesta o su invito e il posto è già scaduto; `conn.back`. Il server lo butta quando quella persona esce, è espulsa o la lobby si svuota.
**Il link d'invito** (riga «Normale / Con voce e movimento» in «Invita»): resta `http`, con un «+» in fondo se è il secondo (`#lobby[=segreto]+`). Chi lo apre da una pagina non protetta vede la finestra: «Continua» passa a `https` ed entra nella lobby, «Gioca senza» entra da lì.
Prima di passare, `cross` scrive nell'indirizzo il link senza «+»: chi torna indietro dall'avviso entra dalla pagina normale.
**Volume:** «Chat vocale» (`options.voice`, 0..1) nelle Opzioni, nella pausa in LAN e nelle impostazioni rapide.

Di proposito non ci sono: messaggi scritti, stanze separate, registrazione, voce fuori dalla rete locale.

## Extra: novità, versione, crediti
Quattro schermate comuni, coi dati di ciascun gioco a parte: `extra` (le tre schede), `news`, `version`, `credits`. Diversi tra i due giochi: `shared/news-own.js`,
`client/data/credits.js`, `client/ui/news-own.js`.
- **Versione della pagina**: `NEWS[0].version`, uguale a `package.json` per prova (`test/menu/extra.test.js`). La si legge così ovunque nel client, senza chiederla al server.
- **`shared/news-own.js`** (riesportato da `shared/news.js`) → `NEWS: [{version, date: 'AAAA-MM-GG', title, cards: [{figure, title, text}]}]`, dalla più recente, da 4 a 14 schede. Dopo `export const NEWS = ` c'è **JSON puro**: chi ha
  una versione vecchia lo legge dal repository come testo. `shared/version.js`: `isVersion`, `compareVersions`, `cleanNews(qualunque cosa) → NEWS`, `newsSince(news, versione)`, `dateWords`.
- **`figure`**: `nome` o `nome:id,id`, tra i disegni di `client/ui/news-art.js` (`FIGURE_NAMES`) e di `news-own.js`. Un nome sconosciuto mostra il logo, perché una scheda letta dalla rete può parlare
  di ciò che qui non c'è ancora. `drawFigure(ctx, art, figure, x, y, w, h, t)`.
- **`app.go('news', {news, first, next})`**: `news` nella forma di `NEWS`, `first` se si è appena usciti dal titolo, `next()` porta via.
- **`app.newsSeen`** (`client/game/news-seen.js`): `pending()` dà le versioni da mostrare all'avvio, `mark()` le segna viste (`save.set('novita')`, del computer). Un salvataggio senza il segno vale 1.0.0;
  `save.fresh` (nessun salvataggio) non vede nulla. Chi apre la pagina da un indirizzo che non è questo computer è un invitato: le trova la volta dopo.
- **`app.updates`** (`client/game/updates.js`): `load()`, `check(auto?)`, `update()`, e da leggere `info`, `status`, `step`, `error`, `newer` (numero della versione nuova, o ''). `newMark` in `extra.js` è il segno.
- **Crediti**: `CREDITS: [{title, lines}]` e `LINKS: {repo, issues}`. Solo nomi che stanno in `LICENSE` o `NOTICE`: lo controlla la prova.
- Prova nel browser: `node test/menu/prova-extra.mjs`, con un server finto per tutti gli stati della versione.

## Impostazioni rapide

`client/ui/quick.js`: l'ingranaggio della testata, tasto `O` o `X` sul gamepad (`menu.quick`). Apre `app.quick` sopra alla schermata, che resta ferma ma viva (`behind`): musica, effetti, chat vocale, attenuazione audio di gioco, microfono e ingresso se si può parlare, schermo intero e vibrazione.
Lo disegna `chrome.header`, salvo `{quick: false}`: Opzioni, menu principale, «Come si gioca» e un aggiornamento in corso. Un cambio di schermata lo chiude. `turnVolume(app, ev, mid)` muove un volume, ed è la stessa per opzioni, pausa e Avventura.

## Il manuale e i «?»
**In gara non si spiega niente**: lo schermo resta pulito. Le regole stanno nel manuale («Come si gioca») e, poche per volta, dietro al «?» dei menu.
Tutto è comune ai due giochi; ciò che dice un gioco solo sta in `client/ui/howto-own.js`, `client/ui/words-own.js` e nei disegni di `news-own.js`. La scheda «Avventura» e i «?» di Avventura, Garage e Profilo sono in `howto-giro.js`.
- **Testi**: `howto-text.js` (manuale), `help-cards.js` (schede del «?»), `tips.js` (consigli del caricamento). I numeri si prendono dalle costanti con `${…}`, mai ricopiati.
  Il comando si scrive tra graffe, `{accel} {brake} {drift} {item} {fwd} {back} {look}`: `keys-text.js` ci mette quello di chi legge (tasto assegnato, pulsante del suo gamepad, tocco).
  In compagnia vale la metà della tastiera di chi ci gioca, e se ci giocano in due si leggono tutte e due («E / Virgola»). `{dive} {climb}`: il muso in planata, solo nei testi `pad`.
  `richLines` + `drawRich` lo disegnano come tastino, `fillKeys(input, testo, {many})` dà la frase in chiaro; con `many` (più persone sullo stesso schermo) nomina l'azione.
- **Manuale**: `PAGES` in `howto.js` → `{id, name, parts: [[chiave, etichetta]], entries: [{id, name, figure | icon, …testi, touch?, pad?}]}`; schede `keys`, `tech`, `items`, `stats`, `modes`.
  Le voci con `icon` fanno una griglia, le altre un elenco; ciò che non ci sta scorre. `touch` e `pad: {chiave: testo}`: la stessa cosa detta a chi gioca col tocco o col gamepad.
  «Impara a guidare» sta fuori dalle schede, in alto a destra: è da fare, non da leggere, e non si spiega come una tecnica. Dalla pausa non c'è, perché la gara andrebbe persa. Nel menu principale non ha una voce sua: si fa una volta sola, e a chi non ha mai corso la propone l'invito.
  `app.go('howto', {page, entry, from})`; `page: 'pad'` è lo schema del gamepad, `page: 'touch'` è il telefono. La scheda Comandi ha tre linguette: Tastiera, Gamepad, Telefono; si apre su quella del dispositivo in uso. La tastiera nomina V per il microfono, il gamepad VIEW, il telefono il pulsante in gara. `createHowto(app, {leave})` lo tiene dentro a un'altra schermata: così fa la pausa.
- **Dalla pausa** (`pause.js`) si apre sull'oggetto in mano a chi ha messo in pausa, e uscendo si torna alla pausa. Con due persone alla tastiera Esc e P non dicono chi è stato: si apre sui comandi. In LAN la gara non si ferma: la voce c'è solo per chi guarda.
- **Il «?»**: `chrome.header(ctx, nav, titolo, {help: 'argomento'})`. Se `helpCards(argomento, app)` ha schede compaiono il pulsante, il tasto H (o il segno «?») e Y sul gamepad; se no, niente.
  Le schede (da una a cinque, `{figure, title, text}`) stanno sopra alla schermata, che resta ferma dov'era: `app.help`, col mazzo di `deck.js` che usano anche le novità.
  Chi apre una finestra sua sopra alla schermata chiama `app.help.clear()`; un campo di testo vero si nasconde se `chrome.covered`. Argomenti: `class driver track cup rules records room profile`. Il «?» della stanza (`room`) ha una scheda sulla chat vocale.
- **Consigli**: `TIPS: [{text, when(gara)}]`, una frase sola; `aboutRace(config)` dice che cosa c'è in quella gara (oggetti, potenziati, quanti kart, antigravità, erba, cambi di pista, modalità).
  Finché ce n'è uno nuovo non si ripetono. `job.tip` li sostituisce: una prova speciale passa il suo; `job.config` è la configurazione della gara che parte.
- **Ganci di un gioco** (`howto-own.js`): `PAGES_OWN` (schede in più), `NAMES_OWN: {id: nome}` (una scheda comune che qui si chiama in un altro modo, per esempio `stats`), `ENTRIES_OWN: {tech, stats, modes}` (voci in più), `HELP_OWN: {argomento: (app) => schede}` (nuovi, o al posto dei comuni), `TIPS_OWN`.
- **Prove**: `test/menu/guida.test.js` (ogni oggetto ha la sua scheda, i numeri sono quelli delle costanti, i testi stanno nelle schede con ogni tipo di comando);
  nel browser `node test/menu/prova-manuale.mjs voci|aiuti|gara|tocco|lan`.

## Nomi per chi gioca
Ciò che si legge e ciò che sta nel codice hanno nomi diversi: gli identificatori, i salvataggi, i messaggi di rete e gli eventi sono rimasti quelli di prima.
**Un testo nuovo usa la colonna di destra.** `test/comuni/nomi.test.js` guarda ogni stringa di `client/`, `shared/`, `server/`, il README e la pagina, e fallisce se torna un nome vecchio;
l'elenco è in `test/comuni/testi.js`.

| Nel codice | Si legge |
|---|---|
| `buccia`, `buccia3` | Banana, Tripla banana |
| `disco`, `disco3` | Disco, Triplo disco |
| `cacciatore`, `cacciatore3` | Disco a ricerca, Triplo disco a ricerca |
| `inchiostro`, `razzo`, `pianta`, `otto` | Inchiostro, Super razzo, Pianta carnivora, Otto in uno |
| `cassa`, `scudo`, `ampolla`, `velo` | Cassa TNT, Scudo, Pozione, Invisibilità |
| `serata`, `NIGHT` | Torneo a sorpresa |
| `impresa`, `FEATS` | Obiettivo |
| `passaporto` | Profilo |
| `giro` (la campagna), `rivale` | Avventura, boss |
| `terracasa`, `terraestrema`, `terramobile` | Mondo 1, Valle Verde; Mondo 2, Isole Estreme; Mondo 3, Terre Mutanti: li compone `landName(id)` |
| `cc` del Giro | Cilindrata: 50cc, 100cc, 150cc, 200cc |
| prove `reliquia`, `gettone`, `cristalli`, `gemma` | Corsa reliquia, Sfida TPK (rossa, verde, blu), Sfida cristalli, Coppa Gemma col colore |
| premi `gettone`: `rossa`, `verde`, `blu`; `viola` | gettone TPK col colore; gettone viola |
| `bot` | avversari; «computer» se c'è anche qualcun altro contro cui si corre |
| i tre livelli della derapata | scintille azzurre, arancio, viola |

Restano parole comuni: «casse» sono quelle che fermano il tempo nella Corsa reliquia, «bolla» è un kart, «giro» è un giro di pista. Tenere un oggetto dietro è «difesa», perché «Scudo» è un oggetto.

## Aggiornamenti: `server/update/`
Quattro chiamate, sempre `no-store`. Le usa `client/`; nessuna esegue nulla di ciò che arriva dalla pagina.

| Chiamata | Chi | Risposta |
|---|---|---|
| `GET /api/version` | tutti | `{version, host, latest, news, canUpdate, reason, code, commands, checkedAt, checking, failed, auto}`, più `token` se `host` |
| `POST /api/check` | chi ospita | 202 `{checking: true}`; poi si rilegge `GET /api/version` finché `checking` è falso |
| `POST /api/update` | chi ospita | 202 `{step, error: ''}`, oppure 409 `{error, code}` se adesso non si può |
| `GET /api/update` | chi ospita | `{step, error, version}` |

- `host`: la richiesta viene dal computer che ospita, aperto da `localhost`. Un ospite in LAN riceve `host: false`, `canUpdate: false` e nessun gettone.
- `latest`: numero pubblicato più recente (anche uguale a `version`), o `null` se non si sa. `news`: solo le versioni dopo `version`, nella forma di `shared/news.js`.
- `canUpdate`: c'è una versione nuova e si può installare da qui. Altrimenti `reason` è la frase da mostrare, `code` la stessa cosa per il programma, `commands` le righe
  da copiare nel terminale (vuoto se non servono). Codici: `latest`, `unknown`, `guest`, `address`, `room`, `running`, `no-git`, `worktree`, `git`, `git-error`, `origin`, `detached`, `branch`, `dirty`,
  `ahead`, `readonly`, `node`, `npm`, `link`.
- `checkedAt`: millisecondi dell'ultimo controllo riuscito, o `null`. `failed`: l'ultimo tentativo non ha avuto una risposta buona. `auto`: il controllo da solo è acceso.
- **Gettone:** corpo JSON `{token}` con `content-type: application/json`. Vale una volta sola, dieci minuti: se ne prende uno nuovo a ogni `GET /api/version`. Senza, o già usato: 403.
- **Spegnere il controllo:** `POST /api/check` con `{token, auto: false}` ricorda la scelta (in `.turbo/`, cartella di servizio ignorata da git) e non controlla; `auto: true` la ricorda e controlla.
- `step`: `idle`, `check`, `download`, `modules` (solo se cambiano le dipendenze), `test`, `apply`, `restart`, poi `done` o `failed` con `error` già scritto per il giocatore. Durante `restart` il
  server non risponde per qualche secondo. Lo segue `followUpdate({onStep})` di `client/net/restart.js`: alla fine ricarica la pagina, oppure restituisce la frase dell'errore.

**Come avviene.** `server/index.js` resta acceso e fa girare il gioco (`server/main.js`) in un thread: per riavviarsi ne apre uno nuovo, che rilegge i file, sulla stessa porta. Tutto si prepara a parte
in `.turbo/prova` (file della versione nuova, dipendenze se cambiate, avvio di prova con `--prova`), quindi quasi ogni guasto arriva prima di toccare il gioco. Poi `git merge --ff-only` e lo scambio di
`node_modules`. Un diario, `.turbo/diario.json`, dice da dove si era partiti: se la versione nuova non parte, o il computer si spegne a metà, si torna indietro senza rete.
Lo stesso se cade nei primi quattro secondi: solo dopo il diario si chiude. Prima di scrivere si confronta il contenuto di ogni file da sostituire con quello pubblicato, perché
`git status` tace su quelli segnati `assume-unchanged` o `skip-worktree`: se uno è diverso ci si ferma e resta com'è. Le pagine hanno `x-frame-options: SAMEORIGIN`, così un altro sito non può
far premere «Aggiorna adesso» da dentro una cornice.
- `server/index.js` che gira può essere di una versione più vecchia di `server/main.js`: `workerData`, i messaggi `ready|fail|restart|stop`, l'opzione `--prova` e il formato del diario si estendono, non si cambiano.
- Un `package-lock.json` riscritto da `npm install` non conta come modifica locale. Ciò che l'aggiornamento toglie e non riconosce finisce in `.turbo/in-salvo`.
- Il repository giusto è `repository.url` in `package.json`, ramo `main`; `updates.raw` cambia l'indirizzo da cui si leggono versione e novità. Nessuna richiesta di rete li può cambiare.

## File propri e file comuni
I file comuni sono identici nei due giochi e non contengono id o nomi di piloti e boss. Ciò che è di un gioco sta qui, e ogni gioco ha il suo:

| File | Che cosa dà |
|---|---|
| `shared/constants-own.js` | `PORT`, `GAME`, `CHARACTERS`, `HATS`, `EYES`, `PLAIN_CHAR` (il pilota di riserva), `BOT_NAMES` (`{pilota: nome}` per quando un pilota corre due volte), `CARD_CHAR` (il campo del pilota preferito nel biglietto da visita), `RIVALS`, `DUEL_PUSH` (`{cilindrata: [tre boss dei mondi, finale, rivincita]}`, l'andatura in più nei duelli). Lo riesporta `constants.js`, che ne ricava `FINAL_RIVAL`, il rivale di ogni terra e il modo per vincere i loro kart. |
| `shared/giro/lines-own.js` | `LINES`, `FAREWELL`, `ADVICE`, `NAMES`: battute, saluti, consigli e nomi delle mosse, per id di rivale. |
| `shared/sim/ai/persona-own.js` | `PILOTS`: il carattere di guida di ogni pilota. |
| `shared/news-own.js` | `NEWS`, in JSON puro dopo `export const NEWS = `; `news.js` lo riesporta, `server/update/check.js` legge il file proprio. |
| `client/game/picks-own.js` | `DEFAULT_PICKS`, `adoptLooks(garage, picks)` (vecchi salvataggi; dove non c'è niente da adottare rende `garage`), `MASTER_LOOK` (aspetto del maestro). Li riesporta `own.js`. |
| `client/ui/words-own.js` | `PILOT` e `PILOTS` (come si chiama chi guida, al maschile), `CREDIT_LINE` ('' = niente), `GARAGE_SELLS`, `GARAGE_KINDS`, `HINT_OWN`, `GIVES` (che cosa aggiunge ogni rarità). |
| `client/audio/versi-own.js` | un verso per ogni id di `CHARACTERS`. |
| `client/ui/howto-own.js` | pagine, voci, «?» e consigli che un gioco aggiunge o cambia. |
| `test/own.js` | ciò che le prove comuni sanno del gioco: chiave del salvataggio, piloti per ruolo, rivali, un vestito. Le prove `*-own.test.js` sono di un gioco solo. |

Ogni voce di `RIVALS` ha `{id, char, body, land, track, cry, voice, fx, dress, den}`, più `she: true` se il boss è una femmina; il finale ha `land: null`. I varchi delle terre, le frasi e l'ordine del podio li ricavano da qui.

I file propri sono anche: la grafica `client/art/*-own.js`, `client/data/`, `client/index.html`, `client/schermo.html`, le icone, `shared/data/medals.js`, `shared/giro/times.js`, `package.json`, `README.md`. `voice` (`banane`, `fuoco`, `bolle`, `rullo`) sceglie mosse (`shared/sim/duel/cast.js`) e suoni (`rivale_<voice>`, `mossa_<voice>`): cambiando pilota non cambia il duello. L'id del rivale resta nel salvataggio e in rete.

`opponents()`, `buildDrivers` e `makeBots` riempiono la griglia anche con pochi piloti: finiti quelli liberi si ripetono, con un altro nome, un altro kart e altri colori.

## Turbo Pixel Kart e Turbo Pets Kart
Il gioco è lo stesso: Turbo Pets Kart è il derivato, coi suoi piloti, rivali, nome e porta. Ciò che cambia sta nei file propri qui sopra; una correzione comune
si fa una volta e si porta identica nell'altro. Qui i piloti sono gli otto di `CHARACTERS`, i boss Ranocchia, Scintilla, Tentacolo e, nel finale, Brunone.

# L'Avventura

Qui i nomi e le forme; ciò che è comune sta nelle sezioni 9-20.

## 21. Tabelle (constants.js, in fondo)
- `KARTS`: i sei di tutti più i sei da vincere, questi con `unlock: {kind: 'rivale'|'finale'|'gemma'|'lan', id?|n?}` e `hint` (come si conquista). Le statistiche sono il punto di partenza
  del pareggio. I bot e le griglie a caso usano `FREE_KARTS`; `KARTS` serve solo a cercare per id. Il kart di un rivale lo guida il rivale anche prima che si vinca.
- `PAINTS` (`metal`: metallizzata), `LIVERIES`, `CHARMS`, `PARTIES`, accanto a `HATS` (`fancy`: elaborato) ed `EYES`: id e nomi di ciò che la grafica sa disegnare. `''` = niente.
  `won`: non si vende, lo danno una gemma, l'Avventura vinta per intero o le dodici reliquie. `HORNS`: i clacson, solo suono (`clacson_<id>` in `sfx-defs.js`); `verso` suona il verso di chi guida (`verso_<char>`, `client/audio/versi-own.js`).
- `LANDS`: tre terre, ciascuna con coppa, arena dei cristalli e rivale. `RIVALS`: chi sfida, dove, col kart e la chiave.
- `TOKENS`: a ogni pista il colore del gettone. `GEMS`: per ogni colore quanti gettoni servono, quali quattro piste, che premio.
- `GIRO_CLASSES`: le quattro cilindrate dell'Avventura. `skill` la bravura come nelle coppe (`CUP_SKILL`), `field` quella degli avversari alla prima e all'ultima gara (`least`: mai sotto), `rival` quella
  del boss, `rematch` quella del boss finale nella rivincita. Si ritoccano solo rilanciando `tools/giro-sim.mjs`.
- `GIRO_PRIZES`: i due premi dell'Avventura, `rivincita` (un titolo) e `tutto` (una tinta).
- `RELIC_PRIZES`: che cosa si ha quando tutte e dodici le reliquie arrivano almeno a `grade`: `prize` ed eventualmente `title`.

## 22. Campagna: `shared/giro/`
Una prova è una stringa `tipo:id`:
`trofeo:<pista>`, `rivale:<rivale>`, `reliquia:<pista>`, `gettone:<pista>`, `cristalli:<terra>`, `gemma:<colore>`, `finale:orso`, `rivincita:orso`.
```
Giro = { v: 1, cc: 50|100|150|200, land, at: {land,x,y,ang}|null,                       // dove si era
         trophies: {pista: true}, rivals: {rivale: true}, relics: {pista: {grade: 1..3, ticks, times?: {cc: tick}}}, tokens: {pista: true}, crystals: {terra: true},
         gems: {colore: true}, final: 0|1|2,                      // 1 = Brunone battuto, 2 = rivincita
         losses: {prova: n}, hinted: bool, seen: [id di scene],   // losses torna a 0 quando si vince
         kept: {rivincita?: true, tutto?: true} }                 // premi avuti con le regole di prima
```
Tutto il resto **si ricava**, non si salva: chiavi, kart, percentuale, prove aperte.
- `events.js` → `EVENTS: [{id, kind, land, target, need}]` (48; `land` null per gemme, finale e rivincita), `eventOf(id)`, `giroClass(cc)` (la riga di `GIRO_CLASSES`; sconosciuta: 100),
  `eventConfig(id, {cc, players, seed, race, drivers, losses, trophies}) → config di createRace` (compresi `rules`, avversari e la cilindrata, la stessa in tutte le terre; `losses`: sconfitte di fila, ammorbidiscono boss e avversari; `trophies`: trofei già vinti, senza vale l'ordine naturale), `fieldOf(id, {cc, players, seed, trophies, losses})` → solo gli avversari, `relicTimes(trackId, cc) → [zaffiro, oro, platino]`,
  `crystalSeconds(land, cc, persone)`, `gemCup(colore) → {id, name, tracks}` da dare a `createCup({cup, cls, drivers})`; per ogni gara `eventConfig` riceve `race: cup.raceN` e `drivers: cup.grid()`.
  I tempi stanno in `times.js`, scritto da `tools/giro-tempi.mjs` coi tempi delle persone simulate: zaffiro su chi corre lì alla sua cilindrata (8 volte su 10), platino sul bravo (3 su 10, contando le casse che lascia come prese), oro in mezzo, ma sempre abbastanza largo da saltare una cassa.
  I cristalli vanno per arena e cilindrata: a 50cc sono misurati sul principiante, dalle 100 in su sul medio, e a chi ha imparato il giro
  (`createDriver(…, {knows: true})`) avanza di solito almeno il 10% del tempo. Si rilancia quando cambiano piste, casse, cristalli o velocità dei kart; `--solo cristalli` lascia com'è la tabella delle reliquie.
- `rules.js` → `newGiro()`, `cleanGiro(v)`, `isOpen(giro, id) → {open, why}` (`why`: la frase per il portale chiuso), `landOpen(giro, land) → {open, why}`, `openEvents(giro) → [id]`,
  `closedEvents(giro) → [{id, why}]`, `statusOf(giro) → [{...prova, open, why, done}]`, `doneOf(giro, id) → 0..3`, `won(outcome, idx) → {ok, grade, ticks}`,
  `applyEvent(giro, outcome, idx) → {giro, gained: [Reward], opened: [id]}`, `kartsOf(account) → [id]` (solo quelli vinti), `keysOf(giro)`, `tokensOf(giro, colore)`, `percent(giro)`,
  `relicsAt(giro, grado) → 0..12` (quante reliquie almeno di quel grado), `relicsGrade(giro) → 0..3` (il grado che hanno tutte e dodici),
  `isStuck(giro, id)` (tre sconfitte di fila, contando l'ultima; vale anche dopo la proposta e a 50cc), `suggestCc(giro, id) → cc|null` (la cilindrata subito sotto, su una prova mai vinta), `refuseCc(giro)`, `setCc(giro, cc)`, `nextGrade(giro, trackId, cc)`.
- **Cilindrata**: l'Avventura è una sola, `cc` si cambia quando si vuole e una vittoria vale uguale a ogni cilindrata. `losses` conta solo su una prova mai vinta.
- **Premi dell'Avventura** (`GIRO_PRIZES`): `honorsOf(giro|null) → ['rivincita', 'tutto']`, ricavati dal Giro (`final` 2; tutte le 48 prove) e da `kept`. `applyEvent` li dà quando scattano.
- **Salvataggi di prima** (`cleanGiro`): `pace` (o `run`) diventa `cc` (50, 100, 150, 200); da `by` restano i tempi delle reliquie per cilindrata, in `times`, e in `kept` il titolo e la tinta già avuti
  (le 16 prove della storia vinte a Difficile o a 200cc danno il titolo, a 200cc anche la tinta); poi `pace`, `run`, `runs` e `by` si tolgono. Nessuna vittoria si perde.
- **Premi delle dodici reliquie** (`RELIC_PRIZES`): si contano sempre sul Giro intero, a qualunque cilindrata, e `applyEvent` li dà nel momento in cui il grado comune sale: l'articolo di ogni grado raggiunto, poi
  `{kind: 'titolo', id: 'imprendibile', n: 1, total: 1}`. Chi salta l'oro li riceve tutti insieme. Nel salvataggio non c'è scritto niente: possesso e titolo si ricavano dalle reliquie.
- `words.js` → `giroWords[kind](reward) → [testo intero, testo corto]`, per la ricevuta e per chi racconta un premio. `tokenGoal(reward)`: sotto a un gettone, a che cosa serve se è il primo del suo colore, poi solo il conto; `tokenHint(reward)`: dove si prendono gli altri, solo col primo. `classText(cc)`: che cosa comporta una cilindrata; `slowerText(cc, id)`: che cosa cambia in quella prova quando si propone di scendere a `cc` (tempi della reliquia, secondi dei cristalli, boss o avversari); `relicsLeft(n)`: dal 101% in poi, a che punto sono le reliquie di platino.
- Per avviare una prova: `createLocalSession(eventConfig(id, …))` e nell'esito `context: {event}` (sezione 11), più `cup: {id, cls, race, last}` e `table` per le gemme. Il resto lo fa `applyOutcome`.
- `lines.js` → `linesOf(rival, 'prima'|'vinto'|'perso', level) → [battute]`, al massimo 90 lettere l'una.

Apertura:
| Prova | Si apre con |
|---|---|
| trofeo | la terra aperta e `need` trofei di quella terra: 0, 0, 1, 2 nell'ordine della coppa |
| rivale | i 4 trofei della terra |
| reliquia, gettone, cristalli | il rivale di quella terra battuto |
| terra 2, terra 3 | la chiave del rivale precedente |
| gemma | tutti i gettoni di quel colore: 4, oppure i 3 viola dei cristalli |
| finale | le 3 chiavi |
| rivincita | finale vinto e 12 reliquie di qualunque grado |

- **Vittoria:** `rank === 1` tra tutti; il gettone chiede anche `letters === 3`, i cristalli `crystals === CRYSTALS`, la reliquia almeno il primo tempo.
  Gemma: quattro gare di fila con la coppa normale (`createCup`), vince chi è primo in classifica finale; il conto si fa sull'esito con `context.cup.last`. L'esito vale solo se pista, regole e giri sono quelli della prova, e mai in LAN.
  Ciò che si è già preso resta aperto; perdere rifacendolo non conta tra le sconfitte.
- **Percentuale:** 48 traguardi uguali (12 trofei, 3 rivali, finale, rivincita, 12 reliquie, 12 gettoni, 3 cristalli, 4 gemme), per difetto. 101 con tutto e 12 reliquie almeno d'oro, e lì si ferma: il platino non la alza.
- **Cilindrata:** si cambia dalla schermata iniziale e dalla pausa; dopo tre `losses` su una prova mai vinta `suggestCc` propone di scendere di una, finché non si rifiuta (`hinted`): lo dicono il pulsante e, in cima all'esito, che cosa cambia.
- **Consiglio sul boss:** con `isStuck` l'esito di un duello perso aggiunge l'azione `advice`; prima non se ne parla. Rifacendo un boss già battuto, dove `losses` non conta, valgono le tre sconfitte di fila da `begin()`.
- **Riprovare:** un tasto dai risultati, senza ripassare dalla terra né rivedere battute.
- Strumento: `node tools/giro-sim.mjs --proprie --dettaglio` corre tutte le prove con persone simulate e risponde BUONO o NON BUONO; gli obiettivi sono nella tabella `GOAL`
  (principiante a 50cc: gare ≥ 60%, duelli ≥ 50%; medio a 100cc: gare 15-40% al primo tentativo; bravo a 150cc). Senza `--proprie` misura ogni livello a ogni cilindrata (`--cilindrate`).
  Le persone stanno in `tools/drivers.mjs`: `createDriver(livello, race, idx, seed, {knows, route})` cerca da sé lettere, casse e cristalli; `knows`: nei cristalli segue il giro che gli riesce meglio (`learn`, da passare come `route` se si corre tante volte). `test/giro/taratura.test.js` tiene d'occhio tempi e duelli.

## 23. Mosse dei rivali: `shared/sim/duel/{banane,fuoco,bolle,rullo}.js`
Interfaccia nella sezione 14.
Nei duelli, tre mosse per serie, una in più da 150cc in su (`fury`); l'ultima è quella grossa.
| `voice` | Davanti | Davanti, grossa | Dietro (grossa) | Finché riprende fiato (`winded`) | Rivincita | Entità nuove |
|---|---|---|---|---|---|---|
| `banane` | due bucce | «Honk!» che sterza chi è vicino e tre bucce a ventaglio | carica in scatto (più lunga) | larghissima in curva | quattro mosse, «Honk!» ogni volta | nessuna |
| `fuoco` | scia di fuoco | scia che taglia la strada e due palle all'indietro | tre palle di fuoco (cinque), col naso che fuma | senza turbo | quattro mosse, palle a ogni scia | `scia` |
| `bolle` | tre bolle | inchiostro e cinque bolle | tre bolle in avanti (cinque) | largo e scivoloso sull'asciutto | quattro mosse, inchiostro ogni volta | `bolla` |
| `rullo` | si gonfia, spinge via chi tocca e semina cuscini | lo stesso, più a lungo | da vicino rotola addosso, da lontano tira cuscini | nessun punto debole gratis: si ferma solo se si schiva tutta la serie | la mossa grossa davanti è un tonfo, con un'onda che si salta, poi scatta via seminando; ancora più robusto | `cuscino`, `onda` |

Il repertorio `rullo` è robusto (`tough`) e all'ultimo giro ha più fretta. Fuori dai duelli restano le mosse di base: `banane` il grido e una buccia o la carica, `fuoco` scia o tre palle, `bolle` inchiostro e bolle, `rullo` si gonfia.

Bolle e cuscini tirati in avanti vanno nella corsia in cui era la persona alla partenza del primo (`d.aim`, `laneSpot` in `steer.js`, `slideTo` in `entities.js`): arrivano dopo 1,2 s,
e ci si sposta una volta sola. L'onda non riprende chi le è già passato dentro.

Tutti spostano o rallentano, nessuno butta nel vuoto chi poteva restare in strada (`shove.js`).
- `duel/setup.js` → `duelConfig({rival, level, cc, skill, players, seed}) → config di createRace`, `rivalPlayer(id, {skill, as}) → pilota` col suo vestito.
- `client/game/duel.js` → `duelTalk(rival, level)` (il `job.duel` della sezione 14).
- Un duello si avvia come ogni altra prova, con `flow.giro.play('rivale:rana')` (sezione 28).
- `shared/giro/lines.js` → `linesOf`, `adviceOf(rival)`, `moveNames(rival)`.
- Misura: `node tools/duelli.mjs` (persone simulate in `tools/drivers.mjs`). Chi cambia una mossa o la velocità dei kart la rilancia e ritocca `top`, la tabella [bravura, cilindrata] del rivale.
  Le quote attese stanno nella tabella `GOAL` di quel file, per cilindrata e persona. Non va bene nemmeno un rivale che sparisce: conta quanto sta fuori tiro e quanto tace; `--cc=200` corre a 200cc con avversari e boss di quella cilindrata.

## 24. Garage: `shared/garage.js`, `client/ui/garage.js`
- `ARTICLES: [{id, kind: 'paint'|'livery'|'charm'|'horn'|'party'|'hat'|'eyes'|'rarity', name, price: chiave di PRICES|null, won?: frase}]`. `price: null` = si conquista, e `won` dice come.
  `wonHow(account, id)`: la stessa frase con a che punto si è, dove si può contare. Le rarità sono per pilota: id `rarity:<pilota>:<1..4>`.
- `stateOf(account, id) → 'mio'|'vendita'|'premio'`, `isOwned(account, id)`, `canBuy(account, id) → {ok, price, why}`, `buy(account, id, char) → account` (puro: toglie monete, aggiunge a
  `garage` e lo mette addosso a `char`), `wear(account, char, campo, valore) → account`, `lookFor(account|null, char) → Look` (solo ciò che si possiede). Rarità in ordine.
- Ciò che danno le gemme si ricava da `giro.gems`, i due dell'Avventura da `honorsOf(giro)`, ciò che danno le reliquie da `relicsGrade(giro)`, lo shiny dalle caselle (`shinyOf(account, char) → {done: [pista], total, ready}`): niente di tutto questo si scrive in `garage.owned`.
- Tutto ciò che già esiste resta in vendita come gli altri articoli, tranne «Niente» e «Normali»; chi lo stava usando al primo avvio lo possiede.
- L'aspetto è **per pilota**: `garage.looks[char]`. Cambiare pilota cambia vestito. `profile.picks[n]` tiene pilota e kart; il `Look` si aggiunge con `lookFor(account, char)`.
- I bot si vestono come oggi (cappelli e occhi a caso) e restano Comuni, mai shiny.
- Rarità da dietro: niente, sciarpa verde, mantellina blu, mantello viola con spilla, mantello d'oro con scintille. Epica e Leggendaria hanno anche l'aura, la Leggendaria la scia di polvere (sezione 4). Shiny: rotazione dei colori del corpo, in `client/art/dress.js` (le tinte di ciascuno sono il campo `shine` di `PILOTS`).
- Provare addosso: anteprima con `art.kart` e il `Look` provato, più il giro di prova su una pista vuota che non paga nulla.

## 25. Passaporto: `client/ui/passport.js`
`app.go('passport', {page})`, `page`: `io` (quattro numeri grandi e il titolo), `numeri`, `imprese`, `medaglie`, `bacheca`. Legge solo l'account; cambia solo `title`.
- Percentuale del Giro e kart vinti arrivano da `giroFor(account) → {giro, karts, honors, relics}` in `client/game/own.js`: lo stesso dato finisce nel biglietto da visita in LAN (sezione 17).
- Dalla pagina delle medaglie `flow.trialOn(trackId)` apre subito la prova a tempo a 150cc su quella pista.
- Prova nel browser: `node test/menu/prova-passaporto.mjs`.

## 26. Kart da vincere
Disegno in `client/art/karts-prize.js`; pezzi comuni in `kart-parts.js`, montaggio e tabella `MOUNT` (perno dello sterzo, base dell'antenna, orlo del mantello) in `karts.js`.
Un kart entra in `KARTS` quando ha modello, posto per il pilota, punto dell'antenna e attacco del mantello. Chi elenca i kart usa `FREE_KARTS`, più quelli vinti dall'account.
Nella scelta del pilota i kart non ancora vinti si vedono in ombra col loro `hint` e non si selezionano; in LAN con `lend` si selezionano tutti.

## 27. Shiny e versi

- `client/ui/shiny.js`. `shinyNote(account, char, tracks, setup) → testo` è la frase prima del via, vuota se la gara non vale o il pilota è
  già shiny: la usano le regole della gara singola e la stanza LAN (`roomSetup(settings, persone)` ne ricava le condizioni, bot compresi).
  `drawShinyNote(ctx, art, testo, x, y, w)` la scrive con la stellina.
- `createShinyParty(app) → {open, watch(rewards), update(dt), draw(ctx), reset()}`: festa sopra alla tabella d'arrivo. `watch` si chiama a
  ogni fotogramma, perché in LAN i premi arrivano dopo la tabella. Una casella: scheda di 4,2 s. L'ultima: il pilota cambia colore a tutto
  schermo e «Accendilo adesso» lo indossa. Finché `open` è vero la tabella non ascolta i tasti. Gli ospiti non hanno caselle né festa.
- `client/audio/voices.js`: `createVoices() → {hear(events, frame, locals, dt) → {k, char, local}|null}` dice chi fa il suo verso (`verso_<char>`): uno
  alla volta, almeno 13 s fra due (chi vince non li aspetta) e 45 s per lo stesso pilota, solo se è vicino a chi guarda. Ricava tutto dagli eventi della gara, che in LAN arrivano
  già: niente messaggi in più. In gara i piloti non hanno fumetti: coprivano la strada. Niente versi in duelli e terre.

## 28. L'Avventura da giocare: `client/game/campaign.js`
`app.flow.giro = createCampaign({app, flow, people, about, local, seed})` tiene il percorso dell'account attivo: l'Avventura si gioca da soli; regole e premi restano nella sezione 22.
```
menu → giro → driver → giro-intro (solo la prima volta) → land → race → esito → [finale] → [prize] → land
```
- Metodi: `giro` (il Giro dell'account, sezione 22), `code`, `home()`, `enterHome()` (chiude gli altri schermi di una partita in compagnia e mette da parte i posti presi, che si ritrovano tornandoci: qui guida uno solo, con qualunque dispositivo), `begin({choose})`, `ready(cc)`, `land()`, `setCc(cc)`, `play(prova, again)`, `hero`. Tutte le prove passano da `play`, gemme e duelli compresi;
  `again` riparte senza sorvolo né battute. Chi ha già visto la presentazione (`seen: 'intro'`) da «Riprendi» entra dritto nella terra.
- Prove facoltative: la prima apertura `prove` ha `first: true` e `shown()`, e la scena spiega a che cosa servono. Quando si vede si segna `seen: 'prove'`. Un salvataggio
  con un boss già battuto e senza quel segno la trova in `land()`, prima della terra; chi ha già preso tutto no.
- Funzioni pure: `prizesOf(rewards)` (premi con una scena), `openings(prima, dopo)` (che cosa si è aperto), `goalOf(giro)` (prossima tappa),
  `headline(prova, outcome, riga, cc, ciò che si aveva già)` e `gradesOf(…)` (esito di gettoni e reliquie), `totals`, `landShare`, `eventsIn(terra)`, `guideOf(giro)`.
- L'esito di una gara legge `out.headline = {text, good, quip}` (`quip`: accanto resta la targhetta della gara) e `out.grades = [{name, ticks, on, mine}]` (`relic-card.js`); li scrive `job.actions`.
- Tempi di una reliquia (`client/ui/relic-goals.js`): `job.goals = [{grade, ticks}]` sono i tre della presentazione, accanto al nome della pista; `session.goal`, da `nextGrade`, è il solo
  che si vede in gara, sotto al cronometro (col tocco accanto, perché sotto c'è la mappa). Passato quel tempo si spegne; col platino non c'è. In questa prova i tempi sul giro non si mostrano.
- Un premio `trofeo` porta `n` e `total` del suo mondo (1 su 4), non dell'Avventura intera. Le frasi di trofei e piste aperte stanno in `shared/giro/words.js` (`trophyCount`, `trophyGoal`, `trackOpened`);
  `client/ui/story.js` disegna la striscia della storia (`drawStory`), il segno del boss e la freccia.
- `app.go('prize', {prizes, opened, next(), again})`: una scena per premio, poi una per apertura. Senza parametri riprende da dov'era: serve al ritorno da «Provalo ora» (`flow.tryOut(pilota, back)`).
- **Prima schermata:** una panoramica, le prove si scelgono guidando: percentuale, mondi, reliquie per grado, gemme; prima del finale le chiavi e la prossima prova, dopo le prove rimaste e il loro elenco, al 100% che cosa manca al 101%.
- **Titolo appena vinto:** nessuno si mette da solo accanto al nome, si sceglie dal Profilo. «Giramondo» lo racconta la tabella d'arrivo, come gli altri obiettivi: il podio non ne parla. Quelli dell'Avventura e delle reliquie li dice la scena del premio.
- `app.go('finale', {level: 1|2, next()})`: podio in pista coi rivali; il livello 2 aggiunge i saluti di tutti e i conti. Il podio del renderer accetta fino a cinque piloti.
- Coppa di una gemma: `flow.cup` con in più `next()` (gara seguente) e `finish()` (pulsanti dell'ultima classifica).
- Varchi: nella guida (`land-guide.js`) una prova vinta ha il segno di fatto e il suo `mark` (grado della reliquia, preso, battuto, vinta).
- Prova dal vivo di cilindrata e premi: `node test/menu/prova-cilindrata.mjs [cartella]`.
- Prova dal vivo delle spiegazioni: `node test/menu/prova-spiegazioni.mjs [cartella]`.
- Prova dal vivo: `node test/menu/prova-giro.mjs [cartella] [corta|finale|tutto] [cilindrata] [bravura]`. `giro-pilota.js` guida nelle terre e in gara mandando solo comandi.
