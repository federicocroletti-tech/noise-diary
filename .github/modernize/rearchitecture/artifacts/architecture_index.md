# Architecture Index — Diario Rumore

## Static-analysis scope

This index covers the current published baseline `fc4ce50` and topology group G1. It is an implementation navigation aid for the phased Angular application refactor, not a feature plan or a runtime/security certification. Current trigger units are `diary-home`, `user-guide`, `floor-map`, and `diary-audio-function`; do not create implementation units for roadmap features that are absent from source until their design/plan step.

**This index is not the full contract. Do not implement from this file alone; follow the artifact paths below.**

## Implementation Guide

### Global artifacts

- `unit_graph.yaml`
  - Who reads: all implementation workers and design.
  - Use for: existing trigger units, entrypoint source anchors, dependencies, and shared-module whitelists.
  - How to consume: locate the assigned unit; anchors evidence behavior but are not rewrite scope.
- `migration_boundary.yaml`
  - Who reads: all implementation workers.
  - Use for: current Step 2 shell scope and compatibility-safe work boundary.
  - How to consume: use `must_rewrite`; leave `copy_as_is` untouched during shell work; `source_anchors` and `runtime_reachable` are not rewrite targets.
- `wire_contracts.yaml`
  - Who reads: workers touching persistence, auth, audio, backup, or routes.
  - Use for: frozen SQL and file shapes, auth boundary, Function request/response, and signed object operations.
  - How to consume: filter by `unit`; `global` rows apply to all relevant route work. Do not equate static contract evidence with a live deployment.
- `shared_modules.yaml`
  - Who reads: workers whose unit has `shared_refs`.
  - Use for: event JSON contract, route table, and map context fields.
  - How to consume: filter `used_by_units`; unit `shared_refs.used_fields` is the whitelist.
- `cross_unit_state.yaml`
  - Who reads: root diary and floor-map workers.
  - Use for: `App` → `MapContext` event/session/callback wiring.
  - How to consume: filter where `writer.unit` or `reader.unit` matches the assigned unit; the existing flow is statically paired but still requires runtime tests after changes.
- `seams.yaml`
  - Who reads: workers changing storage, SQL, or audio integration.
  - Use for: inferred frozen compatibility boundaries.
  - How to consume: filter `cut_between`; all entries are inferred candidates, not user-declared seams. Keep the existing side unchanged during shell work; design may confirm/revise inferred seams.
- `project-structure.md`
  - Who reads: all roles.
  - Use for: G1 scope, current layers, measured file counts, and real route entrypoints.
- `tech-stack.md`
  - Who reads: all implementation/operations roles.
  - Use for: declared packages and framework/runtime configuration.
  - How to consume: observe that Ionic is NOT VERIFIED in the manifest; do not silently add/remove it.
- `data-model.md`
  - Who reads: data, backend, frontend and test roles.
  - Use for: current event/audio/profile/plan records, IndexedDB and SQL schemas, backup JSON v1.
  - How to consume: preserve formats additively; distinguish partial/preparatory types from working persistence flows.

### Unit: `diary-home`

- External trigger: Angular `/` root, bootstrapped `App`; current auth, local profile, event list/form/detail, backup and audio are component states.
- Must read:
  - `units/diary-home/behavior.yaml` — account/local paths, event and audio side effects, import/correction branches, partial cloud failures.
  - `units/diary-home/bindings.yaml` — Angular root wiring, routing and Neon client configuration.
  - `units/diary-home/unit_decomposition.yaml` — advisory only; potential concerns for staged extraction, `commit: false`.
- Relevant global rows:
  - `wire_contracts.yaml`: `unit: diary-home` for SQL, auth SDK, signed audio and encrypted backup contracts.
  - `shared_modules.yaml`: rows with `used_by_units` containing `diary-home`.
  - `cross_unit_state.yaml`: rows with `writer.unit` or `reader.unit` equal to `diary-home`.
  - `seams.yaml`: rows where `cut_between.migrated_side` is `diary-home`.
- Before DONE report: paths read; preserved IndexedDB/JSON/backup/SQL/Auth/audio contracts; remaining partial-write and timezone/provenance limits; test/build and runtime evidence (or NOT VERIFIED).

### Unit: `user-guide`

- External trigger: public lazy route `/guida`.
- Must read:
  - `units/user-guide/behavior.yaml` — focus-on-render and template download/error behavior.
  - `units/user-guide/bindings.yaml` — public lazy route and native file adapter.
  - `units/user-guide/unit_decomposition.yaml` — no split candidate was observed; `commit: false`.
- Relevant global rows:
  - `wire_contracts.yaml`: global route row.
  - `shared_modules.yaml`: route-table row where `used_by_units` includes `user-guide`.
  - `cross_unit_state.yaml` and `seams.yaml`: no current rows directly involve this unit.
- Before DONE report: guide stays public, template download still has an error state, and focus/keyboard checks have evidence or are NOT VERIFIED.

### Unit: `floor-map`

- External trigger: guarded lazy route `/mappa`.
- Must read:
  - `units/floor-map/behavior.yaml` — session gate, local plan operations, filtering, normalized placement and error states.
  - `units/floor-map/bindings.yaml` — route guard, MapContext and separate plan IndexedDB config.
  - `units/floor-map/unit_decomposition.yaml` — candidate splits are advisory; `commit: false`.
- Relevant global rows:
  - `wire_contracts.yaml`: global route row.
  - `shared_modules.yaml`: route-table, `NoiseEvent`, and `MapContext` rows where `used_by_units` includes `floor-map`.
  - `cross_unit_state.yaml`: `diary-home` ↔ `floor-map` signals/callback row.
  - `seams.yaml`: no direct persistence cut belongs to this unit; event coordinate shape is in `data-model.md`.
- Before DONE report: route is guarded, event points persist to active diary, points are explicitly uncalibrated, and plan storage confidentiality is addressed or remains a blocking review item for sensitive plan flows.

### Unit: `diary-audio-function`

- External trigger: configured Neon Function HTTP fetch endpoint (OPTIONS and POST actions).
- Must read:
  - `units/diary-audio-function/behavior.yaml` — CORS/JWT/input/action/error branches and storage side effects.
  - `units/diary-audio-function/bindings.yaml` — fetch handler, server-only environment variable names, JWT and object client wiring.
  - `units/diary-audio-function/unit_decomposition.yaml` — no split candidate observed; `commit: false`.
- Relevant global rows:
  - `wire_contracts.yaml`: `diary-audio-function` row for request/status contract.
  - `shared_modules.yaml` and `cross_unit_state.yaml`: no current rows.
  - `seams.yaml`: row where `cut_between.frozen_side` is `diary-audio-function`.
- Before DONE report: exact action/status/response shape, issuer/owner isolation and key scoping are preserved; never report secrets; note that deployed Function/JWKS/storage behavior is NOT VERIFIED absent authorized runtime evidence.

## Known gaps for design and implementation

- There is no route/table/detail/dashboard implementation for later enterprise steps in the current route table.
- The root is a large coordinator; final page/module split remains a design decision, not an analysis commitment.
- App/system tests, E2E, visual/a11y, performance, live Neon/Auth/RLS and Android behaviors are NOT VERIFIED at this baseline.
- Static source stores plan PDF/image blobs in the separate local plan DB without vault encryption; real plans remain forbidden in fixtures and verification pending human privacy/security resolution.
- The client manifest contains no Ionic package; Ionic usage is NOT VERIFIED.
- Keep synthetic data only and avoid legal/probative, causal, professional, certified measurement, or calibrated-accuracy claims.

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/constitution.md` — project guardrails and staged order.
- `.github/modernize/rearchitecture/artifacts/spec.md` — observable requirements and compatibility IDs.
- `.github/modernize/rearchitecture/artifacts/project-topology.md` — G1 topology.
- `docs/audit/NOISE_DIARY_CURRENT_STATE.md` — static audit.

## Evidence Mapping

- `constitution.md#II. Existing Data and Interfaces Remain Compatible` → global compatibility artifacts and all per-unit evidence requirements.
- `spec.md#REQ-001`–`REQ-028` → unit, data, and wire contract artifacts; explicit NOT VERIFIED boundaries remain in this index.
- `project-topology.md#Module Groups` → G1-only scope.
- `NOISE_DIARY_CURRENT_STATE.md#Inventario delle pagine e route` → four current trigger units; no absent roadmap unit is treated as implemented.
