# Come si prepara un'uscita

Chi ha già il gioco se ne accorge da solo: il suo server legge `package.json` e `shared/news-own.js` dal ramo `main` e propone di aggiornare.
Quindi **ciò che arriva su `main` con un numero più alto è un'uscita**, e fino a quel momento il numero non si tocca.

1. **Numero.** `npm version 2.1.0 --no-git-tag-version` lo scrive in `package.json` e in `package-lock.json`. Tre cifre: l'ultima per le correzioni, quella di mezzo per
   le novità, la prima per i cambi grossi. Se cambiano guida, kart o piste si alza anche `DRIVING` in `client/game/save.js`.
2. **Novità.** Una voce in cima a `shared/news-own.js`, con la data del giorno, un titolo e da 4 a 12 schede. Compaiono da sole, una volta, a chi aveva una versione più vecchia.
   - Si scrive a chi gioca: che cosa può fare adesso, e dove lo trova. Solo ciò che si raggiunge davvero dai menu di questa uscita.
   - Due righe di testo a scheda. `figure` è uno dei disegni di `client/ui/news-art.js` o `news-own.js`; se ne serve uno nuovo si aggiunge lì.
   - Dopo `export const NEWS =` resta JSON puro: le versioni già installate la leggono come testo.
   - `npm test` controlla che numero e novità corrispondano e che i testi ci stiano; `node test/menu/prova-extra.mjs` fotografa le schede, e si guardano.
3. **Dipendenze.** Se cambiano, `package-lock.json` va nello stesso commit. Chi aggiorna le installa con `npm ci --ignore-scripts`: un pacchetto che ha bisogno dei suoi script di installazione non funzionerebbe.
4. **Prove.** `npm test` (con Node 22.15 o più recente), poi `node server/index.js --prova`: accende il gioco su una porta qualunque, legge tre pagine e si spegne. È la stessa prova che fa chi aggiorna.
5. **Su `main`**, sempre in avanti: mai riscrivere la storia pubblicata, o chi ha il gioco dovrà aggiornarlo a mano.
6. **Etichetta.** `git tag -a v2.1.0 -m "2.1.0"` sul commit arrivato su `main`, poi `git push origin v2.1.0`.

**Se un'uscita è sbagliata** non si torna indietro col numero: se ne pubblica subito una più alta che rimette le cose a posto.

**Che cosa deve restare compatibile.** Durante un aggiornamento lavorano insieme due versioni: quella vecchia scarica, prova e riavvia quella nuova. L'elenco è in
[CONTRATTI.md](CONTRATTI.md), sezione «Aggiornamenti».
