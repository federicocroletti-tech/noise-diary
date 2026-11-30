# Incremental Compatibility Guardrails

For Diario Rumore modernization, treat existing local storage, backup/import,
database, authentication, and cloud API formats as explicit compatibility
contracts during refactoring.

## What Happened

Task t1 compared the current audit and user request with the existing
`.github/modernize/noise-diary-quality-plan-20261109/plan.md`. The latter
describes local-only scope, while the current audit and task require preserving
both local data and existing Neon auth/API integrations. The workflow classified
the work as `brownfield-rewrite`, but the product-specific evidence requires
incremental, behavior-preserving evolution. The requested Ionic stack element
was not declared in the inspected `package.json`, so its actual use remains
unverified.

## Takeaway

Future planning and implementation must preserve existing IndexedDB, local
vault, historical JSON, `.ndbackup`, SQL, Neon Auth, and cloud API compatibility.
Reconcile the older local-only plan before using it as an implementation
authority. Verify Ionic from project evidence before making framework
decisions; do not silently substitute or add dependencies.

## History

- 2026-11-30 (noise-diary/t1): initial
