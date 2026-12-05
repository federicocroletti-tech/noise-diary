# Changelog

Le modifiche rilevanti per gli utenti sono registrate qui. Il formato segue le categorie di Keep a Changelog; le versioni non ancora pubblicate non sono inventate.

## Unreleased

### Fixed

- Intestazione su schermi stretti (≤ 400 px): i menu Backup e Profilo non escono più dallo schermo, la navigazione va a capo senza tagliare le voci e il pulsante Nuovo episodio occupa tutta la riga.
- Diari con molti episodi: ricerca e ordinamento riusano testo e chiavi calcolati una volta sola (verificato su 20.000 episodi).

### Added

- Perizia acustica: spettrogramma per ogni registrazione, analisi in un Web Worker con annullamento e risultati riutilizzati tra un’analisi e l’altra.
- Tabella episodi con colonne ordinabili, ricerca senza accenti, filtri per periodo, fascia notturna, tipo, intensità, stato, stanza, audio e posizione, scelta delle colonne, paginazione e schede su mobile.
- Dettaglio episodio a sezioni (quando, dove, percezione, descrizione e note, audio, cronologia) affiancato alla tabella su schermi ampi e a tutto schermo su smartphone, con navigazione tra episodi.
- Piantina vettoriale della casa con editor (stanze, piani, aree di contesto, import ed export JSON), cifrata nei profili locali e salvata nell’account online (tabella `diary_home_plans` con RLS, migrazione 002) così da ritrovarla su ogni dispositivo; posizione di ascolto per episodio con compilazione automatica della stanza e mappa con conteggio degli episodi per stanza.
- Rapporto JSON di verifica SHA-256 per le registrazioni audio.
- Piantina: per ogni piano si può indicare chi abita al piano di sopra e di sotto; l’indicazione compare attorno alla piantina, nel modulo e nel dettaglio degli episodi.
- I link `http`/`https` scritti nella descrizione o nelle note sono cliccabili nel dettaglio dell’episodio e si aprono in una nuova scheda, per esempio per ascoltare un audio di riferimento.
- Importazione additiva: con più episodi in conflitto si può scegliere in un colpo solo di usare tutti quelli del backup o di mantenere tutti quelli locali.
- Sezione **Palazzina** (fase 1, vista 2D): spaccato schematico di scale, piani e appartamenti con navigazione per piano, filtri per scala, piano, appartamento e stato, ricerca per interno o proprietario, legenda e scheda di dettaglio (proprietari, occupanti, stato, note, confinanti, fonti e grado di verifica). Gli episodi possono essere collegati a un’unità come ascolto, ipotesi di provenienza (mai un accertamento) o citazione; segnalazioni, interventi e documenti sono registrabili come riferimenti. Dati assenti restano “dato non disponibile” o “da verificare”. Struttura creabile passo per passo o importabile da file JSON, cifrata nei profili locali e salvata nell’account (tabella `diary_buildings` con RLS sul solo titolare, migrazione 003). Riservata al titolare del diario, con modalità riservata che nasconde nominativi e collegamenti e blocca le modifiche.
- Account Neon email/password con verifica OTP, recupero password e sincronizzazione cloud per utente; audio su storage privato tramite Function autenticata.
- Profili locali indipendenti con vault e archivi cifrati separati; il diario preesistente resta intatto e può essere trasferito solo tramite backup esplicito.
- Caso documentale pilota per episodi di rumore, indice generato, policy editoriali e controlli pull request senza segreti.
- Backup locale cifrato di episodi e registrazioni audio, con importazione additiva e ripristino sostitutivo confermato.
- Fascicolo dell'account (documenti con SHA-256, unità sopra/sotto/di fianco, fatti e ipotesi con stato, comunicazioni) con importazione di pacchetti `.zip` verificati.
- Condivisione in sola lettura con professionisti invitati via email: accesso con il proprio account, revoca, scadenza e registro accessi; migrazione `003_dossier_sharing.sql` e Function `dossier-files`.
- Pagina **Perizia acustica**: analisi nel browser delle registrazioni del diario o di file aggiunti (livelli dBFS, frequenze dominanti, colpi, tipo di suono con ragioni e affidabilità), classifica di somiglianza rispetto a un riferimento, direzione da file stereo o dal confronto tra punti di ascolto, export del report in Markdown.

### Security

- La planimetria PDF della mappa è separata per account e profilo locale, e cifrata con la chiave del diario nei profili locali; prima era un unico record in chiaro condiviso da tutti i profili dello stesso browser. Il record precedente viene assegnato al primo diario che lo apre ed eliminato quando si elimina il profilo.

### Fixed

- L’account non viene più disconnesso quando si ricarica la pagina o si cambia scheda; resta il logout automatico dopo 15 minuti di inattività. Il diario locale cifrato continua a bloccarsi quando la scheda passa in background.
- Date in italiano invece che in inglese; ora di inizio del nuovo episodio aggiornata a ogni apertura del modulo.
- Le note e i tag sono mostrati nel dettaglio; il pulsante per chiudere il dettaglio lo chiude davvero.
- Le correzioni di episodi con durate non intere non vengono più bloccate dal modulo.
- Un risultato vuoto dovuto solo ai filtri non mostra più una ricerca vuota e offre di azzerare i filtri.
- Conferma prima di abbandonare un nuovo episodio non salvato o di rimuovere la planimetria PDF; i punti sulla planimetria sono visibili senza opzioni aggiuntive.
