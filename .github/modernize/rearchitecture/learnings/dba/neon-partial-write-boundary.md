# Neon Partial Write Boundary

Neon SQL rows and private audio objects are separate persistence systems, so application-level operations must report partial completion and cannot imply atomicity.

## What Happened

In noise-diary task t2.1, the event/audio services were inspected: event rows use Neon Data API while audio metadata and bytes are written/deleted via separate operations. Existing code returns explicit partial-outcome errors and attempts cleanup in some failure paths; the user guide warns that cloud restore can be partial. No authorized live deployment was available.

## Takeaway

Preserve partial-failure messages and reconciliation guidance; do not claim rollback or transaction guarantees based on static source. Validate failure/retry/reconciliation behavior with synthetic data against an authorized non-production service before describing it as verified.

## History

- 2026-11-30 (noise-diary/t2.1): initial
