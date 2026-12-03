# Palazzina digitale

Stato: **fase 1 (vista 2D) completata e validata**; fase 2 (vista 3D) descritta in fondo.
Questo documento è pubblico: esempi e schermate usano solo dati sintetici. I dati reali della
palazzina restano nell’archivio privato del titolare (account con RLS o profilo locale cifrato) e,
per lo sviluppo, in `local-dev/` (ignorata da git).

## 1. Analisi dello stato iniziale

- **Architettura:** Angular 22 standalone (signals, rotte lazy, hash routing), PWA su GitHub Pages,
  Android con Capacitor, Neon (Auth, Data API, PostgreSQL con RLS per `user_id`, Function per gli
  audio). La shell `App` gestisce sessione, diario e ciclo di vita degli archivi; le sezioni
  `/mappa` e `/guida` sono caricate a richiesta e comunicano con la shell tramite `MapContext`.
- **Persistenza:** per ogni diario esiste uno _scope_ (`local:<profilo>` cifrato AES-GCM in
  IndexedDB oppure `account:<utente>` nel cloud). La piantina (`HomePlanStore`) è il modello di
  riferimento usato anche per la palazzina.
- **Dati già presenti:** episodi (`NoiseEvent`, con posizione di ascolto e sorgente sempre
  “ipotesi”), registrazioni audio collegate agli episodi, piantina della casa con testo libero
  “piano di sopra/sotto”. **Assenti:** scale, piani, appartamenti, proprietari, occupanti,
  interventi, documenti e segnalazioni all’amministratore.
- **Vincoli:** nessuna attribuzione automatica dei rumori a persone o unità; nessun dato reale nel
  repository pubblico, nei test o negli screenshot; ruoli multi-utente solo concettuali; bundle
  iniziale entro 500 kB grazie al caricamento lazy.

## 2. Proposta UX/UI (vista 2D)

Mockup (dati sintetici):

```text
Palazzina                         [Vista 2D | Vista 3D] [Modalità riservata] [Altre azioni ▾]
Scala [Tutte|D|E]  Piano [Tutti ▾][↑][↓]  Stato [Tutti ▾]  Appartamento [▾]  Cerca [interno o nome]
12 unità corrispondono su 12 · 2 con episodi collegati      [⌂ Il mio appartamento] [Azzera filtri]
┌──────────┬──────────────────────┬──────────────────────┐ ┌ Scheda ────────────────────────┐
│ Piano    │ Scala D · ascensore  │ Scala E · ascensore  │ │ Scala E · 2° piano             │
│          │ [vano] [torrino]     │ [vano]               │ │ Interno 8   ⌂ mio · Documentato│
│ 3° piano │ ▤ [7bis Mansarda]    │ ░ non servito ░      │ │ Proprietari, occupanti, stato  │
│ 2° piano │ ▤ [5 ●] [6 ◐]        │ ▤ [⌂8 ● ③] [9 ?]     │ │ Note, fonte, verifica          │
│ 1° piano │ ▤ [3 ?] [4 ○]        │ ▤ [10 ?] [11 ● !]    │ │ Confinanti: sopra, sotto, …    │
│ P. terra │ ▤ [1 ●] [2 ?]        │ ▤ [12 ?]             │ │ Episodi collegati · Riferimenti│
└──────────┴──────────────────────┴──────────────────────┘ └────────────────────────────────┘
Legenda: ● proprietario ◐ locazione ○ libero ◆ altro uso ? non disponibile · anello azzurro
ascolto · anello arancio ipotesi di provenienza · ⌂ mio · bordo tratteggiato da verificare
Parti comuni dell’edificio: [Locale tecnico] [Cantine · 1° interrato]
```

- **Spaccato schematico:** tabella semantica con scale in colonna e piani in riga; ogni cella è un
  pianerottolo con il segno di scala e ascensore. Le posizioni non sono planimetriche.
- **Navigazione e filtri:** scala (segmenti), piano (select con frecce su/giù), stato (con episodi
  collegati, mio, da verificare, stati di occupazione), appartamento (select che apre la scheda),
  ricerca per interno (`12`, `D12`, `int. 12`) o proprietario, senza accenti. Ciò che non
  corrisponde resta visibile ma attenuato, per non perdere il contesto.
- **Scheda:** pannello affiancato su schermi ampi, foglio a tutto schermo sotto 1100 px; focus sul
  titolo all’apertura, `Esc` chiude e riporta il focus alla tessera.
- **Stati sempre leggibili:** colore, simbolo e testo nel nome accessibile; legenda esplicita.
- **Modalità riservata:** un interruttore nasconde nominativi, stati, note, riferimenti e
  collegamenti e blocca le modifiche, per mostrare lo schermo ad altri.
- **Nessun dato inventato:** valori assenti mostrati come “dato non disponibile” o
  “da verificare”; ogni elemento ha fonte e grado di verifica.

## 3. Modello dati

Formato `noise-diary-building` versione 1 (`src/app/building/building.model.ts`), validato a ogni
lettura e scrittura; un file preparato a mano viene completato con valori neutri, mai dedotti.

| Entità              | Campi principali                                                                                                                                                                               |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BuildingRegistry`  | nome, note, `levelNames`, `staircases`, `units`, `spaces`, `relations`, `eventLinks`, `geometry` facoltativa                                                                                  |
| `BuildingGeometry`  | forma reale: corpi rettangolari in metri (`x`, `y`, `w`, `d`), piani minimo e massimo, tipo (`units`, `core`, `other`), scala, unità collocate dalla pianta, direzione di affiancamento, nord |
| `Staircase`         | id (es. `D`), etichetta, piano minimo e massimo, ascensore (sì, no, da verificare), note, verifica, fonte                                                                                      |
| `BuildingUnit`      | scala, piano, interno come testo (`12`, `68-69`, `7bis`), tipo, etichetta, ordine sul pianerottolo, proprietari, occupanti, stato, mio, note, codici documentali, riferimenti, verifica, fonte |
| `CommonSpace`       | vano scala, ascensore, locale tecnico, cantine, copertura e altri; scala e piano facoltativi (intero edificio o più piani)                                                                     |
| `ElementRelation`   | sopra, sotto, di fianco, stesso pianerottolo, con nota, verifica e fonte                                                                                                                       |
| `EventLink`         | episodio verso unità o spazio, relazione `listening`, `suspected-source` (ipotesi) o `mentioned`, nota, data                                                                                   |
| `BuildingReference` | segnalazione, intervento o documento: titolo, data, nota, fonte (riferimento testuale, nessun file)                                                                                            |

- Verifica: `documented` (da un documento citato in `source`), `declared` (dal titolare),
  `to-verify`.
- Persone: `{ name, role }` con il ruolo riportato dalla fonte (es. `P/I`, `PR`, `IN`).
- Gli episodi non collegati esplicitamente come ascolto sono contati sull’appartamento del
  titolare, perché sono annotati nel suo diario. Nessun’altra attribuzione è automatica.
- Estendibilità: fino a 30 scale, piani da −10 a 200, nomi dei piani personalizzabili, nuove scale
  aggiungibili da **Altre azioni → Aggiungi una scala** senza modifiche al codice.

Esempio sintetico minimo:

```json
{
  "format": "noise-diary-building",
  "version": 1,
  "staircases": [{ "id": "A", "minLevel": 0, "maxLevel": 1 }],
  "units": [{ "id": "A1", "staircaseId": "A", "level": 1, "interno": "1" }]
}
```

## 4. Architettura tecnica

```mermaid
flowchart LR
  App[App shell] -- scope, eventi, sessione, ruolo --> Ctx[MapContext]
  Routes[palazzina lazy] --> Guard[buildingGuard] --> Page[BuildingPage]
  Guard --> Access[BuildingAccess]
  Page --> Access
  Page --> Store[BuildingStore]
  Page --> Plan2D[BuildingPlan2d]
  Page --> Card[BuildingCard]
  Card --> Store
  Store -->|profilo locale| IDB[(IndexedDB cifrata)]
  Store -->|account| Remote[NeonBuildingRemote] --> PG[(diary_buildings con RLS)]
  Ctx --> Page
```

- **Tutto lazy:** modello, store, componenti e accesso al cloud sono nel chunk della rotta; la
  shell contiene solo voce di menu, voce di rotta e due segnali in `MapContext` (`diaryScope`,
  `role`).
- **Autorizzazione:** una sola funzione pura, `buildingCapabilities(sessione, ruolo, riservata)`,
  decide accesso, vista 3D, dati personali, collegamenti e modifica. Oggi esiste solo il ruolo
  `owner`; il ruolo `viewer` (account futuri a cui il titolare darà accesso al diario) non vede la
  palazzina, per scelta del titolare. Nel cloud la policy RLS della migrazione 003 consente
  lettura e scrittura al solo titolare.
- **Ciclo di vita:** la pagina apre lo store sullo scope del diario aperto e lo chiude quando si
  esce dalla sezione o il diario si blocca: i dati di terzi restano in memoria solo mentre servono.
- **Eliminazione:** eliminare il diario elimina anche la palazzina (cloud e profilo locale).
- **Sviluppo:** in modalità sviluppo, se il diario non ha una palazzina, viene caricata
  `local-dev/palazzina.json` (mai nei browser automatizzati né nella build di produzione).
- **Cloud:** applicare `database/migrations/004_building_registry.sql` al progetto Neon prima di
  usare la sezione con l’account.

## 5. Componenti

| Componente o modulo                       | Responsabilità                                                                           |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| `building.model.ts`                       | Tipi, validazione, normalizzazione, etichette italiane                                   |
| `building.query.ts`                       | Filtri, ricerca, viste delle unità, riepilogo collegamenti, relazioni, struttura guidata |
| `building.access.ts`                      | Capacità per sessione, ruolo e modalità riservata                                        |
| `building.store.ts`                       | Lettura e scrittura per scope, cifratura locale, seed di sviluppo                        |
| `building-remote.ts`                      | Tabella `diary_buildings`, caricata solo quando serve                                    |
| `building.guard.ts`, `building.routes.ts` | Rotta lazy riservata al titolare a diario aperto                                         |
| `BuildingPage`                            | Stato condiviso (filtri, selezione, vista), barra filtri, legenda, parti comuni          |
| `BuildingPlan2d`                          | Spaccato 2D accessibile                                                                  |
| `BuildingCard`                            | Scheda, modifica, collegamenti agli episodi, riferimenti                                 |
| `BuildingSetup`                           | Creazione guidata della struttura e aggiunta di scale                                    |

## 6. Piano di sviluppo per fasi

1. ✅ Analisi dell’architettura e dei dati disponibili.
2. ✅ Modello dati, validazione e logica di consultazione con test unitari.
3. ✅ Policy di accesso, store per scope, migrazione 003 e integrazione nella shell.
4. ✅ Vista 2D, scheda con modifica e collegamenti, creazione guidata e importazione.
5. ✅ Test funzionali, responsive, di accessibilità, privacy e autorizzazione.
6. ✅ Fase 2: vista 3D sugli stessi dati e sullo stesso stato della 2D. Con `geometry` la vista
   segue la pianta reale (unità nei corpi della loro scala, piani senza schede e parti non
   censite come volumi grigi, freccia del nord); se un’unità non trova un corpo torna lo schema.
7. Prossimi passi: altre scale, cantine e box come unità, eventuale condivisione con account
   visualizzatori solo dopo decisione esplicita del titolare e revisione privacy.

## 7. Criteri di accettazione (fase 1)

- La sezione è raggiungibile solo a diario aperto e dal titolare; un collegamento diretto senza
  sessione riporta all’accesso; il blocco del diario chiude la sezione e libera la memoria.
- Sono rappresentate tutte le scale, i piani e le unità del file, con i piani non serviti distinti.
- Filtri per scala, piano, appartamento e stato; ricerca per interno o proprietario; la scheda si
  apre con clic, tocco o tastiera.
- Ogni dato assente compare come “dato non disponibile” o “da verificare”; nessun valore dedotto.
- Gli appartamenti con episodi collegati sono evidenziati e la legenda spiega ogni stato.
- In modalità riservata nominativi e collegamenti non sono presenti nel DOM, la ricerca per nome è
  disattivata e le modifiche sono bloccate.
- Nessuno scorrimento orizzontale della pagina a 360, 820 e 1440 px; nessuna violazione axe grave
  o critica (WCAG 2.1 A e AA).

## 8. Rischi tecnici e correttivi

| Rischio                                               | Correttivo                                                                         |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Dati di terzi esposti (schermo condiviso, repository) | Modalità riservata; dati solo nell’archivio privato; seed in `local-dev/` ignorata |
| Attribuzione impropria dei rumori                     | Collegamenti solo espliciti; “ipotesi di provenienza” etichettata e spiegata       |
| Migrazione 003 non applicata nel cloud                | Messaggio d’errore esplicito; l’eliminazione del diario non fallisce               |
| Crescita del bundle iniziale                          | Funzionalità interamente lazy: nella shell restano voce di menu e rotta            |
| Fonti discordanti (riparti diversi, codici accorpati) | Unità marcate “da verificare” con nota sulla discrepanza                           |
| Scritture concorrenti da più dispositivi              | Vince l’ultima scrittura (un solo titolare); da rivedere con la condivisione       |
| Palazzina non inclusa nel backup `.ndbackup`          | Conservare il file importato; possibile estensione futura del backup cifrato       |

## 9. Dati mancanti da raccogliere

Categorie generali; l’elenco puntuale per la palazzina reale è privato, in `local-dev/`:

- stato di occupazione delle unità (il riparto non indica con certezza chi abita);
- occupanti diversi dal proprietario e loro decorrenza;
- intestazioni discordanti tra riparti e codici che raggruppano più posizioni;
- collegamento delle scale con gli interrati, cantine e box per scala;
- collocazione dei locali tecnici e verticali servite dagli impianti comuni;
- confinanti delle altre unità, dalle planimetrie dei singoli piani.

## 10. Test eseguiti

- Unit (Vitest): modello e normalizzazione, filtri e ricerca, riepilogo collegamenti, modalità
  riservata, relazioni, struttura guidata, policy di accesso, guard, store (cifratura locale,
  cloud, chiusura, seed di sviluppo).
- E2E (Playwright, desktop e Pixel 7): creazione guidata e modifica, ricerca, modalità riservata
  verificata sul DOM, importazione, evidenziazione, collegamento come ipotesi e apertura nel
  diario, accesso negato senza sessione e chiusura al blocco, tastiera e focus, assenza di
  scorrimento orizzontale, scansione axe-core WCAG 2.1 A e AA.

Comandi: `npm test`, `npx playwright test e2e/building.spec.ts`, `npm run build`.
