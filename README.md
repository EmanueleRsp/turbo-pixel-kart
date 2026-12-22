<p align="center">
  <img src="docs/media/logo.png" alt="Turbo Pixel Kart" width="560">
</p>

<p align="center">
  <b>Kart, derapate e colpi bassi in pixel art.</b><br>
  Da soli, in quattro sul divano o in dodici in LAN. Si gioca nel browser, si avvia con un comando.
</p>

<p align="center">
  <img src="docs/media/copertina.webp" alt="Cinque spezzoni di gara: prato, spiaggia, vulcano, città al neon e autostrada tra le stelle" width="900">
</p>

<p align="center">
  <b>8</b> piste · <b>2</b> arene · <b>8</b> piloti · <b>6</b> kart · <b>23</b> oggetti · <b>0</b> file di grafica o audio: li crea tutti il codice
</p>

## Si parte

Serve [Node.js](https://nodejs.org) 20 o più recente.

```sh
git clone https://github.com/EmanueleRsp/turbo-pixel-kart
cd turbo-pixel-kart
npm install
npm start
```

Apri **<http://localhost:4242>** e premi Invio.

## In pista

| | | | |
|:-:|:-:|:-:|:-:|
| ![](docs/media/prato.webp) | ![](docs/media/spiaggia.webp) | ![](docs/media/fabbrica.webp) | ![](docs/media/bosco.webp) |
| **Prato Lucente** | **Spiaggia Corallo** | **Fabbrica Ingranaggi** | **Bosco Stregato** |
| ![](docs/media/ghiaccio.webp) | ![](docs/media/vulcano.webp) | ![](docs/media/neon.webp) | ![](docs/media/stelle.webp) |
| **Vetta Ghiacciata** | **Canyon Vulcano** | **Metropoli Neon** | **Autostrada Stellare** |

Presse che schiacciano, granchi, fiammate, lastre di ghiaccio, tratti in antigravità e una planata tra i pianeti. Ogni pista ha
le sue scorciatoie: alcune si aprono solo a chi ha tenuto da parte un peperoncino.

## Chi guida

<p align="center"><img src="docs/media/piloti.webp" alt="Gli otto piloti sui loro kart, che ruotano" width="760"></p>

Ogni pilota e ogni kart hanno velocità, scatto, peso, sterzo e tenuta propri. Quando li guida il computer hanno anche un
carattere: Brunone cerca il contatto, Fiammella taglia per le scorciatoie, Ghiacciolo si tiene l'oggetto come scudo.

## Con che armi

<p align="center"><img src="docs/media/oggetti.png" alt="I ventitré oggetti del gioco" width="820"></p>

Più sei indietro, più il gioco ti aiuta. Se sei primo, tieni d'occhio la **Corona** e non buttare il **Megafono**.

## Come si gioca

| | |
|:-:|:-:|
| ![](docs/media/quattro.webp) | ![](docs/media/battaglia.webp) |
| **Fino a 4 sullo stesso schermo**, con gamepad e tastiera insieme | **Battaglia a palloncini** in due arene |

- **Gran Premio**: quattro piste, una coppa, il podio.
- **Gara singola**: una pista, le regole che vuoi. Da 50cc a 200cc, anche a specchio, con bot di tre livelli.
- **Prova a tempo**: tu contro il fantasma del tuo giro migliore.
- **LAN**: gara, coppa e battaglia fino a dodici, e chi resta fuori guarda.

**Il trucco è la derapata.** Tienila in curva e guarda le scintille: più cambiano colore, più forte è il turbo quando la lasci.
Premi salto sul ciglio di una rampa per un'acrobazia, stai in scia per uno scatto, e al via accelera al momento giusto.

### Comandi

| | Tastiera | Xbox e simili | PlayStation |
|---|:-:|:-:|:-:|
| Accelera | `W` `↑` | `A` `RT` | `✕` `R2` |
| Freno e retro | `S` `↓` | `B` `LT` | `○` `L2` |
| Sterzo | `A` `D` `←` `→` | stick, croce | stick, croce |
| Salto e derapata | `Spazio` | `RB` `X` | `R1` `□` |
| Oggetto (tenuto: scudo) | `E` | `LB` | `L1` |
| Guarda dietro | `Q` | `Y` | `△` |
| Pausa | `P` `Esc` | `Start` | `Options` |

I controller si riconoscono da soli, e il gioco mostra i simboli del tuo. Dal telefono si gioca col tocco. Tutto il resto, comprese
le due metà di tastiera per giocare in due, è in **Come si gioca**.

## In LAN

```mermaid
flowchart LR
  S["💻 Chi ospita<br/><code>npm start</code>"]
  S --- A["💻 Portatile"]
  S --- B["🎮 PC col gamepad"]
  S --- C["📱 Telefono col QR"]
```

1. **Uno solo** avvia il server. Il terminale stampa l'indirizzo per gli altri, tipo `http://192.168.1.20:4242`.
2. Gli altri lo aprono nel browser, o inquadrano il codice QR nella stanza. Non devono installare niente.
3. Chi ospita sceglie la gara e dà il via. Chi perde la rete viene sostituito da un bot e riprende il volante quando torna.

Non si collegano? Di solito è il firewall di chi ospita: il terminale suggerisce il comando giusto. Per cambiare porta:
`npm start -- --port 5000`.

> Il server è pensato per la rete di casa o dell'ufficio, tra persone che si fidano: non esporlo su Internet.

## Sotto il cofano

JavaScript puro, nessuna build, una sola dipendenza (`ws`).

- **Tutto generato dal codice**: kart e piloti sono solidi 3D disegnati pixel per pixel a 24 angoli, le piste sono curve dipinte su
  una griglia, le musiche sono spartiti suonati da un piccolo sintetizzatore.
- **Renderer software** a 480×270 con profondità per pixel: niente WebGL.
- **Una sola simulazione** a 60 passi al secondo, deterministica, uguale nel browser e sul server.
- **LAN autorevole**: decide il server, il tuo browser prevede il tuo kart e si corregge senza scatti.
- **Bot leali**: stessa fisica e stessi comandi dei giocatori, più un leggero elastico sulla velocità.

| Comando | Cosa fa |
|---|---|
| `npm test` | tutte le prove automatiche |
| `node tools/sim-races.mjs` | centinaia di gare di soli bot, per il bilanciamento |
| `node tools/render-tracks.mjs` | le piste viste dall'alto, in PNG |

Come sono divisi i moduli: [docs/CONTRATTI.md](docs/CONTRATTI.md).

## Il fratello

**[Turbo Pets Kart](https://github.com/EmanueleRsp/turbo-pets-kart)**: stesso gioco, ma al volante ci sono i 18 pets di
[Herdr Pets](https://github.com/giuliocapecchi/herdr-pets).

## Licenza

[MIT](LICENSE). Progetto amatoriale e gratuito; nomi, grafica e musiche sono originali.
