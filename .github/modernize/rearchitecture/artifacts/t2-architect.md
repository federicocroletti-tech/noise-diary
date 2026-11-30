# t2 — Current Architecture, Data Flows, and Compatibility Analysis

## Summary

Static, source-anchored analysis of the G1 Angular application and its current storage, authentication, audio, floor-plan, SQL, and Function interfaces. The evidence supports the constitution's incremental `UPGRADE` interpretation; it does not support a clean rewrite. The current runtime has four externally triggerable units: `/`, `/guida`, `/mappa`, and the configured `diary-audio` Function URL. Enterprise roadmap pages are not yet runtime units.

No source/configuration files were changed. No live Neon account, remote data, real user file, or real floor plan was accessed. This is architecture analysis, not a security review or runtime verification.

## Key architecture and compatibility findings

- `App` is the root runtime component and an oversized coordinator for account/local auth, vault lifecycle, event CRUD, import/export, audio, and map context. Treat it as a refactoring candidate, not as evidence that these behaviors are independent pages today.
- Account and local profiles use separate paths. Local event/audio records use profile-named IndexedDB and a local vault; Neon event rows and audio objects are separate cloud persistence paths. No automatic transfer between them is evidenced.
- Existing compatibility contracts include the v2 local event/audio IndexedDB stores and migration of readable legacy rows, the encrypted backup envelope/payload v1 and legacy JSON import warning, the `NoiseEvent` JSON shape, Neon `diary_events`/`diary_audio_clips` owner-scoped rows, and the JWT-authenticated audio Function action protocol. Preserve these additively.
- Local floor-plan persistence is a separate `noise-diary-plans` IndexedDB v1 record containing the PDF and extracted room image blobs. Unlike event/audio vault paths, the inspected `PlanStore` does not encrypt these blobs. This is a HIGH privacy/design risk against the repository's highly-confidential floor-plan classification; do not use real plans in development or tests. Human security/privacy review and an explicit protected-storage decision are needed before enterprise sharing/export work.
- Neon event/audio writes and object storage operations are not one atomic transaction. Static code reports partial-success errors, but live RLS, provider configuration, SMTP, Function deployment, and rollback behavior remain NOT VERIFIED.
- `NoiseEvent` stores ISO timestamps but no explicit source timezone/precision; correction snapshots are mutable event data, not an immutable audit log. Hashes are byte checks only, not provenance/authenticity. Keep user observations, subjective intensity, hypotheses, external measurements, and automated analysis distinguishable; make no legal, causal, certified, or measurement claims.
- The target roadmap must remain staged: shell/design system → additive data/provenance → events list/capture/detail → audio analysis only if clearly non-authoritative → 2D plan → subjective statistics → report/export → authorized sharing → AI only as a transparent aid → 3D only after prerequisites. The audit reports the latter flows absent or partial; do not infer them from preparatory model types.
- The manifest verifies Angular 22, TypeScript 6, Capacitor 8, Neon SDKs and PDF.js. It does not declare Ionic; Ionic usage is NOT VERIFIED. Keep the requested/current Angular and TypeScript stack and do not silently introduce or remove Ionic.

## Risk and mitigation notes

| Severity              | Evidence-bound risk                                                                                                                                              | Mitigation / constraint                                                                                                                                                   |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HIGH                  | Plan PDFs and derived room blobs are persisted by `PlanStore` without vault encryption, while the repository classifies real floor plans as highly confidential. | Use synthetic plans only. Require human privacy/security review and an approved protected-storage boundary before sharing, exporting, or extending real-plan persistence. |
| HIGH                  | Neon PostgreSQL and Object Storage operations can partially succeed; delete/import flows span multiple writes.                                                   | Keep user-visible partial-state errors; avoid claiming atomic success; use authorized synthetic integration tests before changing these flows.                            |
| HIGH / NOT VERIFIED   | Deployed Neon Auth, Data API, RLS, SMTP, Function, object-store policy and quotas were not tested.                                                               | Do not treat static configuration or local code as live-service evidence; use a specifically authorized non-production environment without real data.                     |
| MEDIUM                | The root component couples multiple workflows and the current list/detail are not separate route units.                                                          | Extract in staged vertical slices while preserving existing route and persistence contracts; the design phase owns final module/page boundaries.                          |
| MEDIUM                | Timezone/precision provenance and append-only correction/audit semantics are incomplete.                                                                         | Add fields and records additively with compatibility reads and synthetic round-trip tests; never relabel mutable snapshots as immutable audit evidence.                   |
| MEDIUM / NOT VERIFIED | Existing E2E, accessibility, responsive, performance, dependency and browser behavior are not established by this static analysis.                               | Use the approved verification matrix; record unavailable checks as NOT VERIFIED.                                                                                          |

These are architecture/privacy and verification risks, not findings of exploitable vulnerabilities. No severity is assigned to a vulnerability because this task was not a security review.

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/constitution.md` — approved in-place upgrade mode, compatibility, provenance, privacy, and verification constraints.
- `.github/modernize/rearchitecture/artifacts/spec.md` — REQ-001–028, formats, behaviors, and explicit runtime evidence gaps; this is the available t3 deliverable although the dependency index path `t3-pm.md` was absent.
- `.github/modernize/rearchitecture/artifacts/project-topology.md` — G1 and 8,586 effective JavaScript/TypeScript LOC; no unsupported module split inferred.
- `docs/audit/NOISE_DIARY_CURRENT_STATE.md` — observed feature status, known limitations, and staged roadmap.
- `package.json`, `angular.json`, `src/`, `functions/diary-audio/`, and `database/migrations/001_user_diaries.sql` — static implementation and interface evidence.
- `docs/CURRENT_ARCHITECTURE.md` and `docs/DATA_CLASSIFICATION.md` — storage boundaries and sensitivity classifications.

## Evidence Mapping

- `constitution.md#Migration Mode` and `#Core Principles` → `migration_boundary.yaml` keeps the work phased and compatibility-preserving; `architecture_index.md` calls out the forbidden claims, privacy, and evidence boundaries.
- `constitution.md#II. Existing Data and Interfaces Remain Compatible` and `spec.md#REQ-013`–`REQ-020` → `data-model.md`, `wire_contracts.yaml`, and the four unit behavior contracts preserve local IndexedDB, backup, SQL, auth, audio, and explicit storage separation.
- `constitution.md#III. Provenance and Epistemic Integrity` and `spec.md#REQ-012`, `REQ-021`, `REQ-026` → `data-model.md` records current provenance gaps; behavior contracts retain the explicit hypothesis/subjective labels and non-authoritative analysis constraints.
- `constitution.md#IV. Privacy and Security by Design` and `DATA_CLASSIFICATION.md#Classi` → `t2-architect.md#Risk and mitigation notes` records the raw local plan blob storage risk and synthetic-only constraint.
- `project-topology.md#Module Groups` → `project-structure.md` uses G1 as the sole group and does not invent module groups.
- `NOISE_DIARY_CURRENT_STATE.md#Inventario delle pagine e route` and `spec.md#REQ-022` → `unit_graph.yaml` and the per-route implementation guide enumerate only `/`, `/guida`, `/mappa`, and the existing audio Function.
- `NOISE_DIARY_CURRENT_STATE.md#Problemi critici e prioritizzati` → risk/mitigation notes and `wire_contracts.yaml` retain partial cloud-write and live-configuration limitations.
- `NOISE_DIARY_CURRENT_STATE.md#Funzionalità documentate ma assenti o simulate` and `spec.md#REQ-025` → `architecture_index.md` explicitly marks analysis, enterprise reports, sharing, AI, and 3D as absent unless later implementation evidence exists.

## Deliverables

- [architecture_index.md](./architecture_index.md) — implementation guide and per-unit artifact consumption instructions.
- [project-structure.md](./project-structure.md) — project topology, layers, entrypoints, and measured file counts.
- [tech-stack.md](./tech-stack.md) — declared stack, versions, runtime configuration evidence, and unknowns.
- [data-model.md](./data-model.md) — current local/cloud persistence models and compatibility formats.
- [unit_graph.yaml](./unit_graph.yaml) — four current externally triggerable units and shared references.
- [migration_boundary.yaml](./migration_boundary.yaml) — minimal Step 2 runtime boundary and staged implementation scope.
- [wire_contracts.yaml](./wire_contracts.yaml) — SQL, auth, audio Function/object, and backup/file contracts.
- [shared_modules.yaml](./shared_modules.yaml) — shared route config, event model, and map context.
- [cross_unit_state.yaml](./cross_unit_state.yaml) — matched App ↔ map context state flow.
- [seams.yaml](./seams.yaml) — inferred compatibility seams for local, cloud, and audio boundaries.
- [units/diary-home/behavior.yaml](./units/diary-home/behavior.yaml) — `/` account/local diary behavior.
- [units/diary-home/bindings.yaml](./units/diary-home/bindings.yaml) — root route, service bindings, and config.
- [units/diary-home/unit_decomposition.yaml](./units/diary-home/unit_decomposition.yaml) — advisory root-component split candidates (`commit: false`).
- [units/user-guide/behavior.yaml](./units/user-guide/behavior.yaml) — `/guida` navigation and template download behavior.
- [units/user-guide/bindings.yaml](./units/user-guide/bindings.yaml) — lazy route and standalone component bindings.
- [units/user-guide/unit_decomposition.yaml](./units/user-guide/unit_decomposition.yaml) — guide split candidates (`commit: false`).
- [units/floor-map/behavior.yaml](./units/floor-map/behavior.yaml) — `/mappa` guard, local plan, filtering, and point behavior.
- [units/floor-map/bindings.yaml](./units/floor-map/bindings.yaml) — guarded lazy route and local IndexedDB config.
- [units/floor-map/unit_decomposition.yaml](./units/floor-map/unit_decomposition.yaml) — map split candidates (`commit: false`).
- [units/diary-audio-function/behavior.yaml](./units/diary-audio-function/behavior.yaml) — existing Function request branches and partial failure behavior.
- [units/diary-audio-function/bindings.yaml](./units/diary-audio-function/bindings.yaml) — fetch handler, environment binding names, and storage integration.
- [units/diary-audio-function/unit_decomposition.yaml](./units/diary-audio-function/unit_decomposition.yaml) — Function split candidates (`commit: false`).

## Test Results

- Command: `npm run lint` — PASS; Prettier accepted all project Markdown/YAML-script scope.
- Command: `npm run content:check` — PASS; 1 situation and 45 Markdown files checked. Existing warning: `situations/noise/metadata.yml` has no assigned reviewer.
- Command: `npm exec -- prettier --check <18 generated architecture YAML files>` — PASS; YAML syntax/format accepted.
- Command: PowerShell architecture artifact self-check — PASS; 4 units, 4 behavior files, 4 bindings files, 4 decompositions, 0 missing sets, 0 duplicate anchors, 4 `commit: false`, 3 seam frozen-side rules, 0 wire-contract `TBD`.
- Failed: 0 on executed checks.
- `npm test`, `npm run build`, `npm run e2e`, browser/runtime and live-cloud checks: NOT RUN — no source/runtime change was made and the architect analysis workflow does not claim build/test/deploy coverage. These remain NOT VERIFIED for this baseline.
- Accessibility, security, privacy, performance, and responsive behavior: NOT VERIFIED by this static architecture analysis.

## Analysis self-check

- `unit_graph.yaml` lists 4 units; each has all three required per-unit files.
- Unit source anchors are unique.
- All unit decomposition files set `commit: false`.
- Shared references name modules and only fields declared in `shared_modules.yaml`.
- All cross-unit rows are paired; unmatched-state runtime flags are not applicable.
- Every seam is advisory/inferred and has a frozen-side rule; no protocol conversion is claimed where the code keeps the same protocol.
- `wire_contracts.yaml` target forms contain no `TBD`.
- `migration_boundary.yaml` scopes Step 2 shell/routing only; source anchors are not treated as rewrite scope.
