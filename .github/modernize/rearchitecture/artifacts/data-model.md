# Existing Data Model and Persistence Formats

This is an inventory of the current data contract, not a redesign. Types that exist without persisted or user-visible flows remain preparatory.

## Local profile and vault

- `LocalDiaryProfile`: `{id, name, legacy}`; profile index stored in localStorage key `noise-diary.profiles.v1`. The legacy profile keeps the established `noise-diary` IndexedDB and vault key; non-legacy profile IDs select distinct `noise-diary.<profileId>` databases and profile-specific vault keys.
- `LocalVaultService`: localStorage configuration version 1 (legacy) or version 2 (recoverable key wrapping); PBKDF2-SHA-256 (310,000 iterations) and AES-GCM in the inspected implementation. Encryption is applied to event records and audio payload/metadata before local IndexedDB writes.
- `NoiseEventRepository`: IndexedDB version 2; `noise-events` object store uses `id` key path; `audio-clips` uses `id` key path plus non-unique `eventId` index. It reads legacy plaintext event/audio records and encrypts valid records additively. A profile-specific database name isolates local profile storage.
- `PlanStore`: separate IndexedDB database `noise-diary-plans`, schema version 1, object store `plans`, key `current`. `StoredPlan` contains a source PDF `Blob`, filename, save timestamp, and `PlanRoom[]`; each room contains image `Blob`, dimensions and optional fractional crop. The inspected store does not encrypt these blobs.

## `NoiseEvent` record

Defined in `src/app/domain/noise-event.model.ts`. Persisted JSON fields:

| Field                                                 | Current type/meaning                                                                                              |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `id`                                                  | string identifier                                                                                                 |
| `startedAt`, `endedAt?`, `createdAt`, `updatedAt`     | ISO-parseable timestamps; no separate source-timezone/precision field                                             |
| `duration?`                                           | positive numeric duration                                                                                         |
| `locationLabel`, `room`                               | free text                                                                                                         |
| `microphonePosition?`, `windowsState?`, `doorsState?` | optional free text                                                                                                |
| `planX?`, `planY?`                                    | optional normalized 0–1 coordinates                                                                               |
| `planId?`                                             | optional local plan-room identifier                                                                               |
| `eventType`                                           | `HUM`, `VIBRATION`, `IMPACT`, `DRAGGING`, `MUSIC`, `VOICES`, `SYSTEM`, `APPLIANCE`, `TRAFFIC`, `UNKNOWN`, `OTHER` |
| `continuityType`                                      | continuous, intermittent, impulsive, periodic, variable, unknown                                                  |
| `perceivedIntensity`                                  | integer 1–5 or `null`; subjective rating                                                                          |
| `perceivedEffects`                                    | array of allowed subjective-effect values                                                                         |
| `suspectedSource`                                     | string required by runtime validator to include “ipotesi”                                                         |
| `description`, `notes`                                | user-entered text                                                                                                 |
| `witnessesCount?`                                     | optional non-negative integer                                                                                     |
| `status`                                              | draft, complete, to-review, corrected, exported, archived                                                         |
| `tags`                                                | string array                                                                                                      |
| `attachmentIds`                                       | string array of linked audio clip IDs                                                                             |
| `backgroundRecordingId?`                              | optional audio clip ID                                                                                            |
| `deletedAt?`                                          | optional logical-delete timestamp                                                                                 |
| `correctionHistory?`                                  | entries `{changedAt, reason, previousSnapshot}`; previous snapshot must parse as a valid event                    |

`isNoiseEvent` checks enum values, timestamps, normalized coordinates, subjective intensity, hypothesis marker and correction history. A correction snapshot is embedded mutable JSON, not an immutable or signed audit ledger. Types such as `AudioAnalysis`, `ExternalMeasurement`, `AuditEvent`, `ExportRecord`, `ApplicationSettings`, `DeviceInformation`, `AudioAttachment`, and `BackgroundRecording` are present in source but are not evidence of full persisted workflows.

## Audio records

- `AudioClip`: `{id, eventId, kind, blob, fileName, mimeType, sizeBytes, durationMs, createdAt, sha256, origin, device:{platform}}`; `kind` is `event|background`, `origin` is `microphone|file`.
- Local audio records store encrypted metadata and bytes in `audio-clips`. Legacy readable clips are converted to encrypted records by existing repository flows.
- The account path stores clip metadata JSON in SQL and bytes in private object storage. The clip row is linked to an event via `event_id`, and the SQL FK includes `user_id`.
- The 64-hex SHA-256 value checks bytes only; it is not evidence of recording origin, device identity, author, timestamp authenticity, or acoustic calibration.

## Backup and JSON compatibility

- Encrypted backup envelope: `format: "noise-diary-encrypted-backup"`, `version: 1`, salt, iteration count, IV and ciphertext.
- Decrypted payload: `format: "noise-diary-case-data"`, `version: 1`, `exportedAt`, `events[]`, `audioClips[]`. Each clip entry combines current metadata with Base64 `data`.
- Import validates payload shape, duplicate IDs, event/clip links, clip length and hash before returning records. Import supports explicit add/replace and conflict resolution in the UI.
- Historical plain JSON is still importable after an explicit warning; current plain-text export is not generated. Do not silently remove these compatibility paths or alter version 1.

## Cloud relational/data contract

Migration `001_user_diaries.sql` defines:

| Table                      | Columns / keys                                                                                                                           | Relationship and ownership                                                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `public.diary_events`      | `id text`, `user_id text default auth.user_id()`, `payload jsonb`, `updated_at timestamptz`; primary key `(user_id,id)`                  | Owner-only RLS `USING`/`WITH CHECK` against `auth.user_id()`                                                                        |
| `public.diary_audio_clips` | `id text`, `user_id text default auth.user_id()`, `event_id text`, `payload jsonb`, `updated_at timestamptz`; primary key `(user_id,id)` | Index `(user_id,event_id)`; composite FK `(user_id,event_id)` → `diary_events(user_id,id)` with `ON DELETE CASCADE`; owner-only RLS |

The browser Data API client queries/upserts the two tables. Cloud audio bytes are not inside these rows and are not end-to-end encrypted by the inspected app. SQL RLS and provider behavior have not been verified against a live deployment.

## Relationships / boundaries

- Event → audio clip: `NoiseEvent.attachmentIds`/`backgroundRecordingId` and clip `eventId`; local IndexedDB has an `eventId` index; Neon SQL has composite owner-scoped FK.
- Event → map point: optional `planId`, `planX`, `planY`; point coordinates are normalized, not calibrated metric coordinates.
- Local profile → vault configuration and separate IndexedDB namespace.
- Account user → Neon Auth JWT → owner-scoped SQL rows and user-prefixed audio object keys.
- Backup payload → events and encoded clips; this is a portable format, not a DB transaction.
- Stored plan → rooms/crops/images in separate local IndexedDB store, not joined to an event except through the event's optional `planId`.

## Compatibility risks and constraints

- The indexedDB version/store/key/index names and profile namespace are compatibility surfaces. Existing records must be read additively; do not reset or silently rename databases.
- JSON enum spelling, required hypothesis suffix, optional fields, status values, and backup envelope/payload v1 are public local-data contracts.
- SQL keys, RLS owner policy, JSON payload behavior, and auth-mediated Data API remain contracts; live deployment is NOT VERIFIED.
- Local and cloud persistence are distinct. Do not auto-migrate or imply cross-store atomicity.
- Existing audio metadata/hash and object data are sensitive, non-authoritative provenance; do not promote them to evidence claims.
- Plan PDFs/images are highly confidential and currently persisted unencrypted by `PlanStore`; synthetic-only verification is mandatory pending explicit design/security resolution.

## Upstream Artifacts Consumed

- `docs/audit/NOISE_DIARY_CURRENT_STATE.md#Storage dei file`, `#Domini presenti o preparatori`, and `#Problemi critici e prioritizzati` — data-flow evidence and existing gaps.
- `src/app/domain/noise-event.model.ts`, `src/app/audio/models/audio-clip.model.ts`, local repositories, backup/vault/profile services, `src/app/floor-map/plan-store.ts`, `database/migrations/001_user_diaries.sql` — current types and physical persistence shapes.
- `.github/modernize/rearchitecture/artifacts/constitution.md#II. Existing Data and Interfaces Remain Compatible` and `artifacts/spec.md#REQ-013`–`REQ-020` — compatibility constraints.

## Evidence Mapping

- `spec.md#Key Entities` → entity list and relationships.
- `spec.md#REQ-004`–`REQ-017` → current `NoiseEvent`, audio and backup contracts.
- `spec.md#REQ-018`–`REQ-020` → Neon SQL, ownership and partial-operation boundaries.
- `DATA_CLASSIFICATION.md#Classi` → confidential event data and highly confidential audio/plan files; this artifact flags the local plan-store mismatch for downstream review.
