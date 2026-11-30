## User Input

> Esegui il progetto completo definito dal prompt utente e dall'audit iniziale nel repository C:\Federico\Progetti\noise-diary. Obiettivo: trasformare progressivamente l'applicazione esistente in un sistema enterprise per diario rumori, preservando dati e formati compatibili. Repository git branch main con commit preliminare f4835d9 già creato. Working tree clean previsto. L'utente ha autorizzato commit e push dopo ogni attività testata con successo. NON fare force push, non riscrivere la cronologia, non usare dati reali, non committare backup/secret/audio/planimetrie reali, non fare claim probatori o dB SPL certificati. Prima attività: Step 1 stabilizzazione ambiente/build/test/lint/E2E. Poi segue la roadmap: shell e design system, modello dati/provenance, tabella eventi, flusso evento, dettaglio, analisi audio, planimetria 2D, statistiche, report/export/fascicoli, condivisione, AI, 3D. Usa il framework esistente Angular 22/TypeScript/Ionic/Capacitor/Neon. Crea o aggiorna plan.md/tasks/checkpoints se necessari, usa audit docs/audit/NOISE_DIARY_CURRENT_STATE.md come source. Prima di ogni push, esegui i gate disponibili: build, test, lint, E2E solo se dipendenze/browser disponibili, responsive/visuale/accessibilità/sicurezza/privacy/performance quando eseguibili. Per ogni blocco documenta NOT VERIFIED e continua solo se non critico. Lavora per incrementi singoli: implementa, verifica, crea commit coerente, pusha. Le dipendenze npm attuali sono bloccate da EBUSY su node_modules/sass-embedded-win32-x64/dart-sass/src: risolvi isolando/ricostruendo node_modules senza toccare dati utente sensibili. Consulta l'audit e il codice esistente prima di modificare. Mantieni compatibilità di IndexedDB, backup, JSON, SQL, auth e API cloud. Il nome canonico resta Diario Rumore finché non viene fornita una decisione diversa; non rinominare globalmente. Produce risultati e evidenze, ma non terminare dopo il solo piano.

**Project started**: 2026-11-30T01:27:01Z

## Tasks

### Phase: Foundation 📌 71537fd

- ✅ t1 [teamlead] Establish modernization constitution and guardrails (01:29:40Z→01:32:55Z, 3m 15s) [artifact: artifacts/constitution.md]

### Phase: Analysis

- 🔄 t2 [architect] Analyze current architecture, audit, data flows and compatibility risks (dispatched 01:35:58Z) [deps: t1]
- ✅ t3 [pm] Inventory current features, formats and observable behavior (01:36:47Z→01:38:22Z, 1m 35s) [deps: t1]

### Phase: Design & Strategy

- ⏳ t4 [architect] Design target enterprise architecture and contracts [deps: t2, t3]
- ⏳ t5 [dba] Define backward-compatible data and provenance evolution [deps: t2, t3]
- ⏳ t6 [ux] Specify shell, design system, responsive and accessibility flows [deps: t3, t4]
- ⏳ t7 [teamlead] Define incremental testing and verification strategy [deps: t2, t3]

### Phase: Implementation Plan

- ⏳ t8 [teamlead] Create traceable implementation plan and vertical task breakdown [deps: t4, t5, t6, t7]

### Phase: Plan Gate

- ⏳ t9 [teamlead] Validate plan coverage, sequencing and traceability [deps: t8]

⏳ [Execute + Validate phases — pending deep planning completion]

## Coordination Notes

- Topology: one in-scope group (G1 app); no grouping checkpoint required.
- t1 created `artifacts/constitution.md`; it records the prior plan's local-only scope conflict and Ionic's package-manifest declaration gap. App build/test/lint/E2E remain NOT VERIFIED because dependencies/tooling are unavailable; resolve environment before implementation or push.
- The constitution names the migration mode UPGRADE as an in-place, behavior-preserving refactor; this is a project-specific interpretation to reconcile with the orchestration label `brownfield-rewrite` during architecture analysis.
