# Turbo Pixel Kart

Gioco di kart in pixel art per il browser: 8 piste, 2 arene, 8 piloti, 6 kart. Si gioca da soli, fino a quattro sullo stesso
schermo o in LAN fino a dodici. Grafica, musica ed effetti sono generati dal codice: non ci sono file da scaricare.

## Avvio

Serve Node 20 o successivo.

```
npm install
npm start
```

Il gioco è su <http://localhost:4242>. Per un'altra porta: `PORT=5000 npm start`.

## Modalità

- **Un giocatore**: Gran Premio, gara singola, prova a tempo con fantasma, battaglia.
- **Multigiocatore locale**: da 2 a 4 sullo stesso schermo, con gamepad e tastiera insieme (la tastiera vale per due).
- **LAN**: chi avvia il server apre la stanza, gli altri entrano dall'indirizzo o dal codice QR mostrati nella stanza.

## Giocare in LAN

1. Avvia il server su un solo computer; il terminale stampa gli indirizzi da aprire sugli altri.
2. Computer e telefoni devono stare sulla stessa rete.
3. Se gli altri non si collegano, di solito è il firewall del computer col server. Con ufw:
   `sudo ufw allow from 192.168.0.0/16 to any port 4242 proto tcp` (adatta l'intervallo alla tua rete).

## Comandi

Si vedono tutti in «Come si gioca», con i simboli del controller collegato.

| Azione | Tastiera | Xbox e simili | PlayStation |
|---|---|---|---|
| Accelera | W o ↑ | A o RT | ✕ o R2 |
| Freno e retro | S o ↓ | B o LT | ○ o L2 |
| Sterzo | A D o ← → | stick, croce | stick, croce |
| Salto e derapata | Spazio | RB o X | R1 o □ |
| Oggetto | E | LB | L1 |
| Guarda dietro | Q | Y | △ |
| Pausa | P o Esc | Start | Options |

## Sviluppo

- `npm test`: tutte le prove automatiche.
- `docs/CONTRATTI.md`: come sono divisi i moduli e cosa si aspettano l'uno dall'altro.
- `node tools/sim-races.mjs`: gare di soli bot per controllare il bilanciamento.
- `node tools/render-tracks.mjs`: le piste viste dall'alto.
- `node test/menu/prova-browser.mjs`: giro delle schermate in un browser vero.
