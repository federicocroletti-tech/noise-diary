# Guida all’uso di Diario Rumore

Diario Rumore serve ad annotare ciò che hai percepito, aggiungere il contesto e ritrovare gli episodi nel tempo. L’intensità è una valutazione soggettiva: l’app non è un fonometro e non accerta la sorgente o le responsabilità di un rumore.

Nell’app trovi le stesse istruzioni dal collegamento **Guida all’uso** nell’intestazione, anche prima dell’accesso. La pagina usa l’indirizzo `#/guida`, compatibile con la pubblicazione su GitHub Pages. **Torna all’app** riapre il lavoro senza cancellare il modulo in compilazione; un ricaricamento o la chiusura della pagina, invece, può far perdere dati non salvati.

## Indice

- [Primi passi](#primi-passi)
- [Account o diario locale](#account-o-diario-locale)
- [Annotare un episodio](#annotare-un-episodio)
- [Piantina della casa](#piantina-della-casa)
- [Palazzina](#palazzina)
- [Cercare, filtrare e correggere](#cercare-filtrare-e-correggere)
- [Registrare e riascoltare audio](#registrare-e-riascoltare-audio)
- [Perizia acustica](#perizia-acustica)
- [Backup e importazione](#backup-e-importazione)
- [Fascicolo e condivisione con professionisti](#fascicolo-e-condivisione-con-professionisti)
- [Password e recupero](#password-e-recupero)
- [Privacy, installazione e limiti](#privacy-installazione-e-limiti)
- [Risolvere i problemi comuni](#risolvere-i-problemi-comuni)

## Primi passi

1. Scegli se usare un account online o un diario locale in questo browser.
2. Apri **Nuovo episodio** e controlla data e ora di inizio.
3. Compila luogo, percezione e contesto; se hai disegnato la piantina, tocca il punto in cui ti trovi. Poi premi **Salva evento**.
4. Si apre il dettaglio dell’episodio: da lì puoi aggiungere subito una registrazione audio.
5. Dal menu **Backup**, esporta una copia cifrata e conservala privatamente.

I dati non compilati non vanno inventati. Se non conosci la sorgente, lascia il campo vuoto; distingui sempre osservazioni dirette e ipotesi.

## Account o diario locale

### Account online

Sceglilo per ritrovare episodi e audio su più dispositivi accedendo allo stesso account.

1. Premi **Crea account** e inserisci email e password di almeno 12 caratteri.
2. Conferma la password e verifica l’email con il codice ricevuto.
3. Accedi con email e password. Per sincronizzare serve una connessione.

Eventi e audio sono trasferiti ai servizi cloud dell’account. L’accesso è riservato all’account, ma i dati non sono cifrati end-to-end dall’app. Usa **Account → Esci** sui dispositivi condivisi.

### Diario locale

Sceglilo per conservare i dati cifrati solo in questo browser, senza sincronizzazione.

1. Dalla schermata di accesso scegli **Apri diario salvato in questo browser**.
2. Crea un profilo con un nome riconoscibile oppure scegli un profilo esistente.
3. Al primo utilizzo imposta una password di almeno 12 caratteri.
4. Conserva la chiave di recupero separatamente e conferma di averla salvata.

I profili locali sono archivi distinti, non account. Usa **Profilo → Blocca** quando ti allontani. Cambiare browser o cancellarne i dati non trasferisce il diario: esporta prima un backup ed evita la navigazione privata per conservarlo nel tempo.

Un diario locale non viene importato automaticamente nell’account. Per trasferirlo, sblocca il profilo locale, esporta un backup cifrato, accedi all’account e importalo. Verifica il risultato prima di eliminare l’originale.

## Annotare un episodio

Il modulo è organizzato in quattro gruppi. I campi obbligatori sono segnati con un asterisco.

- **Quando:** data e ora di inizio sono obbligatorie e partono dall’ora attuale; **Adesso** le riporta all’ora corrente. La durata è facoltativa, espressa in minuti e deve essere maggiore di zero.
- **Dove:** indica il luogo e, se utile, la stanza. Se hai creato la piantina, tocca **Dove sei** e poi il punto in cui ti trovi: la stanza si compila da sola (puoi sempre cambiarla). Con **Da dove arriva (ipotesi)** puoi segnare anche il punto da cui ti sembra provenire il rumore. Non è necessario inserire un indirizzo preciso.
- **Cosa hai percepito:** scegli tipologia, intensità da 1 a 5, andamento, effetto e stato dell’episodio. L’intensità non rappresenta decibel.
- **Contesto:** aggiungi un’eventuale sorgente sospetta, condizione di finestra e porta, descrizione, note e tag separati da virgole. La sorgente è salvata come ipotesi, non come fatto accertato.

Esempio di descrizione:

> Ronzio intermittente percepito dalla camera per circa dieci minuti; finestra chiusa. Sorgente non identificata.

Premi **Salva evento** anche se scegli lo stato **Bozza**. Il modulo non viene salvato automaticamente. Dopo il salvataggio si apre il dettaglio: verifica i dati e gli eventuali messaggi di errore prima di chiudere la pagina. **Annulla** chiude il modulo e chiede conferma se contiene dati non salvati.

## Piantina della casa

Dalla pagina **Mappa** scegli **Piantina**. Puoi partire da un modello da adattare, da zero oppure importare un file di piantina JSON. La piantina si disegna una volta sola e serve a segnare, in ogni episodio, dove ti trovavi.

- **Modifica piantina:** aggiungi stanze scegliendone il tipo, trascinale per spostarle e usa il quadratino nell’angolo per ridimensionarle. Da tastiera seleziona una stanza con Tab e spostala con le frecce. Nome, posizione e misure in centimetri sono modificabili anche dal pannello laterale.
- Le stanze disegnate nell’editor sono rettangolari. Una piantina JSON può includere contorni ortogonali (ad esempio una stanza a L): il contorno resta visibile nella piantina e nel 3D, anche se sposti o ridimensioni la stanza.
- **Piani:** aggiungi un piano per cantina, mansarda o box. Le aree di contesto (vicini, scale, esterno) aiutano a orientarsi ma non sono stanze selezionabili. In **Piano di sopra** e **Piano di sotto** puoi indicare chi abita sopra e sotto (cognome sul campanello o interno): l’indicazione compare sopra e sotto la piantina, anche nel modulo e nel dettaglio degli episodi.
- **Mappa degli episodi:** ogni punto è un episodio, colorato secondo l’intensità percepita; il numero arancione indica quanti episodi sono stati annotati in quella stanza nel periodo scelto. Nell’elenco **Senza posizione** puoi segnare il punto anche dopo.
- **Casa 3D:** apre la stessa piantina in spaccato. Scegli il piano, trascina o usa i pulsanti per ruotare e ingrandire, poi seleziona una stanza per vedere superficie e altezza del soffitto. Attiva **Pareti intere** per vedere le pareti a tutta altezza. In **Modifica piantina e altezze** puoi impostare una quota per il piano e quote diverse per singole stanze. Se manca la quota per entrambi, 2,70 m è una stima; un balcone o terrazzo è mostrato come spazio aperto. Il PDF non viene convertito automaticamente e il modello non sostituisce un rilievo.
- **Visita:** in **Mappa → Casa 3D**, passa da **Spaccato** a **Visita**. Seleziona **Avvia visita guidata** per seguire il percorso completo, scegli un singolo ambiente oppure usa i comandi per camminare e trascina per guardarti intorno. Selezionando la scena puoi usare W/A/S/D e le frecce. Il PDF non viene convertito in un tour fotografico: colori, materiali e luce sono illustrativi. Su browser senza WebGL resta disponibile lo spaccato.
- Entrambe le viste hanno zoom `+`/`−` e **Schermo intero**. Nello spaccato, **Allinea alla planimetria** mostra la pianta dall’alto con gli stessi assi del disegno. Il trascinamento orizzontale ruota la vista, quello verticale cambia inclinazione o direzione dello sguardo.
- **Planimetria PDF:** la scheda dedicata conserva la funzione precedente per segnare l’origine percepita su un PDF caricato. Ogni account e ogni profilo locale ha la propria planimetria PDF; nei profili locali è cifrata con la chiave del diario. Una planimetria caricata con versioni precedenti, che era condivisa da tutto il browser, viene assegnata al primo diario che apre la mappa.

Nei profili locali la piantina resta su questo dispositivo, cifrata insieme al diario. Con l’account online è salvata nel tuo account: la ritrovi su ogni dispositivo dopo l’accesso, senza importarla di nuovo. **Esporta piantina** crea un file in chiaro che descrive l’abitazione: conservalo privatamente e non pubblicarlo. Cambiare le dimensioni di un piano sposta in proporzione i punti già segnati.

## Palazzina

La pagina **Palazzina** mostra uno spaccato schematico dell’edificio: ogni colonna è una scala, ogni riga un piano, con gli appartamenti sul pianerottolo. Le posizioni sono indicative, non planimetriche. Se il file della palazzina contiene la forma reale (`geometry`), la vista 3D la riproduce in pianta con le altezze dei corpi. La pagina è riservata al titolare del diario: nell’account i dati sono visibili solo a te, nei profili locali sono cifrati insieme al diario.

- **Crea o importa:** importa il file della palazzina preparato dai documenti condominiali oppure scegli **Crea la struttura passo per passo** e indica, per ogni scala, il piano più basso, quello più alto e quante unità ci sono per piano. Vengono create solo le posizioni: interni, proprietari e stati restano “da verificare” finché non li completi.
- **Consulta:** scegli la scala, sposta il piano con le frecce, filtra per stato (con episodi collegati, da verificare, in locazione…) o cerca per interno (es. `12` o `D12`) o proprietario. La legenda spiega colori, simboli e bordi: lo stato è indicato anche da un simbolo, non solo dal colore.
- **Scheda:** tocca un appartamento per vedere scala, piano, interno, proprietari, occupanti, stato di occupazione, note, confinanti, fonti e grado di verifica. Con **Modifica dati** correggi i campi: inserisci solo ciò che risulta dai documenti o che conosci; i dati assenti compaiono come “dato non disponibile”.
- **Collegamenti:** gli episodi del diario sono contati sul tuo appartamento come luogo di ascolto. Dalla scheda di un’altra unità puoi collegare un episodio come **ipotesi di provenienza** o **citazione**: resta una tua annotazione e non accerta la sorgente del rumore. Puoi anche registrare segnalazioni all’amministratore, interventi e documenti come riferimenti con data e fonte.
- **Modalità riservata:** attivala prima di mostrare lo schermo ad altri. Nasconde nominativi, stati, note, riferimenti e collegamenti e blocca le modifiche; si disattiva da sola quando il diario si chiude.

La palazzina non fa parte del backup cifrato `.ndbackup` e non viene esportata in chiaro: conserva in privato il file da cui l’hai importata. Eliminare il diario elimina anche la palazzina di quel diario.

## Cercare, filtrare e correggere

Gli episodi sono in una tabella: tocca l’intestazione di una colonna per ordinarla (di nuovo per invertire l’ordine) oppure usa **Ordina episodi**. La ricerca trova testi in luogo, stanza, descrizione, note, sorgente sospetta, tag e tipo, anche senza accenti. **Filtri** restringe per periodo, fascia oraria notturna o diurna, tipo, intensità minima, stato, stanza, audio e posizione; i filtri attivi compaiono come etichette rimovibili. **Colonne** sceglie le colonne visibili e con molti episodi la tabella è divisa in pagine. Su schermi stretti ogni episodio diventa una scheda.

Tocca un episodio per aprire il dettaglio: su schermi ampi compare accanto alla tabella, su smartphone a tutto schermo. Il dettaglio è diviso in sezioni (quando, dove con la piantina, percezione, descrizione e note, audio, cronologia); le frecce passano all’episodio precedente o successivo ed `Esc` lo chiude. I link `http` o `https` scritti nella descrizione o nelle note si aprono in una nuova scheda, per esempio un audio di riferimento. Con **Modifica episodio** puoi correggere i dati; indica il **Motivo della modifica** e premi **Salva correzione**. La cronologia conserva motivo e versione precedente. **Annulla modifica** non applica la correzione.

**Elimina episodio** rimuove l’episodio e i relativi audio dopo conferma: dal cloud nell’account online, dal profilo attivo nella modalità locale. Non c’è un cestino di recupero; le copie già esportate non vengono eliminate.

## Registrare e riascoltare audio

1. Salva l’episodio (oppure aprilo dalla tabella): nel dettaglio trovi la sezione **Registrazioni audio**.
2. Scegli **Evento** oppure **Rumore di fondo**.
3. Premi **Avvia registrazione** e autorizza il microfono nel browser.
4. Se il browser lo supporta, usa **Pausa** e **Riprendi**.
5. Premi **Ferma e salva** e verifica che la registrazione compaia nell’elenco.

Il limite per registrazione è di **5 minuti o 50 MB**. Ferma e salva prima di cambiare episodio, aprire la guida o uscire. Per registrare servono un browser compatibile, un microfono e una pagina HTTPS (oppure localhost durante lo sviluppo).

Se hai già un audio registrato con un altro strumento, premi **Allega file audio** nella stessa sezione e scegli il file (MP3, M4A, WAV, OGG, WebM o FLAC, fino a 50 MB). Il file viene conservato come le registrazioni del microfono, con tipo, durata e SHA-256 calcolati dal file scelto. Il file originale non viene modificato, ma l’app non può verificare dove o quando sia stato registrato.

Puoi riascoltare l’audio, usare **Scarica copia** o eliminarlo. Nell’account l’audio è caricato nel cloud; nel diario locale resta cifrato nel browser. Evita conversazioni e persone non necessarie. Le registrazioni non sono misurazioni fonometriche professionali; per un’analisi tecnica usa la pagina **Perizia**.

## Perizia acustica

Dalla pagina **Perizia** (visibile con un diario aperto, account o profilo locale) premi **Analizza le registrazioni del diario**. L’analisi avviene nel browser: l’audio non viene inviato a nessun servizio e i risultati non vengono salvati finché non esporti il report. Ogni file è analizzato fino a 120 secondi.

- **Caratteristiche:** durata, livello medio e di picco in dBFS, rumore di fondo, tre frequenze dominanti, baricentro spettrale, quota di energia sotto i 200 Hz, quota sui multipli di 50 Hz (motori e trasformatori) e numero di colpi.
- **Tipo di suono:** impulsivo, ronzio continuo, tonale, basse frequenze o banda larga, con le ragioni della scelta, un’affidabilità e le sorgenti compatibili da verificare.
- **Somiglianza:** scegli una registrazione di riferimento; le altre sono ordinate con un punteggio 0–100 che confronta spettro, andamento nel tempo e toni, indipendentemente dal volume. Da 70 in su sono trattate come lo stesso suono.
- **Direzione:** con un file stereo (caricato con **Aggiungi file audio**) l’app confronta livello e ritardo tra i canali. Con registrazioni mono confronta i livelli dello stesso suono nei diversi **punti di ascolto** (stanza o posizione del microfono indicati nell’episodio, modificabili nella pagina): indica il punto più forte solo se supera gli altri di almeno 3 dB.
- **Spettrogramma:** in ogni registrazione analizzata, apri **Spettrogramma** per vedere come le frequenze (20 Hz–8 kHz, scala logaritmica) cambiano nel tempo: colpi, ronzii e toni stabili si distinguono a colpo d’occhio. L’analisi non blocca l’app, si può annullare e le registrazioni già analizzate non vengono ricalcolate finché non chiudi il diario.
- **Esporta report (.md):** salva un riepilogo con caratteristiche, somiglianze e confronto tra i punti.

Per un confronto utile registra lo stesso rumore in più punti con lo stesso telefono, alla stessa distanza dalla parete e senza toccarlo. I livelli non sono calibrati (dBFS, non dB SPL) e i risultati sono indizi da verificare con un tecnico competente in acustica: non sostituiscono una perizia fonometrica.

## Backup e importazione

### Salva una copia cifrata

Scegli **Backup → Esporta backup cifrato**. Il file `.ndbackup` include episodi e registrazioni audio.

- Nell’account scegli e conferma una passphrase dedicata di almeno 12 caratteri, diversa come funzione dalla password di login.
- Nella modalità locale viene richiesta la password del profilo.

Conserva file e password separatamente: il backup non si aggiorna automaticamente.

### Importa senza cancellare il diario

Scegli **Backup → Importa file (aggiungi)** e seleziona un `.ndbackup` oppure un `.json`, fino a **120 MiB**. Per il backup cifrato inserisci la password usata all’esportazione.

Gli episodi identici con lo stesso ID vengono saltati; per versioni diverse scegli quale mantenere, anche per tutti insieme con **Usa tutti gli episodi del backup** o **Mantieni tutti gli episodi locali**, e conferma l’importazione.

### Prepara un JSON a mano

1. Scarica il [modello JSON compilabile](../public/modello-importazione-diario.json) e sostituisci i dati fittizi con i tuoi.
2. Conserva tutti i campi del modello. Per più episodi duplica l’oggetto nell’elenco `events`, separa gli oggetti con virgole e assegna ID distinti.
3. Usa date con fuso, per esempio `2026-11-12T22:30:00+01:00` (`+02:00` per l’ora legale italiana, `Z` per UTC). L’intensità è un intero da 1 a 5 oppure `null`. La sorgente sospetta deve contenere la parola **ipotesi**.
4. Salva come testo UTF-8 `.json`, non `.json.txt`, con virgolette doppie, senza commenti né virgole finali. Lascia `attachmentIds` a `[]`: questo formato non importa audio.
5. Importa il file e conferma l’avviso sul JSON in chiaro. Nel diario trovi anche **Come importare i dati: formati e modello da compilare**, con tutti i codici ammessi e i campi facoltativi.

CSV, Excel, Word e PDF non sono accettati. ID duplicati nello stesso file o campi non validi fanno rifiutare il JSON. Il file compilato è in chiaro: conservalo privatamente.

### Ripristino: attenzione alla sostituzione

**Ripristina backup** non è un’aggiunta: sostituisce tutti gli episodi e gli audio del diario aperto dopo conferma. Un JSON senza audio elimina gli audio già presenti. Esporta prima un backup cifrato e verifica l’importazione prima di cancellare gli originali.

Nel cloud un errore di rete o storage può lasciare un’importazione parziale: controlla episodi e audio dopo il trasferimento. Per i dettagli tecnici e le precauzioni aggiuntive, consulta [cifratura e importazione locale](./local-encrypted-import.md).

## Fascicolo e condivisione con professionisti

Disponibili solo con l’account online, dai collegamenti **Fascicolo** e **Condivisi con me** nell’intestazione.

- **Fascicolo:** raccoglie documenti (fino a 100 MB ciascuno), unità dell’edificio con la loro posizione rispetto a te (sopra, sotto, di fianco), fatti e ipotesi, note e comunicazioni. Ogni voce ha uno stato esplicito, per esempio «Documentato», «Ipotesi tecnica» o «Da verificare», e può citare i documenti da cui deriva. Per ogni documento l’app calcola l’impronta SHA-256 e la verifica a ogni download.
- **Importa pacchetto (.zip):** carica in un colpo solo un archivio con `fascicolo.json` e i file indicati. Prima di scrivere qualcosa, l’app controlla formato, dimensioni e impronte; voci e file con lo stesso ID vengono aggiornati, i file identici non vengono ricaricati.
- **Condivisione:** inviti un professionista indicandone l’email, con un’etichetta ed eventualmente una scadenza. L’invitato crea o usa un proprio account con quell’indirizzo verificato e trova i tuoi dati in **Condivisi con me**: diario, audio e fascicolo, in sola lettura e sempre aggiornati. Ogni consultazione e ogni download compare nel **Registro accessi**. La revoca è immediata, ma non cancella le copie che il professionista ha già scaricato.
- I dati del fascicolo sono nel cloud dell’account come gli episodi: protetti da autorizzazioni per utente, non cifrati end-to-end. Il repository pubblico del progetto non contiene mai documenti o dati personali.

## Password e recupero

- **Account:** dalla schermata di accesso scegli **Password dimenticata?**, richiedi il codice via email e imposta una nuova password. È il recupero del login, non dei backup esportati.
- **Profilo locale:** scegli **Password dimenticata? Usa la chiave di recupero**. Inserisci la chiave di quel profilo, imposta la nuova password e conserva la nuova chiave generata. Senza password e senza chiave il diario locale non è recuperabile.
- **Backup:** serve sempre la password usata per esportare quella copia. Il reset dell’account o del profilo non cambia la password dei backup precedenti e non li rende recuperabili senza di essa.

## Privacy, installazione e limiti

Se il browser lo consente, puoi installare la PWA dal suo menu **Installa app** o **Aggiungi alla schermata Home**. L’installazione non crea un backup e non trasforma il profilo locale in un account.

Su Android puoi anche installare l’app nativa: [scarica l’ultima versione dell’APK](https://github.com/federicocroletti-tech/noise-diary/releases/latest/download/diario-rumore.apk), aprila e consenti l’installazione quando Android lo chiede. Accedi con lo stesso account: episodi e audio sono condivisi con il sito, ma serve Internet. Gli aggiornamenti si installano sopra la versione esistente. Dettagli nella [guida Android](./android-app.md).

Dal menu Account o Profilo puoi eliminare l’intero diario con conferma esplicita. Questa operazione elimina gli episodi e gli audio dell’archivio selezionato, non i file scaricati, i backup esportati o gli altri profili locali.

- Non pubblicare episodi reali, registrazioni, chiavi o password nel repository.
- Raccogli solo dati necessari e separa fatti osservati, ipotesi e valutazioni professionali.
- L’app non genera PDF, lettere, fascicoli o allegati immagine.
- Non accerta responsabilità o conformità a limiti e non sostituisce consulenze legali, tecniche o sanitarie.

Per approfondire, leggi [Privacy](../PRIVACY.md) e [Disclaimer](../DISCLAIMER.md).

## Risolvere i problemi comuni

### Non vedo i miei episodi

Controlla account o profilo attivo, browser e ricerca. Un diario locale non compare automaticamente su un altro dispositivo o nell’account online.

### Il microfono non parte

Controlla i permessi del sito, la disponibilità del microfono e il messaggio di errore. Usa un browser aggiornato su HTTPS.

### Il file non viene importato

Verifica estensione, limite di 120 MiB e password del backup. Per un JSON ricontrolla sintassi, campi, codici e ID univoci usando il modello.

### Salvataggio o sincronizzazione non riusciti

Leggi il messaggio nell’app. Per l’account verifica la connessione; per il diario locale controlla che il browser consenta l’archiviazione. Non cancellare i dati del browser o gli originali nel tentativo di risolvere il problema: conserva prima un backup se possibile.

---

[Torna al README](../README.md)
