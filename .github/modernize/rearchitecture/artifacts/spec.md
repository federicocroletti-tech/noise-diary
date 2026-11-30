# Feature Specification: Current-state Inventory and Compatibility Baseline

> Governed by: `../artifacts/constitution.md`

**Feature Branch**: `t3-pm-current-state`
**Created**: 2026-11-30
**Status**: Draft
**Input**: t3 inventory current features, formats and observable behavior; brownfield rewrite, G1 app

## Scope Baseline

- **Discovery method**: static review of `docs/audit/NOISE_DIARY_CURRENT_STATE.md`, project topology, constitution, package manifest, routes, domain models, repositories, backup service, SQL migration, audio function, architecture documentation and existing test inventory.
- **Total items discovered**: 25 observable or preparatory capabilities/domains.
- **Items in scope**: 25: current implemented, partial, absent/preparatory and enterprise roadmap behaviors relevant to behavior preservation or parity.
- **Canonical product name**: `Diario Rumore`. `noise-diary`, NOYSE and other names are not approved as global renames.
- **Migration mode**: in-place, behavior-preserving refactor; no full rewrite.

## User Scenarios & Testing

### User Story 1 - Use the existing account or local diary safely (Priority: P1)

A person opens Diario Rumore, chooses an account or local profile, authenticates or unlocks the selected vault, and accesses only the events and audio belonging to that session.

**Why this priority**: Authentication, profile isolation and local/cloud boundaries are foundational compatibility surfaces.

**Independent Test**: With synthetic browser storage and synthetic account configuration, a user can switch account/local modes and verify that only the authorized synthetic diary is displayed.

**Acceptance Scenarios**:

1. **Given** a visitor is not authenticated, **When** the visitor opens the app, **Then** account access and local profile options are available and the guide remains accessible.
2. **Given** a local profile is locked, **When** the correct profile secret and/or recovery key is used, **Then** only that profile's synthetic events and clips become available.
3. **Given** an account session is active, **When** events are loaded, **Then** the account data is displayed only for the authenticated synthetic owner.
4. **Given** one profile or account is selected, **When** the user switches away or locks the session, **Then** private state is cleared from the active UI.

### User Story 2 - Create and maintain a noise event (Priority: P1)

A person records an observation by entering time, place, room, noise type, continuity, subjective intensity, effects, an expressly marked source hypothesis and free description/notes.

**Why this priority**: Event capture and correction are the principal existing product behavior.

**Independent Test**: Create, edit, correct and delete synthetic events, including an event with optional end time and plan point.

**Acceptance Scenarios**:

1. **Given** the event form is open, **When** required fields are populated, **Then** the event validates and can be saved with synthetic timestamps and IDs.
2. **Given** an event exists, **When** the user edits it and supplies a correction reason, **Then** the previous snapshot and correction timestamp are retained.
3. **Given** an event is soft-deleted or fully deleted, **When** deletion is confirmed, **Then** local associated audio is removed consistently where the applicable local transaction can complete.
4. **Given** data is loaded from a legacy or existing IndexedDB record, **When** it satisfies the compatibility validator, **Then** it remains readable and is not silently reinterpreted.

### User Story 3 - Attach and replay audio (Priority: P1)

A person explicitly starts microphone recording or selects an existing supported audio file, attaches it to an event and can replay or download/delete it.

**Why this priority**: Audio attachment is an existing, sensitive and stateful behavior that must survive refactoring.

**Independent Test**: Use synthetic short audio; verify explicit capture consent, size/type limits, metadata/hash, replay and deletion.

**Acceptance Scenarios**:

1. **Given** the user chooses recording, **When** microphone permission is granted and capture starts, **Then** a synthetic clip is created without exceeding 300 seconds or 50 MiB.
2. **Given** a supported file is selected, **When** it is attached, **Then** metadata records file origin, MIME type, size, duration if available and SHA-256.
3. **Given** an attached clip exists, **When** replay/download/delete is requested, **Then** the UI provides the available action and reports errors without falsely claiming capture authenticity.
4. **Given** an unsupported or oversized file is selected, **When** validation runs, **Then** it is rejected with an understandable limit-specific message.

### User Story 4 - Import, back up and preserve data (Priority: P1)

A person exports an encrypted local/account backup or imports a legacy JSON or `.ndbackup` backup, with explicit conflict handling and local/cloud boundaries.

**Why this priority**: Existing data must remain readable and no migration may silently alter or transfer records.

**Independent Test**: Round-trip synthetic events and clips through format v1, test additive and replacement import, duplicate IDs and hash failures.

**Acceptance Scenarios**:

1. **Given** valid synthetic events and clips, **When** an encrypted backup is exported, **Then** format `noise-diary-case-data`, version `1`, timestamp, events and encoded clips are present and encrypted.
2. **Given** an encrypted backup is imported, **When** the same required password/passphrase is provided and round-trip validation passes, **Then** valid events and clips are available.
3. **Given** an imported event ID conflicts with a local event, **When** import is requested, **Then** the user must explicitly choose/additive or replacement behavior.
4. **Given** a legacy JSON file is selected, **When** its shape is validated, **Then** it is importable only with the existing warning and without automatically generating a plain-text export.

### User Story 5 - Browse events and floor-plan observations (Priority: P2)

A person searches and sorts existing event cards/rows, opens detail, and associates a normalized 2D point with a stored plan for spatial context.

**Why this priority**: This behavior exists but lacks enterprise table and analysis capabilities.

**Independent Test**: Render synthetic events in desktop/mobile viewports and verify text search, sort, open and plan-point association.

**Acceptance Scenarios**:

1. **Given** events are loaded, **When** text search or existing sort options are used, **Then** only matching synthetic events are shown and sorting follows the selected field.
2. **Given** an event is opened, **When** detail is displayed, **Then** summary, audio, location/room and correction context are available in readable sections.
3. **Given** a synthetic PDF floor plan is loaded, **When** a normalized plan point is chosen, **Then** `planId`, `planX` and `planY` remain associated with the event.
4. **Given** a 2D point or PDF crop is shown, **When** a user views the result, **Then** the UI does not imply metric calibration or certified spatial accuracy.

### User Story 6 - Understand limits and recovery (Priority: P2)

A person can use the guide and receives clear explanations and recoverable errors for unsupported audio, unavailable cloud services, locked storage and destructive actions.

**Why this priority**: Epistemic integrity and recoverability protect users from over-interpretation and accidental loss.

**Independent Test**: Exercise synthetic unavailable-service and invalid-file states and verify informative, non-authoritative text.

**Acceptance Scenarios**:

1. **Given** audio analysis has no pipeline, **When** the user sees the analysis panel, **Then** it is explicitly unavailable and does not imply measurement or certification.
2. **Given** a cloud operation fails, **When** the UI reports the failure, **Then** it distinguishes event persistence, audio storage and metadata outcomes where known.
3. **Given** a destructive action is requested, **When** confirmation is absent, **Then** no deletion occurs.
4. **Given** the guide is opened, **When** the visitor has not authenticated, **Then** the guide remains accessible.

## Edge Cases

- Duplicate event or clip IDs must invalidate import/save operations or trigger explicit conflict resolution.
- Invalid timestamps, out-of-range perceived intensity (1–5), unknown enum values and missing correction snapshots must be rejected.
- Source hypotheses must remain distinguishable from observations and may not be stored as authoritative findings.
- Backups larger than the defined UI limit, unsupported MIME types, 50 MiB clips and recording over 300 seconds require explicit rejection.
- Cloud/database/storage partial failures must remain visible and must not be represented as atomic success.
- Soft-deleted events, restored data, stale async responses and cancellation during audio operations must not rebind to a new session.
- Missing `planId`, normalized coordinates outside 0–1, and uncalibrated plan data must remain non-validating or clearly uncalibrated.
- Existing local-only data must not migrate automatically to Neon or to another local profile.
- Browser storage loss, export copies, downloaded files and backups do not become deleted merely because an app record is deleted.

## Requirements

### Functional Requirements

- **REQ-001**: The system MUST preserve the canonical product name `Diario Rumore` until an approved maintainer decision is recorded.
- **REQ-002**: The system MUST provide account and local-profile entry paths and keep those storage domains explicitly separate.
- **REQ-003**: The system MUST isolate local profiles by profile-specific database/vault identity and prevent private UI state from surviving logout, lock or mode switch.
- **REQ-004**: The system MUST preserve an event with ID, start/end, creation/update timestamps, location, room, event type, continuity, subjective intensity, effects, source hypothesis, description, notes, status and tags.
- **REQ-005**: The system MUST validate existing and new `NoiseEvent` values, including allowed enum values and integer intensity in range 1–5.
- **REQ-006**: The system MUST preserve optional event fields including duration, windows/doors state, microphone position, plan association, witness count and soft-deletion timestamp.
- **REQ-007**: The system MUST allow create, edit, correction, search, sorting and confirmed deletion of synthetic noise events.
- **REQ-008**: Every correction MUST retain a non-empty reason and a parseable previous snapshot; existing correction history is not to be represented as an immutable audit trail.
- **REQ-009**: The system MUST preserve audio clip metadata: ID, event ID, kind, file name, MIME type, size, duration, creation time, SHA-256, origin and declared device.
- **REQ-010**: The system MUST allow explicit microphone capture and attachment of supported existing files, with 300-second and 50 MiB limits enforced.
- **REQ-011**: The system MUST allow replay, download and deletion of attached audio where supported and MUST report failures.
- **REQ-012**: SHA-256 MUST be used only as a byte-equality check and MUST NOT be presented as proof of origin, authorship, capture time or authenticity.
- **REQ-013**: The system MUST preserve IndexedDB compatibility for legacy and encrypted event/clip records and migrate legacy clips additively rather than destructively.
- **REQ-014**: The system MUST preserve encrypted backup format `noise-diary-case-data`, version `1`, including events and Base64 audio clip data.
- **REQ-015**: The system MUST validate backup event/clip IDs, hashes, sizes, payload shape and event/clip relationships before import.
- **REQ-016**: The system MUST support explicit additive and replacement import, preserving existing records for additive imports and requiring confirmation for replacement.
- **REQ-017**: The system MUST continue to accept legacy JSON import only with an explicit warning and MUST not resume plain-text export of current diary data.
- **REQ-018**: The system MUST preserve Neon event rows, composite `(user_id,id)` keys, owner RLS, JWT-authenticated audio Function and private-object storage boundaries.
- **REQ-019**: The system MUST not silently transfer local data to account/cloud storage or vice versa.
- **REQ-020**: The system MUST label remote/service failures without implying atomicity across PostgreSQL and Object Storage.
- **REQ-021**: The system MUST keep observed event data, subjective intensity, hypotheses, external measurements and automated/AI interpretations as distinguishable classes in future specifications.
- **REQ-022**: The system MUST preserve a public guide route and all existing routes until a documented migration explicitly deprecates or redirects them.
- **REQ-023**: The system MUST expose existing plan-page PDF/crop/normalized-point behavior without adding unverified metric calibration or 3D behavior.
- **REQ-024**: The system MUST display existing subjective intensity statistics clearly as arithmetic summaries of subjective values, not technical measurements.
- **REQ-025**: The system MUST present absence of real audio analysis, PDF/Excel/fascicolo, sharing, AI and 3D explicitly where applicable; placeholders must not imply availability.
- **REQ-026**: The system MUST NOT claim legal evidence, causation, professional findings, certification or certified dB SPL measurement.
- **REQ-027**: The system MUST require human review for externally visible claims and sensitive data handling.
- **REQ-028**: The system SHOULD keep the app shell responsive and the event/detail flows keyboard navigable, but no conformance claim may be made until executable accessibility evidence exists.

### Key Entities

- **NoiseEvent**: a user event observation, with subjectively perceived attributes and optional spatial/correction metadata.
- **AudioClip**: recording or attached file metadata plus Blob payload; origin and hash remain untrusted provenance signals.
- **LocalProfile/LocalVault**: profile identity and encrypted local key material boundary.
- **EncryptedDiaryBackup**: versioned envelope/payload containing events and Base64-encoded clips.
- **NeonDiaryEvent**: owner-scoped SQL row containing `id` and JSON payload.
- **NeonAudioClip**: owner-scoped SQL metadata row linked to private storage object and event.
- **FloorPlan/PlanRoom/SpatialPoint**: partial local plan, room/crop and normalized point context.
- **Preparatory Entity**: `AudioAnalysis`, `ExternalMeasurement`, `AuditEvent`, `ExportRecord`, `ApplicationSettings`, `DeviceProfile` and related types may exist but are not complete flows unless separately verified.

## Success Criteria

### Measurable Outcomes

- **SC-001**: 100% of the inventoried compatibility surfaces in this specification are mapped to a requirement and a source artifact or test gap.
- **SC-002**: Synthetic round-trip tests cover every persisted format marked compatible: IndexedDB legacy/encrypted records, `NoiseEvent` JSON, backup v1 and SQL JSON payload shape.
- **SC-003**: 100% of tested destructive flows require an explicit confirmation and leave clear data-loss limitations documented.
- **SC-004**: 100% of user-facing analysis, measurement or certification claims are screened for the prohibited claim types in constitution Principle III.
- **SC-005**: The guide and primary account/local entry remain reachable in 100% of synthetic startup scenarios, subject to browser availability.
- **SC-006**: 100% of unavailable runtime checks are recorded as `NOT VERIFIED`, with exact reason and downstream impact.
- **SC-007**: No migration can occur without an explicit user action in the defined local/account boundary.
- **SC-008**: Primary event create/edit/detail flows are independently demonstrable in synthetic browser tests before later enterprise features are considered for delivery.

## Assumptions

- Existing routes and storage contracts are treated as compatibility baselines, not as evidence of live cloud, provider or device behavior.
- Synthetic data and isolated browser storage are sufficient for this inventory but not for remote account, SMTP, RLS or microphone/device verification.
- The audit and source files are current for static inventory purposes; runtime behavior remains NOT VERIFIED until executable gates succeed.
- `/` remains the account/profiles/root diary shell for the increment, with no global rename or route replacement assigned to this PM task.
- Ionic usage is not inferred merely from the requested target stack; the package manifest and audit do not establish a verified Ionic dependency.

## Verification and NOT VERIFIED Matrix

| Capability                                   | Static evidence                      | Runtime/E2E status                                                 |
| -------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------ |
| Account/local authentication                 | Source and audit                     | NOT VERIFIED — no live account or synthetic persistent session run |
| Event create/edit/correction/delete          | Source model/repositories/spec audit | NOT VERIFIED — build/test/E2E blocked                              |
| Audio capture/attach/replay/delete           | Source services/audit                | NOT VERIFIED — browser/device and dependencies unavailable         |
| IndexedDB legacy/encrypted compatibility     | Source validators/repositories       | NOT VERIFIED — test runner unavailable                             |
| `.ndbackup` v1 round trip                    | Source backup tests and service      | NOT VERIFIED — test runner unavailable                             |
| Legacy JSON import                           | Source storage and audit             | NOT VERIFIED — test runner unavailable                             |
| Neon SQL/RLS/audio storage                   | Migration, Data API and audit        | NOT VERIFIED — no authorized remote environment test               |
| Plan PDF/crop/marker                         | Source and audit                     | NOT VERIFIED — browser/server evidence not complete                |
| Enterprise table                             | Source audit                         | NOT VERIFIED by absence: feature absent                            |
| Audio analysis                               | Audit and preparatory types          | NOT VERIFIED by absence: real pipeline absent                      |
| Reports/export/fascicoli                     | Audit and package manifest           | NOT VERIFIED by absence: feature absent                            |
| Sharing                                      | Audit                                | NOT VERIFIED by absence: feature absent                            |
| AI                                           | Audit                                | NOT VERIFIED by absence: feature absent                            |
| 3D                                           | Audit                                | NOT VERIFIED by absence: feature absent                            |
| Responsive/accessibility/privacy/performance | Static shell audit                   | NOT VERIFIED — no complete executable/check evidence               |

## Clarifications

No blocking product clarification is added: the constitution resolves canonical name, synthetic-only testing, in-place migration mode and prohibited claims. Remaining live-provider, browser and target-Ionic decisions are evidence gaps for downstream architect/teamlead/devops roles, not PM assumptions.

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/constitution.md` — migration mode, compatibility, privacy, provenance and verification gates.
- `.github/modernize/rearchitecture/artifacts/project-topology.md` — G1 app-only scope and 8,586 effective LOC.
- `docs/audit/NOISE_DIARY_CURRENT_STATE.md` — as-is routes, flows, formats, partial and absent features.
- `package.json`, `src/app/app.routes.ts`, `src/app/domain/noise-event.model.ts`, `src/app/services/local-backup.service.ts`, `src/app/audio/audio-clip.repository.ts`, Neon services/function and SQL migration — source evidence for observable behavior and formats.
- `docs/CURRENT_ARCHITECTURE.md` — storage and interface boundaries.

## Evidence Mapping

- `constitution.md#II. Existing Data and Interfaces Remain Compatible` → REQ-013 to REQ-020 and SC-002.
- `constitution.md#III. Provenance and Epistemic Integrity` → REQ-012, REQ-021 and REQ-026.
- `constitution.md#IV. Privacy and Security by Design` → REQ-002, REQ-003, REQ-018, REQ-019 and SC-003.
- `constitution.md#V. Evidence-Based Verification and Safe Delivery` → verification matrix and SC-006.
- `NOISE_DIARY_CURRENT_STATE.md#Inventario delle pagine e route` → User Stories 1, 5 and 6; REQ-022.
- `NOISE_DIARY_CURRENT_STATE.md#Funzionalità complete nel perimetro attuale` → User Stories 1–4 and REQ-001 to REQ-020.
- `NOISE_DIARY_CURRENT_STATE.md#Funzionalità parziali` → REQ-008, REQ-023 to REQ-025 and edge cases.
- `NOISE_DIARY_CURRENT_STATE.md#Funzionalità documentate ma assenti o simulate` → REQ-025 and absent verification matrix rows.
- `NOISE_DIARY_CURRENT_STATE.md#Problemi critici e prioritizzati` → edge cases for partial cloud writes, concurrency and provenance.
