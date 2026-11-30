# Noise Diary - Stato corrente AS-IS

> Audit iniziale richiesto per la trasformazione in sistema documentale enterprise.
> Data: 2026-11-30.
> Metodo: revisione del working tree, della cronologia recente, dei Markdown tecnici,
> del codice sorgente e della build statica esistente.
> Perimetro: repository locale `federicocroletti-tech/noise-diary`.

## Sintesi esecutiva

Il nome canonico verificato dalle evidenze è **Diario Rumore**. Il repository usa
anche il nome tecnico `noise-diary` e il nome evolutivo NOYSE nella documentazione,
ma non presenta una decisione approvata per un rinominamento globale. Il
rebranding non va quindi effettuato in questa fase.

Il prodotto reale è un'applicazione PWA Angular 22 con archiviazione locale
cifrata, account Neon opzionale, sincronizzazione cloud degli episodi e degli
audio, backup cifrato e una pagina planimetria parziale. Non è un sistema
enterprise completo e non contiene una pipeline acustica reale, report PDF/Excel,
fascicoli, condivisione autorizzata o statistiche spaziali avanzate.

La scelta architetturale per l'evoluzione è **refactor incrementale**, non
riscrittura. I dati esistenti, i profili locali, gli envelope cifrati, il formato
JSON storico, i backup `.ndbackup`, i repository IndexedDB e le API cloud devono
restare compatibili.

## Protezione del repository

- Branch iniziale: `main`, allineato con `origin/main`.
- Working tree iniziale: pulito.
- Remote: `origin https://github.com/federicocroletti-tech/noise-diary.git`.
- HEAD verificato: `f687250`, tag `android-v1.0.11`.
- Nessuna modifica reale a audio, backup, planimetrie o dati utente è stata
  eseguita in questo audit.
- `.gitignore` esclude `.env`, `.env.*`, `/backup/`, `*.ndbackup`, `/local-dev/`
  e `/social/`; il repository contiene un backup locale ignorato non utilizzato
  in questa revisione.
- Sono presenti build, cache e file Android generati nel checkout, ma non sono
  stati usati come prova di configurazioni remote o dati utente.
- Le istruzioni del repository vietano l'uso di dati reali nelle fixture,
  negli screenshot e nelle verifiche. Questo audit usa solo dati sintetici o
  controlli statici.

Fonti: [README.md](../../README.md), [.gitignore](../../.gitignore),
[DATA_CLASSIFICATION.md](../DATA_CLASSIFICATION.md),
[SECURITY.md](../../SECURITY.md).

## Architettura verificata

### Stack

- Angular 22 standalone, TypeScript 6, RxJS 7 e SCSS custom.
- Angular Service Worker nella build production.
- Capacitor 8 e progetto Android Gradle nativo.
- Web Crypto (`PBKDF2-SHA-256`, `AES-GCM`, `SHA-256`) e IndexedDB.
- Neon Auth, Neon Data API, PostgreSQL e Object Storage privato.
- PDF.js e analisi PDF planimetria lato client.
- Nessuna libreria grafica, table/grid, PDF/report, Excel o 3D installata nel manifest
  analizzato.

Fonti: [package.json](../../package.json),
[angular.json](../../angular.json),
[CURRENT_ARCHITECTURE.md](../CURRENT_ARCHITECTURE.md).

### Backend e dati

Il backend applicativo effettivo nel codice è Neon. I dati evento sono in
`diary_events`, gli audio in `diary_audio_clips`, con vincolo composito
`(user_id, id)`, isolamento RLS e relazione owner/evento. Blob e URL firmati sono
mediati dalla Function `diary-audio`. Le configurazioni remote distribuite non
sono state confermate perché non si sono effettuati login o operazioni cloud.

Fonte: [001_user_diaries.sql](../../database/migrations/001_user_diaries.sql),
[neon-auth.service.ts](../../src/app/services/neon-auth.service.ts),
[neon-diary.service.ts](../../src/app/services/neon-diary.service.ts),
[neon-audio.repository.ts](../../src/app/services/neon-audio.repository.ts),
[diary-audio/index.ts](../../functions/diary-audio/index.ts).

### Storage dei file

Le registrazioni sono blob salvati separatamente dai metadati; in modalità locale
eventi e clip sono cifrati prima di IndexedDB. Il modello locale contiene hash
SHA-256, nome file, MIME, dimensione, durata, origine e dispositivo dichiarato.
L'hash viene verificato in alcuni percorsi cloud, ma non costituisce prova di
origine, autore o autenticità.

Fonti: [audio-clip.repository.ts](../../src/app/audio/audio-clip.repository.ts),
[audio-recording.service.ts](../../src/app/audio/audio-recording.service.ts),
[noise-event.model.ts](../../src/app/domain/noise-event.model.ts).

## Inventario delle pagine e route

| Route    | Obiettivo reale                                                                        | Stato                                                                           |
| -------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `/`      | Accesso account, profili locali, creazione/modifica episodi, elenco/dettaglio e backup | Implementata, ma il componente principale concentra responsabilità eterogenee   |
| `/guida` | Guida utente integrata                                                                 | Implementata e accessibile prima del login                                      |
| `/mappa` | PDF planimetria, crop locali, punti percepiti e filtro temporale                       | Implementata parzialmente; separata dagli altri dati solo tramite session guard |

Fonte: [app.routes.ts](../../src/app/app.routes.ts),
[app.html](../../src/app/app.html),
[floor-map.ts](../../src/app/floor-map/floor-map.ts).

Le schermate attese per dashboard enterprise, tabella eventi dedicata, analisi,
statistiche, report, fascicoli e condivisione non sono pagine autonome.

## Funzionalità complete nel perimetro attuale

1. Account Neon: registrazione, login, OTP email, reset password, logout e sessione.
2. Profili locali separati con password, chiave recupero, PBKDF2/AES-GCM e
   IndexedDB cifrata.
3. Creazione, modifica motivata, correzione con snapshot, cancellazione, ricerca
   e ordinamento degli episodi.
4. Registrazione esplicita del microfono con limiti di durata/dimensione,
   pausa/ripresa ove supportata, hash SHA-256, riproduzione, download ed eliminazione.
5. Allegamento di file audio supportati fino al limite definito dall'app.
6. Backup cifrato con eventi e clip, importazione additiva e sostitutiva,
   risoluzione conflitti per ID e import JSON storico con avviso.
7. Blocco locale automatico dopo inattività e al passaggio in background.
8. Planimetria PDF: analisi delle pagine/locali, crop, marker e posizione evento.
9. Applicazione Android tramite Capacitor con percorso file nativo.
10. Guida utente integrata e controlli di contenuto nel repository.

Le funzionalità vanno considerate **complete solo rispetto ai flussi limitati
attuali**, non come idoneità probatoria, forense o fonometrica.

## Funzionalità parziali

- Il componente `App` coordina auth, form, backup, profili, listing, dettaglio
  e audio; serve estrarlo in responsabilità più piccole.
- L'elenco usa card/righe custom, non una tabella enterprise con colonne
  configurabili, ordinamento completo, selezione multipla o azioni batch.
- La data/ora è salvata principalmente come ISO/UTC, senza fuso originale,
  precisione dichiarata e intervallo osservato locale verificato in modo esaustivo.
- La correzione conserva motivo e snapshot, ma non costituisce una history
  append-only immutabile né include un audit trail applicativo completo.
- Il modello contiene entità preparatorie `AudioAnalysis`, `ExternalMeasurement`,
  `AuditEvent`, `ExportRecord`, `ApplicationSettings` e misure, ma gran parte non
  è collegata a flussi persistenti.
- Il pannello frequenze è esplicitamente un placeholder senza algoritmo.
- Il sistema statistico contiene solo conteggio e media aritmetica dell'intensità
  soggettiva. Non genera distribuzioni, trend o statistiche tecniche.
- La mappa 2D è locale al browser, non ha modellazione 3D, calibrazione
  metrica verificata o coordinamento multi-proprietà.
- Il cloud ha righe, blob, RLS e URL firmati, ma concorrenza, reconciliazione
  parziale DB/Storage, quote, retry, audit remoto e revoca ruoli richiedono
  verifica live.
- I backup e gli export non dispongono di selezione evento, redazione, manifest
  completo, PDF/A o fascicolo.

## Funzionalità documentate ma assenti o simulate

- Analisi audio con forma d'onda, spettrogramma, spettro medio, bande e energia:
  assenti; il pannello mostra sempre “Analisi non disponibile”.
- PDF, Excel, CSV, ZIP, manifest e fascicolo documentale: assenti.
- Dashboard temporale/spaziale: assente; solo statistiche soggettive minime.
- Condivisione controllata con ruoli, scadenza e revoca: assente.
- GPS georeferenziato e coordinate esterne: assente.
- Immagini, video e allegati documentali: assenti.
- Ruoli amministrativi applicativi e autorizzazioni esterne: assenti.
- 3D dell'abitazione: assente.
- AI di classificazione/somiglianza con pipeline riproducibile: assente.
- Certificazione, prova probatoria o misura fonometrica: assenti per design
  intenzionale e vanno mantenute assenti.

## Inventario dell'audit visivo

La build statica esistente è stata aperta dal browser integrato in modo
`file://`. È stata verificata la pagina iniziale account, il cambio ai profili
locali e la guida integrata. Non sono stati creati profili reali o sintetici
persistenti né sono stati effettuati login remoti.

Risultati iniziali:

- Shell scura leggibile, gerarchia principale chiara e disclaimer visibile.
- Header compatto ma il contenuto account ha un layout verticale molto stretto
  nella viewport desktop osservata.
- Guida accessibile e ben strutturata, con indice interno e frasi di limite
  corrette.
- La guida contiene un blocco non tecnico molto esteso: può risultare difficile
  da consultare sullo smartphone durante un episodio stressante.
- Il disclaimer è presente ma il termine “misurazioni” nello stato iniziale
  richiede comunque attenzione perché può essere frainteso fuori contesto.
- Il componente principale comprime modulo, elenco e dettaglio in una singola
  pagina; ciò aumenta il rischio di overflow, densità e perdita del contesto.
- Nessuna tabella dedicata; i dati sembrano essere presentati come card/lista
  anziché come griglia operabile.
- Il routing hash supporta direttamente la guida e la mappa, ma la navigazione
  principale non offre ancora una shell enterprise univoca.

Verifiche desktop/mobile/tema/zoom non esaustive in questa fase per la mancanza
di server locale e per il blocco del ripristino delle dipendenze.

## Audit dei flussi

- Primo accesso: account o locale presentati chiaramente; nessun dato reale testato.
- Creazione evento: disponibile nel componente principale, con dati soggettivi
  separati dalle ipotesi nel testo, ma il modulo è molto lungo.
- Salvataggio senza audio: implementato, da verificare end-to-end dopo il restore.
- Registrazione/audio: implementata con permesso esplicito e limiti; replay,
  upload e errori richiedono verifica reale su dispositivo.
- Annullamento registrazione: codice presente; stato UI da verificare.
- Errore microfono/file: messaggi presenti; test browser reali non eseguiti.
- Audio grande/non supportato: limiti presenti nel repository/UI.
- Modifica/correzione: snapshot e motivo implementati.
- Dettaglio: parziale e non organizzato in tab completa.
- Analisi audio: non disponibile.
- Planimetria: PDF, crop e marker implementati; calibrazione e 3D assenti.
- Export: backup cifrato; PDF/Excel/fascicoli assenti.
- Condivisione/revoca: assenti.
- Cancellazione: conferma esplicita, ma la cancellazione non copre copie
  browser, file scaricati o backup esportati.
- Recupero errori: presenti in molti percorsi; rollback atomico cloud incompleto.

## Problemi critici e prioritizzati

| Priorità | Problema                                                                                                     | Evidenza                                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0       | Errori intermedi tra PostgreSQL e Object Storage possono lasciare stato parziale o sovrascritture incoerenti | [neon-diary.service.ts](../../src/app/services/neon-diary.service.ts), [neon-audio.repository.ts](../../src/app/services/neon-audio.repository.ts) |
| P0       | Configurazione remota Neon, SMTP, RLS e Function non verificata in esercizio                                 | [neon-config.ts](../../src/app/services/neon-config.ts), [FUNCTION](../../functions/diary-audio/index.ts)                                          |
| P1       | Nessuna analisi audio reale; il placeholder può generare aspettative errate                                  | [ADR-001](../features/noise-event-analysis/ADR-001-local-audio-analysis.md), [app.html](../../src/app/app.html)                                    |
| P1       | Il componente principale concentra UI, auth, persistence e dominio                                           | [app.ts](../../src/app/app.ts)                                                                                                                     |
| P1       | Mancano fuso originale, precisione, intervallo osservato strutturato e schema/provenance completo            | [noise-event.model.ts](../../src/app/domain/noise-event.model.ts)                                                                                  |
| P1       | Nessuna history append-only firmata o audit trail immutabile; la correzione è mutabile nel client            | [noise-event.model.ts](../../src/app/domain/noise-event.model.ts)                                                                                  |
| P1       | Tabella enterprise assente: filtri, batch, selezione colonne e azioni batch non sono disponibili             | [app.html](../../src/app/app.html)                                                                                                                 |
| P1       | Nessun CSP, timeout inattività locale rimane da verificare e nessun ruolo applicativo esterno                | [index.html](../../src/index.html), [PROJECT_STATUS.md](../../PROJECT_STATUS.md)                                                                   |
| P1       | Scritture cloud sull'intero elenco e nessuna revisione ottimistica                                           | [NOYSE_EVOLUTION.md](../NOYSE_EVOLUTION.md)                                                                                                        |
| P1       | Backup/import non garantiscono round-trip completo né riconciliazione atomica cloud                          | [local-backup.service.ts](../../src/app/services/local-backup.service.ts)                                                                          |
| P2       | Performance del bundle, media base64 in memoria e caricamento sequenziale audio da migliorare                | [CURRENT_ARCHITECTURE.md](../CURRENT_ARCHITECTURE.md)                                                                                              |

## Debito tecnico

- Root component troppo grande e forte accoppiamento.
- Mancanza di routing/pagine separate per dominio.
- Test unitari presenti ma dipendenze non ripristinabili nell'ambiente attuale.
- Nessun lint TypeScript, ma solo Prettier su Markdown/YAML/tool.
- Nessuna pipeline di analisi digitale riproducibile.
- Nessun data version manifest per export, backup o derivati.
- Nessuna separazione persistente tra osservazioni, misurazioni, ipotesi,
  valutazioni professionali e prove esterne.
- Nessuna gestione completa delle cancellazioni cloud e rimozione delle copie.
- Nessun modello di condivisione o controllo autorizzativo esterno.

## Domini presenti o preparatori

| Entità richiesta     | Stato                                                    |
| -------------------- | -------------------------------------------------------- |
| `NoiseEvent`         | Presente                                                 |
| `AudioEvidence`/clip | Presente come `AudioClip`, separato dal modello evento   |
| `AudioDerivative`    | Assente                                                  |
| `AudioAnalysis`      | Tipo preparatorio, nessuna pipeline                      |
| `Property`/`Floor`   | Assenti                                                  |
| `FloorPlan`          | Presente parzialmente come `StoredPlan/PlanRoom` locale  |
| `Room`               | Presente come testo e come locale planimetria            |
| `SpatialObservation` | Presente in parte come `planX/planY/planId`              |
| `Attachment`         | Solo audio; tipo generico assente                        |
| `Report`             | Assente                                                  |
| `Share`              | Assente                                                  |
| `AuditEvent`         | Tipo preparatorio, nessun flusso persistente             |
| `Measurement`        | Solo tipi preparatori; nessuna misura certificata        |
| `DeviceProfile`      | Metadati parziali nell'audio, nessun profilo persistente |

## Decisione architetturale

Eseguire un **refactor incrementale** del frontend esistente con:

1. separazione progressiva delle responsabilità di `App`;
2. schema/provenance versionato compatibile;
3. nuova shell dell'applicazione e route di funzionalità;
4. tabella eventi reale;
5. dettaglio organizzato in sezioni;
6. modello originale/derivato/hash/audit separato;
7. pipeline audio esplicita solo dopo stabilizzazione;
8. planimetria 2D mantenuta separata ma integrata;
9. report esportazioni e condivisione solo in fasi successive.

La riscrittura completa non è giustificata: esistono modelli dati, repository,
vault, backup, auth, SQL, Function, planimetria e test da preservare.

## Navigazione proposta

1. `/` Dashboard o riepilogo neutrale.
2. `/eventi` Tabella/lista eventi con filtri, ordinamento e azioni.
3. `/eventi/nuovo` Registrazione rapida.
4. `/eventi/:id` Dettaglio con riepilogo, audio, analisi, posizione e history.
5. `/mappa` Planimetria 2D.
6. `/statistiche` Con filtri e dati soggettivi chiaramente etichettati.
7. `/report` Generazione assistita PDF/Excel/fascicolo.
8. `/condivisioni` Solo dopo implementazione autorizzativa backend.
9. `/guida` Mantiene la route esistente.

Nessuna route nuova va implementata nello Step 1; la proposta deriva dall'audit.

## Modello iniziale di tabella eventi

Colonne base:

- data/ora di inizio;
- luogo;
- stanza;
- tipologia;
- intensità soggettiva;
- andamento;
- effetti;
- stato;
- conteggio audio;
- punto planimetrico;
- ultima modifica;
- origine del dato;
- stato di completezza.

Funzioni richieste nel backlog:

- ricerca;
- filtri;
- ordinamento;
- paginazione;
- densità;
- selezione di righe;
- azioni Apri/Modifica/Export/Cancella;
- vista mobile senza perdita di dati;
- navigazione da tastiera e focus.

## Primo step raccomandato

**Step 1 - Stabilizzazione.**

Obiettivi:

- rendere verdi build, unit test, lint contenuti e ripristino dipendenze;
- definire un server locale riproducibile per GUI/E2E;
- separare i problemi preesistenti senza modificare il formato dati;
- configurare lint e typecheck verificabili;
- documentare i limiti dell'E2E e dell'ambiente Windows;
- aggiungere test per dati sintetici e regressioni critiche;
- correggere routing, overflow, tema e accessibilità solo dopo baseline.

Non avviare nuove feature, pipeline audio, report o condivisione nello stesso step.

## Baseline eseguita

| Comando                 | Esito          | Evidenza/limite                                                                   |
| ----------------------- | -------------- | --------------------------------------------------------------------------------- |
| `npm test`              | NON VERIFICATO | Dipendenze assenti; Angular builder non trovato                                   |
| `npm run build`         | NON VERIFICATO | Dipendenze assenti; Angular builder non trovato                                   |
| `npm run lint`          | NON VERIFICATO | Prettier non trovato perché dipendenze assenti                                    |
| `npm run content:check` | PASSATO        | Controllo contenuti superato; revisore situazione noise non assegnato             |
| `npm run e2e`           | NON VERIFICATO | `@playwright/test` non risolto dall'installazione locale                          |
| `npm ci`                | BLOCCATO       | Windows riscontra `EBUSY` su `node_modules/sass-embedded-win32-x64/dart-sass/src` |
| `npm install`           | BLOCCATO       | Stesso `EBUSY`/rename su la stessa directory Sass                                 |

La build statica preesistente in `dist/` è stata ispezionata nel browser integrato:
accettato il caricamento della shell account, del cambio profili locali e della
guida. Non è stata verificata una build aggiornata.

## Evidenze non verificabili

- Configurazione Neon distribuita e provider SMTP attuale.
- Due account remoti reali e isolamento RLS/storage.
- Requisiti/quote/costi del provider.
- Comportamento reale dell'app Android su dispositivo.
- Registrazione microfono, decodifica audio e upload cloud.
- Screen reader, tastiera e zoom su tutti i viewport.
- Light/dark theme: il repository usa principalmente tema dark custom e non
  risulta uno switch tema integrato verificato.
- WCAG convalida completa.
- Scansione completa segreti e cronologia Git.

## Domande bloccanti

1. Esiste già un browser o ambiente Playwright approvato e utilizzabile in modo
   stabile su questo checkout?
2. La configurazione Neon distribuita può essere verificata senza esporre
   credenziali o dati utente reali?
3. Qual è il nome canonico approvato: `Diario Rumore`, `NoiseDiary`, `Noyse`,
   `Casa Senza Misteri` o altro?
4. L'applicazione deve mantenere solo il modello locale/cloud esistente o il
   backend deve essere consolidato prima delle nuove funzionalità?
5. I requisiti PDF/Excel richiedono formati standard immediati o solo un primo
   MVP selettivo?

## Primo incremento tecnico consigliato

Il primo intervento deve essere un lavoro di ambiente e stabilizzazione:

- risolvere o isolare il lock `node_modules` nel filesystem Windows;
- eseguire `npm ci` con un ambiente libero da altri processi;
- verificare test, build e lint;
- congelare un baseline sintetico per i flussi locale e guardie;
- aggiungere solo test caratterizzanti prima di estrarre il root component;
- non modificare formati dati o cambiamenti backend nello Step 1.
