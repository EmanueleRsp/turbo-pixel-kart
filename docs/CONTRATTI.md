# Contratti tra i moduli

Gioco di kart in pixel art nel browser: JavaScript puro (moduli ES), **nessun build, nessun framework,
nessun file grafico o audio esterno** (tutto generato da codice). Node ≥ 20 serve i file e ospita la LAN.
Materiali originali: niente nomi, musiche, sprite o loghi di giochi esistenti. Testi per il giocatore in italiano
corretto (accenti compresi). Identificatori di dominio in italiano o come in `shared/constants.js`, meccanica in inglese.

`shared/constants.js` e `shared/math.js` sono la fonte unica: si importano, non si ricopiano e non si modificano.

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
- `getTrack(id, {mirror=false}={}) → Track` (costruita una volta e messa in cache; per id di piste e arene)
- `hazardState(h, tick) → {x,y,z,ang,active,scale}` posizione deterministica di un ostacolo mobile, funzione pura del tick.
- `surfAt(track,x,y) → SURF` (fuori dal mondo: VOID).
- `trackPreview(id) → {pts:[[x,y]...] in 0..1}` leggero, senza costruire la griglia, per i menu.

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
  decals: [{kind:'finish'|'arrow'|'conveyor'|'crack'|'puddle', x,y,ang,w,l}], // solo grafica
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
config = { trackId, mode: MODE.*, cc: 50|100|150|200, laps?, mirror?, seed, items: true|false, waitAll?,   // waitAll: aspetta tutti gli umani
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
- La gara finisce (`FINISHED`) quando tutti gli umani hanno finito (gli altri si classificano per progresso) o 45 s dopo il primo umano (mai per tempo con `waitAll`, usato sullo stesso schermo).
  Da lì la classifica è congelata: chi taglia il traguardo dopo non cambia ordine né punti.
  Chi ha finito continua a guidare da solo (bot) ed è intoccabile.
- `snapshot()/applySnapshot()` round-trip esatto di tutto lo stato mutabile (tick, phase, karts, entities, boxes, coinsT, rng.s, …), non della pista.

`kart.js` → `createKart(player, idx, race)`, `stepKart(race, kart, input)` (solo fisica del singolo kart: usata anche per la
previsione in LAN, quindi dipende solo da kart, input e pista e può essere rieseguita), `applyBoost(race,kart,kind)` (kind in BOOSTS),
`hitKart(race, kart, kind, {by, item}) → bool` con kind `'spin'|'tumble'|'squash'|'zap'` (gestisce invulnerabilità, perdita monete e palloncini, eventi; false se immune),
`dropRespawn(race,kart)`, `kartMaxSpeed(race,kart)`, `isUntouchable(kart)`.

`Kart` (solo dati semplici, tutti i timer in tick):
```
idx, id, name, char, body, color, bot, skill,
x,y,z, vx,vy,vz, ang, steer (levigato), speed (con segno, lungo l'avanti), surf, onGround,
drift: -1|0|1 (direzione), charge, driftLv 0..3, hopT, gliding, pitch (-1..1 in planata), trickOk (finestra per l'acrobazia), trickT, 
boostT, boostMul, boostKind, slipT (carica scia), antigrav,
spinT, spinKind ('spin'|'tumble'|'squash'), invT (invulnerabile dopo un colpo), squashT, 
starT, shrinkT, bulletT, inkT, ghostT, plantT, pepperT (peperoncino d'oro attivo),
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
(predefinito: bucce indietro, dischi avanti). Finito il primo slot, il secondo avanza.
`Entity = {eid, type, x,y,z, vx,vy,vz, ang, owner, ttl, state, target, r, t}` solo dati semplici.

`ai.js` → `initBot(race,kart)`, `thinkBot(race,kart) → input`.

### Eventi `race.emit(type, {k, ...})` → `{type, k, x, y, ...}` (k = indice del kart, −1 se nessuno)
countdown{n} go rocketStart stall hop driftStart driftLevel{lv} miniTurbo{lv} boost{kind} trick land bump{k2,pow} wall{pow} fall{surf} respawn
slipstream glideStart glideEnd antigravBoost{k2} boxHit{box} itemGot{item} itemUse{item,back} itemHit{by,item,kind} blocked{item} coin coinsLost{n}
explosion shellBounce entityGone{etype} lightning ink{by} starStart starEnd bulletStart bulletEnd horn steal{from,item} plantBite
lap{lap,time} finalLap finish{rank,time} wrongWay raceOver balloonLost{by} balloonStolen{from} eliminated redWarning{dist} blueWarning{dist}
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
renderer.render(frame, views, dtSec)      // views: [{kartIdx, x,y,w,h, lookBack:bool, mode?:'chase'|'orbit'|'flyover'|'podium', t?}]
renderer.handleEvents(events)             // particelle, scuotimento, lampi
renderer.setCalm(on)                      // «meno scosse e lampi»: niente scosse né lampi
renderer.project(viewN, x,y,z) → {sx,sy,scale,visible}
```
Software: suolo Mode 7 per riga su un Uint32Array con **profondità per pixel**; pareti come quadrilateri verticali con texture; sprite come cartelloni
ordinati e provati contro la profondità; fondale con parallasse legato all'angolo; nebbia/oscurità con la distanza a gradini di palette; ombre; scie di derapata,
polvere, scintille colorate per livello, fiamme del turbo, stella arcobaleno, sagoma piccola col fulmine, palla razzo, aliante in planata.
Per i suoni e il HUD ci pensano altri. Il renderer finisce con putImageData sull'area della vista: il HUD disegna dopo, sullo stesso ctx.

## 5. Grafica: `client/art/`
`index.js` → `createArt() → Art` (sincrona e leggera; il pesante è pigro e in cache). Sprite = `{w,h,px:Uint32Array (ABGR little-endian, alfa 0 o 255), ax, ay (punto d'appoggio), ppu (pixel per unità di mondo)}`
```
art.kart(char, body, color?) → {angles: KART_ANGLES, frames: Sprite[24], lean: {l: Sprite[24], r: Sprite[24]}}  // frame 0 = visto da dietro; i = giro orario di i*15° del kart rispetto alla telecamera
art.kartAt(char, body, i) → Sprite  // solo l'angolo i, senza preparare gli altri: per le caselle dei menu
art.entity(type, t) → Sprite        // ENTITY_TYPES + 'scatola' (scatola oggetti), 'monetapista', 'orbita_<item>'
art.scenery(kind) → Sprite          art.hazard(kind, t) → Sprite
art.fx(name) → Sprite[]             // scintilla1..3, polvere, fumo, fiamma, stella, schizzo, esplosione, fulmine, vento, nota, inchiostro
art.glider(char) → Sprite[24]       art.balloon(color) → Sprite
art.ground(theme) → {mats: {[SURF]: Uint32Array(64*64)}, matsVoid?: [Uint32Array] (animazione), kerb:[c1,c2], line: colore, edgeLine: colore, fog: colore}
art.wall(tex) → {w,h,px}            art.backdrop(theme) → {sky:{w,h,px}, layers:[{w,h,px,parallax,y}]}  // larghezze ripetibili, un giro completo = larghezza intera
art.icon(itemId, size=24) → canvas  art.portrait(char, size=32) → canvas   art.logo() → canvas  art.cup(cupId, rank?) → canvas
art.toCanvas(sprite) → canvas (in cache)
art.text(ctx, str, x, y, {color='#fff', shadow='#000', scale=1, align='left'|'center'|'right', font:'small'|'big'}) → larghezza
art.measure(str, {scale,font}) → px
```
Il carattere bitmap copre A-Z a-z 0-9, punteggiatura, àèéìòù ÀÈÉÌÒÙ, ° ′ ″ → ← ↑ ↓ ★ ♥ ©. Kart e piloti sono solidi convessi disegnati pixel per pixel a 24 angoli all'avvio (ombre a gradini, contorno scuro, palette ridotta).

## 6. HUD e audio: `client/ui/hud.js`, `client/audio/`
- `createHud(art) → { draw(ctx, frame, session, views, dt), handleEvents(events, session), reset(track, session) }`: posizione, giro, tempo, monete, due slot con roulette,
  minimappa, avvisi (contromano, disco in arrivo), conto alla rovescia, ultimo giro, inchiostro sullo schermo, classifica laterale coi ritratti, palloncini e tempo in battaglia, arrivo.
  Si adatta a viste intere (480×270), a metà (480×135) e a quadranti (240×135). `view.player` (0..3) è il giocatore locale della vista: a schermo diviso ne mostra la targhetta G1..G4 nel suo colore.
  `drawOverview(ctx, frame, session, area)`: mappa e classifica nel quarto riquadro quando si gioca in tre. `setTouch(bool)`: disposizione per i comandi a tocco, con la classifica in fila sotto gli oggetti.
- `audio/index.js` → `createAudio() → { unlock() (gesto utente), music(key|null, {final:bool}), jingle(name), sfx(name,{vol,pan,rate}), handleEvents(events, session, frame), updateEngines(frame, localIdxs), stopEngines(), setVolumes({music,sfx}), suspend(), resume() }`.
  Chiavi musica: `menu`, `lobby`, `podio`, i temi delle piste, `battaglia`, `stella`. Musica chiptune originale composta a codice con sequencer WebAudio.

## 7. Menu e flusso: `client/index.html`, `client/style.css`, `client/main.js`, `client/ui/*`, `client/game/*`
Tutto disegnato sul canvas in pixel art, con tastiera, mouse, gamepad e tocco. `client/game/input.js` → `createInput(canvas)`:
`read(n, {waiting}) → input` del giocatore n, `menu(n?) → {up,down,left,right,ok,back,pause}` a fronte singolo (di tutti, o del solo giocatore n), `pointer()`,
`device` (ultimo usato: `keyboard|mouse|pad|touch`), `devices()` (dispositivi presenti col loro menu), `on({gesture, blur, hotkey, pad})`.
Posti del multigiocatore locale: con `seated` acceso ogni giocatore ha il suo dispositivo in `seats` (`k0` WASD, `k1` frecce, `p0..p3` gamepad; fino a `MAX_LOCAL` = 4); spento, tutti i dispositivi comandano il giocatore unico.
`missing` elenca i giocatori il cui gamepad è scollegato: la gara locale va in pausa e il gamepad, tornando, riprende il suo posto. In LAN `seated` è spento: un giocatore per computer.
Schermate nuove: `players` (chi gioca); `app.go('main', {page: 'solo'|'local', sel})`, `app.go('howto', {page, from})`.
Salvataggi in `client/game/save.js` (localStorage versionato e tollerante): opzioni, trofei, record, fantasmi.
`main.js` crea art, audio, renderer, hud, input e guida le schermate. La lobby LAN sta in `client/ui/lobby.js` (di H) con
`createLobbyScreen({art, audio, input, save, startNetRace(session), exit}) → {enter(), update(dt), draw(ctx), leave()}`: è l'interfaccia di TUTTE le schermate.
Dopo una gara in rete `main.js` torna alla stessa schermata lobby (la connessione resta aperta).

## 8. Rete: `server/`, `shared/net/`, `client/net/`
Server autorevole a 60 tick che fa girare lo stesso `createRace`; istantanee a 30 Hz; il client prevede il proprio kart (`stepKart`) e riconcilia,
e mostra gli altri nello stesso istante, estrapolandoli; chi guarda soltanto li vede interpolati. Una sala per server: il primo entrato è l'ospite e sceglie modo (gara singola, coppa, battaglia), pista, cilindrata, bot, oggetti, specchio;
gli altri scelgono pilota e kart e si dichiarano pronti. Chi si scollega in gara diventa bot e può rientrare col suo gettone; chi arriva a gara iniziata guarda e gioca la successiva.
Il server stampa gli indirizzi LAN e li mostra nella lobby. Il server non si fida di nulla: valida, limita dimensione e frequenza dei messaggi, non serve file fuori da client/ e shared/.

## Prove
`npm test` → `test/<modulo>/*.test.js` con `node:test`. Controlli visivi con `node tools/shot.mjs` (vedi l'intestazione del file): guarda davvero le immagini con Read.
