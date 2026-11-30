# Project Structure

## Classification and topology

- **Project type**: full-stack web application (Angular browser/PWA frontend, Neon-hosted data/auth and a serverless audio Function), with a Capacitor Android target.
- **Authoritative topology**: one in-scope module, `app`, group **G1**, 8,586 effective JS/TS LOC and zero inter-module edges (`project-topology.md`). The profile-wide 111,900 LOC is a rough inventory and is not the grouping basis.
- **Scope**: `src/` Angular app plus `database/` SQL and `functions/diary-audio/`; Android and generated `dist/`, caches, `node_modules/`, backup and local-dev material are not treated as application source units.

## Measured source inventory

PowerShell file enumeration at the repository baseline counted 46 files under `src/`:

| Area        |  Files | Observed responsibility                                                                                                              |
| ----------- | -----: | ------------------------------------------------------------------------------------------------------------------------------------ |
| `src/app/`  |     43 | Standalone Angular root, guide and floor-map UI; domain models; local/cloud services; audio and plan components/services; unit specs |
| `src/` root |      3 | `main.ts`, global SCSS, `index.html`                                                                                                 |
| **Total**   | **46** |                                                                                                                                      |

`src/app/` file groups measured by directory:

| Path relative to `src/app/` |  Files |
| --------------------------- | -----: |
| root                        |      6 |
| `audio/`                    |      4 |
| `audio/models/`             |      1 |
| `domain/`                   |      3 |
| `floor-map/`                |      9 |
| `services/`                 |     17 |
| `user-guide/`               |      3 |
| **Total**                   | **43** |

Other in-scope top-level areas: one SQL migration under `database/migrations/`; the `functions/diary-audio/` source package has three first-party files (entrypoint, package manifest and lockfile), excluding its nested installed dependencies. These counts are path enumeration, not LOC estimates.

## Layers and functional areas

- **Bootstrap/configuration**: `src/main.ts` bootstraps standalone `App`; `app.config.ts` registers hash routing, scroll behavior, global error listeners and production service worker; `app.routes.ts` lazy-loads guide and floor-map.
- **Presentation/orchestration**: `src/app/app.ts`, `app.html`, `app.scss` hold account/local access, diary list/form/detail, import/export, audio and lifecycle interactions. `user-guide/` and `floor-map/` are standalone route components.
- **Domain**: `domain/noise-event.model.ts` defines event enums, interfaces, correction snapshots, and runtime validation; `noise-action-suggestions.ts` returns user-facing suggestions/disclaimer.
- **Persistence/security**: local profile/vault, encrypted IndexedDB event/audio repositories, legacy JSON import, and encrypted backup services; separate Neon auth/data/audio clients.
- **Floor-plan/audio utilities**: PDF parsing/cropping, local plan store, microphone recording, audio validation/hash and clip repository.
- **Backend/data boundary**: PostgreSQL migration, Neon Data API/Auth client, and JWT-validated `diary-audio` function for private object storage.

The root `App` currently has the only user-facing root diary route; list, form, event detail, account selection and authentication modes are internal states, not distinct routes. `/guida` and `/mappa` are lazy standalone routes. Enterprise table, statistics, reports, case files, sharing, AI, and 3D routes are not present in the inspected route table.

## Entry points

| Entry             | Source                                       | Role                                                                    |
| ----------------- | -------------------------------------------- | ----------------------------------------------------------------------- |
| Browser bootstrap | `src/main.ts:1`                              | `bootstrapApplication(App, appConfig)`                                  |
| Root route        | `src/app/app.routes.ts:16`                   | `/`, title Diario Rumore, root component is bootstrapped by Angular     |
| Guide route       | `src/app/app.routes.ts:5-8`                  | `/guida`, lazy-loads `UserGuide`                                        |
| Floor map route   | `src/app/app.routes.ts:10-14`                | `/mappa`, uses `sessionGuard` then lazy-loads `FloorMap`                |
| Audio Function    | `functions/diary-audio/index.ts:92-93`       | Fetch handler at configured deployment URL, preflight plus POST actions |
| SQL schema        | `database/migrations/001_user_diaries.sql:1` | Neon `diary_events`, `diary_audio_clips`, owner policies and FK         |
| Native shell      | `capacitor.config.ts`                        | Capacitor Android wrapper; not a separate web application route         |

## Key configuration files

- `package.json`: npm scripts and Angular, TypeScript, Capacitor, Neon, PDF.js, Playwright and test dependencies.
- `angular.json`: standalone application build, production budgets, Service Worker, unit-test builder; development configuration can include a local PDF asset.
- `src/app/app.config.ts`: hash-based routes, scroll restoration and service-worker registration policy.
- `src/app/services/neon-config.ts`: public client endpoint configuration; it is not evidence that these services are deployed or reachable.
- `functions/diary-audio/index.ts`: reads the runtime environment names for S3-compatible storage, JWT issuer/JWKS and signing.
- `database/migrations/001_user_diaries.sql`: persistent cloud schema and row-level ownership predicates.
- `capacitor.config.ts`, `ngsw-config.json`, `playwright.config.ts`: native container, PWA cache, and E2E configuration.

## Current route units versus roadmap

The route/component boundaries are captured in `unit_graph.yaml`. Keep current identity and existing URLs; do not infer a new route or feature from a model type, fixture, placeholder panel or audit roadmap. Step 2 may add the shell/nav while preserving `/`, `/guida`, and `/mappa`; route additions for enterprise screens belong to subsequent approved design/implementation increments.

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/project-topology.md` — G1 and authoritative JS/TS module graph.
- `.github/modernize/rearchitecture/artifacts/constitution.md` — scope and compatibility constraints.
- `docs/audit/NOISE_DIARY_CURRENT_STATE.md#Architettura verificata` and `#Inventario delle pagine e route` — current system composition.
- `package.json`, `angular.json`, `src/main.ts`, `src/app/app.routes.ts`, `src/app/app.config.ts`, and `functions/diary-audio/index.ts` — directly inspected entry points/config.

## Evidence Mapping

- `project-topology.md#Module Groups` → G1-only classification; no artificial package/module boundaries.
- `NOISE_DIARY_CURRENT_STATE.md#Inventario delle pagine e route` → current external route units and absent enterprise routes.
- File enumeration command results → measured directory counts in this document.
