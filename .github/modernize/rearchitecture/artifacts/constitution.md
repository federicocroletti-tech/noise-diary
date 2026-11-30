<!--
Sync Impact Report
- Version change: none (initial constitution) -> 1.0.0; initial ratification.
- Modified principles: not applicable.
- Added sections: migration mode and rationale; five core principles; project
  stack and roadmap constraints; delivery/quality gates; governance.
- Removed sections: the template's REWRITE-only target technology table; this
  project is an in-place, behavior-preserving upgrade/refactor.
- Templates reviewed:
  - ✅ skills/creating-implementation-plan/templates/plan-template.md:
    Constitution Check and Constraints fields support these rules.
  - ✅ skills/feature-inventory/templates/spec-template.md: requirements and
    acceptance scenarios can capture compatibility, provenance, privacy, and
    claim boundaries; no structural amendment is needed.
  - ⚠ pending skills/creating-implementation-plan/templates/tasks-template.md:
    it describes tests as optional. The project prompt requires verification
    gates for every increment where applicable; task generation must explicitly
    include those tests/gates or record a justified NOT VERIFIED limitation.
  - ⚠ pending: full scan of all skills/*/SKILL.md command guidance was not
    performed; no external skill files were modified.
- Follow-up TODOs:
  - Reconcile the older .github/modernize/noise-diary-quality-plan-20261109/
    plan.md, whose local-only/no-backend scope conflicts with the current audit
    and this user's explicit Neon/auth/API compatibility requirement.
  - Confirm Ionic usage: the inspected package.json does not declare an Ionic
    package; do not silently add, remove, or substitute it.
  - Reconcile the task-template testing convention in the implementation
    plan/task breakdown before implementation starts.
-->

# Diario Rumore Constitution

## Migration Mode

**Mode**: UPGRADE

**Justification**: The repository already contains an Angular application,
local encrypted storage, IndexedDB repositories, legacy JSON import, encrypted
backups, Neon authentication and cloud APIs, SQL migrations, audio handling,
and a partial floor-plan flow. The source audit and the user's explicit
instruction require incremental refactoring with compatibility, not a
replacement application. The workflow label `brownfield-rewrite` does not
override this project-specific decision.

## Core Principles

### I. Incremental, Behavior-Preserving Evolution

Work MUST proceed in small, reviewable increments. Each increment MUST have a
bounded outcome, state its affected user behavior and compatibility surface,
and be verified before the next dependent change begins. Prefer extraction and
refactoring over replacement. Do not combine unrelated roadmap phases or
introduce a new feature during the initial environment-stabilization step.
Keep the canonical product name **Diario Rumore**; do not perform a global
rename without an explicit maintainer decision.

### II. Existing Data and Interfaces Remain Compatible

Treat existing IndexedDB data, local profiles and vaults, historical JSON
imports, `.ndbackup` files, SQL schemas/migrations, Neon Auth, cloud APIs, and
audio records as compatibility contracts. A change MUST preserve existing
records and formats unless a separate, approved migration plan defines
versioning, additive/backward-compatible reads, rollback or recovery, and
synthetic round-trip tests. Never perform silent destructive migrations or
automatic transfers between local and cloud storage. Update database schemas
additively where feasible and retain explicit ownership/isolation checks.

### III. Provenance and Epistemic Integrity

Keep user observations, subjective intensity, user hypotheses, third-party
statements, supplied documents, instrument measurements, and automated
interpretations distinguishable in the data model and UI. Attribute derived
results to their method, input, and version where available. Hashes establish
byte equality only; they do not prove source, author, capture time, integrity
of the capture process, or authenticity. Never claim that this product
establishes legal evidence, causation, responsibility, professional findings,
certification, or certified sound-pressure-level (dB SPL) measurements.
Analysis and AI output MUST be identified as non-authoritative and MUST NOT
silently replace user-entered information.

### IV. Privacy and Security by Design

Use only clearly synthetic test, demo, and screenshot data. Never inspect,
copy, commit, publish, or send real user backups, secrets, recordings, or
floor plans as part of development or verification. Apply the repository's
data classification: protect event details and locations as confidential;
protect audio, real floor plans, identity, health, legal, and case documents
as highly confidential. Do not commit credentials, private configuration, or
user data. Keep local and cloud storage boundaries explicit, retain least
privilege and owner isolation, and require a deliberate user action and
appropriate authorization before audio capture, export, or sharing. Do not
describe technical controls as legal compliance or cryptographic
certification.

### V. Evidence-Based Verification and Safe Delivery

Every implementation increment MUST run applicable build, unit-test, lint,
content, and integration/E2E checks before it is treated as verified. Run E2E
only when its dependencies and browser are available. Run responsive, visual,
accessibility, security, privacy, and performance checks when the relevant
capability is available. For any unavailable or blocked check, record
**NOT VERIFIED**, the reason, and the affected coverage; never report it as a
pass. A known critical failure blocks completion and release. A non-critical,
unavailable check may be carried forward only with its limitation documented.
Use synthetic data and isolated browser storage for all tests. After applicable
gates pass, create a coherent commit and push through normal fast-forward
history; never force-push or rewrite history.

## Project Technology and Roadmap Constraints

The requested target stack is Angular 22, TypeScript, Ionic, Capacitor, and
Neon. The inspected package manifest confirms Angular 22 and TypeScript 6,
Capacitor 8, and dependencies for the Neon integration described by the audit;
it does not declare an Ionic package. Ionic usage is therefore **NOT
VERIFIED** from the manifest and audit. The architect MUST resolve this
evidence gap before implementation decisions that depend on Ionic. Do not
silently substitute another framework or add/remove a major dependency to
conceal the discrepancy.

Preserve current authentication, local-first operation, and cloud boundaries.
Do not treat the hosted Neon configuration, SMTP, RLS, storage policies, or
remote behavior as verified unless tested in an explicitly authorized,
non-production environment without real user data.

Plan work in the user's stated progression: environment/build/test/lint/E2E
stabilization; application shell and design system; data model and provenance;
events table; event capture flow; event detail; audio analysis; 2D floor plan;
statistics; reports/exports/case files; sharing; AI; then 3D. Reorder only
when a documented dependency or safety issue requires it. Do not start a later
feature while a critical foundation or compatibility gate is failing.

## Delivery and Quality Gates

- Keep changes within the assigned increment and its artifact/source paths.
  Do not commit generated build output, caches, backups, secrets, audio, or real
  floor plans.
- For the dependency restore issue reported in the project prompt, isolate or
  rebuild `node_modules` only; do not use or alter user data to diagnose it.
- Before a push, run the available project gates: build, tests, lint, and E2E
  when its dependencies/browser are available; also run responsive, visual,
  accessibility, security, privacy, and performance checks when executable.
  Record unavailable checks as NOT VERIFIED with an exact reason.
- Gate verdicts are binary: PASS only when all required applicable evidence is
  present and no HIGH or CRITICAL finding remains; otherwise FAIL. Do not use
  conditional or intermediate verdicts.
- Require human review for security, privacy, data-loss, externally visible
  claims, and user-data handling. Automated scans and tests do not replace
  that review.
- Treat baseline/audit statements as source evidence with their stated limits;
  do not infer live cloud behavior, device behavior, compliance, or
  accessibility conformance from static inspection or a successful build.

## Governance

This constitution governs project plans, specifications, implementation
tasks, reviews, and release decisions. If an older project document conflicts
with this constitution or the current approved user requirements, record the
conflict and obtain maintainer direction; do not silently broaden scope or
discard the compatibility requirements. The current maintainer retains final
approval.

Amendments require a documented proposal, maintainer approval, an impact review
of dependent plans/specifications/tasks, and updates to this version, the
amendment date, and the change report above. Versioning follows semantic
versioning: MAJOR for backward-incompatible governance changes, MINOR for new
or materially expanded principles, PATCH for non-semantic clarification.
Every implementation plan MUST include a deterministic Constitution Check
against each principle; every review MUST report compliance and evidence.
Any constitution violation is CRITICAL. A quality-gate verdict MUST be PASS
or FAIL, and any HIGH or CRITICAL finding makes it FAIL.

**Version**: 1.0.0 | **Ratified**: 2026-11-30 | **Last Amended**: 2026-11-30

## Upstream Artifacts Consumed

- `docs/audit/NOISE_DIARY_CURRENT_STATE.md` — current architecture, capability
  status, compatibility risks, evidence limits, and recommended incremental
  refactor.
- `.github/modernize/rearchitecture/artifacts/project-topology.md` — G1
  single-app topology; no unsupported domain-module boundaries are assumed.
- `README.md`, `package.json`, `docs/CURRENT_ARCHITECTURE.md`,
  `docs/DATA_CLASSIFICATION.md`, `PRIVACY.md`, `SECURITY.md`, and
  `GOVERNANCE.md` — product identity, declared dependencies, data handling,
  safety constraints, and review policy.
- `.github/modernize/noise-diary-quality-plan-20261109/plan.md` — checked for
  existing scope assumptions; its local-only/no-backend restriction conflicts
  with current approved requirements and is flagged above for reconciliation.
- `skills/setting-up-constitution/templates/constitution-template.md`,
  `skills/creating-implementation-plan/templates/plan-template.md`,
  `skills/creating-implementation-plan/templates/tasks-template.md`, and
  `skills/feature-inventory/templates/spec-template.md` — structure and
  downstream template consistency checks.

## Evidence Mapping

- `NOISE_DIARY_CURRENT_STATE.md#Decisione architetturale` and the user request
  for incremental refactoring → Migration Mode and Principle I.
- `NOISE_DIARY_CURRENT_STATE.md#Problemi critici e prioritizzati` and
  `#Decisione architetturale` → Principle II and the safe sequencing gate.
- `NOISE_DIARY_CURRENT_STATE.md#Funzionalità documentate ma assenti o simulate`
  and `#Evidenze non verificabili` → Principle III and the explicit limits on
  claims and unverified runtime behavior.
- `docs/DATA_CLASSIFICATION.md`, `PRIVACY.md`, and `SECURITY.md` → Principle IV
  and synthetic-only test/data handling.
- The user-requested framework and staged roadmap → Project Technology and
  Roadmap Constraints; the Ionic package evidence gap is explicitly
  NOT VERIFIED.
- `project-topology.md#Module Groups` → G1-only scope; no artificial module
  decomposition is asserted.
- `plan-template.md#Constitution Check` and
  `spec-template.md#Requirements` → deterministic plan checks and
  requirements/acceptance coverage; `tasks-template.md#Tests` → follow-up to
  ensure the user's mandatory applicable verification gates are not treated as
  optional.

## Validation Results

- Static document checks: PASS — required title/version/date, template token
  scan, and `git diff --check`.
- `npm run content:check`: PASS — 1 situation and 45 Markdown files checked;
  tool reported the existing missing-reviewer warning for
  `situations/noise/metadata.yml`.
- `npm run lint`: NOT VERIFIED — exit 1; the local `prettier` executable is
  unavailable (`prettier` is not recognized).
- `npm test`: NOT VERIFIED — exit 1; Angular reports that
  `@angular/build:unit-test` is unavailable.
- `npm run build`: NOT VERIFIED — exit 1; Angular reports that
  `@angular/build:application` is unavailable.
- `npm run e2e`: NOT VERIFIED — exit 1; `@playwright/test` cannot be resolved.
- No source/runtime, responsive, visual, accessibility, security, privacy, or
  performance changes were made or verified in this documentation-only task.
  Resolve the reported dependency installation issue and rerun these gates
  before implementation changes or a push.
