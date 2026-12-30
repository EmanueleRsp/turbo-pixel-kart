<p align="center">
  <img src="docs/media/logo.png" alt="Turbo Pixel Kart" width="560">
</p>

<p align="center">
  <b>Corse di kart in pixel art.</b><br>
  Si gioca da soli, fino a quattro sullo stesso schermo o fino a dodici in LAN. Gira nel browser e si avvia con un comando.
</p>

<p align="center">
  <img src="docs/media/copertina.webp" alt="Cinque spezzoni di gara: prato, spiaggia, vulcano, città al neon e autostrada tra le stelle" width="900">
</p>

<p align="center">
  <b>12</b> piste · <b>3</b> arene · <b>16</b> piloti · <b>12</b> kart, sei da vincere · <b>27</b> oggetti · <b>0</b> file di grafica o audio: li crea tutti il codice
</p>

## Come si avvia

Serve [Node.js](https://nodejs.org) 20 o più recente.

```sh
git clone https://github.com/EmanueleRsp/turbo-pixel-kart
cd turbo-pixel-kart
npm install
npm start
```

Apri **<http://localhost:4242>** e premi Invio.

### Aggiornarlo

Quando esce una versione nuova lo dice il gioco, in **Extra → Versione e aggiornamenti**: dal computer che ospita si preme **Aggiorna adesso** e dopo qualche
secondo la pagina si ricarica da sola. I salvataggi non si toccano, e se qualcosa va storto resta la versione di prima.

A mano, col gioco spento: `git pull --ff-only`, `npm install`, `npm start`.

Per saperlo il server legge due file da questo repository, all'avvio e poi una volta al giorno, senza mandare nulla su chi gioca. Il
controllo si può spegnere in **Versione e aggiornamenti**.

## L'Avventura

<p align="center"><img src="docs/media/terre.webp" alt="Un kart attraversa Valle Verde, il Mondo 1, e un portale lo risucchia dentro la pista" width="720"></p>

Una storia da giocare da soli. Si guida in tre mondi e si entra nelle prove dai portali: basta fermarsi davanti.

- **Trofei**: arriva primo. Quando ne hai quattro, puoi sfidare il boss di quel mondo.
- **Boss**: una gara uno contro uno, con le loro mosse speciali. Chi li batte vince il loro kart e la chiave per andare avanti:
  **Ranocchia** nella sua capanna sullo stagno, **Scintilla** nella fucina, **Tentacolo** nel batiscafo.
- **Corse reliquia**: tre giri contro il tempo, che si ferma quando rompi le casse. Si vincono zaffiro, oro o platino.
- **Sfide TPK e Sfide cristalli**: nelle prime raccogli le lettere T, P e K e vinci la gara, nelle seconde raccogli 20
  cristalli prima che scada il tempo. Coi gettoni vinti si aprono le quattro Coppe Gemma.

Con le tre chiavi si apre il fortino di tronchi di **Brunone**, il boss finale. Con 12 reliquie puoi chiedergli la rivincita.

Scegli solo la **cilindrata**: 50cc, 100cc, 150cc o 200cc, tutte aperte da subito. Vale in tutta l'Avventura e decide anche quanto sono
bravi gli avversari: facili a 50cc, normali a 100cc, difficili a 150cc e 200cc. La cambi dalla prima schermata o dalla pausa, e una prova
vinta vale uguale a ogni cilindrata. Dopo tre sconfitte di fila su una prova mai vinta, il gioco propone di scendere di una cilindrata.

Chi vince la rivincita con Brunone ha il titolo «Fuoriclasse»; chi vince tutte le prove ha la tinta «Cangiante», che cambia colore mentre
corri. Altre due tinte e un titolo vanno a chi porta tutte e 12 le reliquie a oro e poi a platino. Queste tinte e questi titoli non si comprano.

## Il Garage e il Profilo

Nel **Garage** vesti i piloti con le monete guadagnate in gara: cappelli, occhi, tinte, livree, portafortuna, clacson, feste d'arrivo
e rarità. Tutto si può provare prima di comprarlo, anche in pista. L'aspetto non cambia le prestazioni.

Il **Profilo** raccoglie vittorie, sfide con gli altri giocatori, dodici obiettivi che danno un titolo da mettere accanto al nome, quattro
medaglie a tempo per pista (per l'ultima si batte il fantasma del maestro) e una bacheca coi premi vinti e quelli che mancano. In LAN
scegli il nome di un altro giocatore per vedere il suo profilo e il conto delle sfide tra voi due.

## In pista

| | | | |
|:-:|:-:|:-:|:-:|
| ![](docs/media/prato.webp) | ![](docs/media/spiaggia.webp) | ![](docs/media/fabbrica.webp) | ![](docs/media/bosco.webp) |
| **Prato Lucente** | **Spiaggia Corallo** | **Fabbrica Ingranaggi** | **Bosco Stregato** |
| ![](docs/media/ghiaccio.webp) | ![](docs/media/vulcano.webp) | ![](docs/media/neon.webp) | ![](docs/media/stelle.webp) |
| **Vetta Ghiacciata** | **Canyon Vulcano** | **Metropoli Neon** | **Autostrada Stellare** |
| ![](docs/media/rovine.webp) | ![](docs/media/laguna.webp) | ![](docs/media/scalo.webp) | ![](docs/media/crinale.webp) |
| **Rovine Sospese** | **Laguna del Faro** | **Scalo degli Scambi** | **Discesa del Crinale** |

Le strade di tutte le piste sono larghe: ci stanno circa nove kart affiancati. In pista ci sono presse, granchi, fiammate, lastre di
ghiaccio, tratti in antigravità e una planata tra i pianeti. Ogni pista ha le sue scorciatoie: per alcune serve un peperoncino.

Le piste cambiano a ogni giro: un avviso compare poco prima. In alcune cambia anche la strada, soprattutto nella **Coppa Bussola**: l'acquedotto crolla, la
laguna si svuota, lo scalo apre ogni volta una via diversa e dalla montagna si scende per tre versanti. I cartelli con la freccia
indicano dove passare, le transenne dove è chiuso.

## Chi guida

<p align="center"><img src="docs/media/piloti.webp" alt="I sedici piloti sui loro kart, che ruotano" width="760"></p>

I piloti sono sedici, quindi in gara il computer non ne usa mai due uguali. Ogni pilota e ogni kart hanno velocità, scatto, peso, sterzo e
tenuta propri. Quando li guida il computer hanno anche un carattere: Brunone cerca il contatto, Mascherino devia per ogni
moneta, Fiammella taglia per le scorciatoie, Ghiacciolo si tiene l'oggetto come scudo.

## Gli oggetti

<p align="center"><img src="docs/media/oggetti.png" alt="I ventisette oggetti del gioco" width="820"></p>

Chi è indietro trova gli oggetti più forti. La **Corona** insegue chi è primo: la fermano il **Megafono** e lo **Scudo**.
Se hai una **Cassa TNT** in testa hai tre secondi: saltella finché non si stacca.
In battaglia c'è anche l'**Invisibilità**: per qualche secondo gli avversari non ti vedono, finché non attacchi o non ti colpiscono.

Con **dieci monete** la casella diventa d'oro e gli oggetti partono **potenziati**: la Cassa TNT scoppia al contatto, lo Scudo dura finché non
para un colpo, il Disco può colpirne due, il Disco a ricerca sfonda una difesa, la Corona travolge anche chi incontra per strada. Se ti colpiscono
perdi monete, e sotto le dieci gli oggetti tornano normali. Le monete perse restano in pista per gli altri. Il potenziamento si toglie dalle Opzioni
e, in LAN, dalle regole della lobby.

## Come si gioca

| | |
|:-:|:-:|
| ![](docs/media/quattro.webp) | ![](docs/media/battaglia.webp) |
| **Fino a 4 sullo stesso schermo**, con gamepad e tastiera insieme | **Battaglia a palloncini** in tre arene |

- **Gran Premio**: quattro gare di fila, chi fa più punti vince la coppa.
- **Gara singola**: scegli pista, avversari, oggetti e giri. Da 50cc a 200cc, anche a specchio, con avversari di tre livelli.
- **Prova a tempo**: corri da solo contro il fantasma della tua corsa migliore.
- **Replay a fine gara**: mostra al rallentatore il colpo più crudele, il sorpasso decisivo e l'arrivo, col fotofinish sotto il decimo. Si salta con un tasto e si spegne dalle Opzioni.
- **Battaglia a squadre**: fino a sei contro sei, coi compagni che non si colpiscono.
- **Torneo a sorpresa**: gara, eliminazione, gara senza oggetti e battaglia a squadre, con un podio solo alla fine.
- **Più schermi**: se il computer ne ha due o più, chi gioca in locale può averne uno a testa. Si accende da «Giocatori».
- **Impara a guidare**: dieci lezioni brevi in pista, una alla volta e senza gara. Il gioco si ferma, mostra il tasto e riparte quando lo premi. Si apre da «Come si gioca»; a chi non ha mai corso lo propone il gioco.
- **LAN**: tutto questo fino a dodici, e chi resta fuori guarda.

**La derapata dà un turbo**: tieni premuto il tasto in curva, aspetta che le scintille cambino colore (azzurre, arancio, viola: il turbo dura di più) e lascialo.
Premi salto appena stacchi da una rampa per un turbo all'atterraggio, resta in scia per un altro, e parti a razzo tenendo premuto l'acceleratore da quando compare il 2.

### Comandi

| | Tastiera | Xbox e simili | PlayStation | Telefono |
|---|:-:|:-:|:-:|:-:|
| Accelera | `W` `↑` | `A` `RT` | `✕` `R2` | automatico |
| Freno e retro | `S` `↓` | `B` `LT` | `○` `L2` | FRENO |
| Sterzo | `A` `D` `←` `→` | stick, croce | stick, croce | appoggia e trascina |
| Salto e derapata | `Spazio` | `RB` `X` | `R1` `□` | SALTO |
| Oggetto (tenuto: difesa) | `E` | `LB` | `L1` | OGG (trascina: mira) |
| Guarda dietro | `Q` | `Y` | `△` | DIETRO |
| Pausa | `P` `Esc` | `Start` | `Options` | ‖ in alto |
| Microfono (in LAN) | `V` | `VIEW` | `VIEW` | pulsante in gara |

I controller si riconoscono da soli, e il gioco mostra i simboli del tuo. Tutto il resto, comprese
le due metà di tastiera per giocare in due, è in **Come si gioca**: tecniche, la scheda di ogni oggetto, che cosa fanno le barre e come si
vince in ogni modalità. Si apre anche dalla pausa. Nei menu il «?» in alto a destra (`H`, `Y` sul gamepad) spiega la schermata in cui sei, e l'ingranaggio accanto (`O`, `X` sul gamepad) regola musica, effetti, chat vocale e microfono senza uscirne.

### Da un telefono

Il gioco si apre dal browser del telefono, in orizzontale, con tutte le modalità: il computer che lo ospita resta acceso e il telefono sta sulla stessa rete. L'indirizzo e il codice QR sono in **Partita in LAN**, alla voce **Invita**. Grandezza dei comandi e lato dello sterzo si cambiano in Opzioni, **Comandi del telefono**. Lì c'è anche **Sterza col telefono**: lo inclini per sterzare e gli dai uno scossone per saltare. I browser danno i sensori solo alle pagine sicure, quindi il gioco si riapre in `https` con un certificato creato dal computer che ospita: compare un avviso, che si accetta una volta. Account e tempi passano da soli. Su iPhone, aggiungere la pagina alla schermata Home (Condividi → Aggiungi alla schermata Home) la apre a tutto schermo.

## In LAN

```mermaid
flowchart LR
  S["💻 Host<br/><code>npm start</code>"]
  S --- A["💻 Portatile"]
  S --- B["🎮 PC col gamepad"]
  S --- C["📱 Telefono col QR"]
```

1. Avvia il gioco e apri **Partita in LAN**: trovi le lobby aperte nella tua rete, con chi c'è e che cosa si corre. **Unisciti** entra subito, **Richiedi** aspetta la risposta dell'host.
2. Oppure scegli **Crea lobby** e, se vuoi, dalle un nome. Da **Invita** mandi un invito a chi ha il gioco aperto, copi il link per gli altri o mostri il codice QR a chi gioca dal telefono: per entrare con il link basta il browser, non si installa niente.
3. L'host sceglie la gara e dà il via. Decide anche chi può entrare (lobby aperta, su richiesta o solo su invito), e dalla scheda di un giocatore può nominarlo host o espellerlo.

Nella lobby c'è la **chat vocale**: premi `V` per accendere il microfono. In gara si sente solo chi è vicino, più acuto se si avvicina e più grave se si allontana; nella battaglia a squadre i compagni si sentono ovunque, e chi è rimpicciolito dal fulmine ha la voce acuta. L'altoparlante accanto al nome, sopra al kart e nella classifica, dice chi si può sentire: più onde vuol dire più forte, verde che sta parlando, una croce che l'hai silenziato. Mentre qualcuno parla la musica si abbassa (si spegne dall'ingranaggio); l'host può cambiare la regola o spegnere la chat. Il link d'invito è di due tipi: **Normale**, che apre subito il gioco e fa solo ascoltare, e **Con voce e movimento**, che porta alla pagina `https`, dove funzionano il microfono e i sensori del telefono. Lì il browser mostra prima un avviso, spiegato dal gioco. Chi è entrato con il primo può passare all'altra pagina premendo `V`, senza lasciare la lobby.

Chi ha il gioco sul proprio computer entra sempre con il suo account: anche aprendo il link di un altro, il gioco propone di usare il profilo che c'è già. Chi perde la rete ha 20 secondi per rientrare, col kart fermo in pista; poi è fuori, ultimo e senza punti. Quando arriva il primo, gli altri hanno 30 secondi.

**Sempre accesa.** Su un computer che resta acceso, `npm start -- --lobby "Sala giochi"` tiene in rete una lobby con quel nome, anche quando è vuota. Per cambiare porta: `npm start -- --port 5000`.

**La lobby non compare?** Di solito è il firewall del computer che ospita: il terminale suggerisce il comando giusto. Alcune reti Wi-Fi, soprattutto quelle per gli ospiti, non lasciano che i dispositivi si vedano tra loro: lì non funziona nemmeno il link.

> Il server è pensato per la rete di casa o dell'ufficio, tra persone che si fidano: non esporlo su Internet.

## Com'è fatto

JavaScript puro, nessuna build, una sola dipendenza (`ws`).

- **Tutto generato dal codice**: kart e piloti sono solidi 3D disegnati pixel per pixel a 24 angoli, le piste sono curve dipinte su
  una griglia, le musiche sono spartiti suonati da un piccolo sintetizzatore.
- **Renderer software** a 480×270 con profondità per pixel: niente WebGL.
- **Una sola simulazione** a 60 passi al secondo, deterministica, uguale nel browser e sul server.
- **LAN autorevole**: decide il server, il tuo browser prevede il tuo kart e si corregge senza scatti.
- **Avversari**: stessa fisica e stessi comandi dei giocatori, più un leggero elastico sulla velocità.

| Comando | Cosa fa |
|---|---|
| `npm test` | tutte le prove automatiche |
| `node tools/sim-races.mjs` | centinaia di gare guidate dal computer, per il bilanciamento |
| `node tools/giro-sim.mjs` | le prove dell'Avventura corse da persone simulate, per vedere quanto sono difficili |
| `node tools/duelli.mjs` | i duelli coi boss contro persone simulate |
| `node tools/giro-tempi.mjs` | i tempi delle reliquie e dei cristalli |
| `node tools/medals.mjs --scrivi` | le medaglie a tempo e i fantasmi del maestro |
| `node tools/monete.mjs` | quante monete rende una gara su ogni pista, con guidatori simulati |
| `node tools/render-tracks.mjs` | le piste viste dall'alto, in PNG |
| `node tools/icona.mjs` | l'icona nella scheda del browser, disegnata a partire dal titolo |
| `node tools/track-lab.mjs prato` | una pista alla prova: regole di disegno, tempi, cadute, cambi tra un giro e l'altro, kart bloccati |

Come sono divisi i moduli: [docs/CONTRATTI.md](docs/CONTRATTI.md). Come si prepara un'uscita: [docs/USCITE.md](docs/USCITE.md).

## Il fratello

**[Turbo Pets Kart](https://github.com/EmanueleRsp/turbo-pets-kart)**: stesso gioco, ma al volante ci sono i 18 pets di
[Herdr Pets](https://github.com/giuliocapecchi/herdr-pets).

## Licenza

[MIT](LICENSE). Progetto amatoriale e gratuito; nomi, grafica e musiche sono originali.
