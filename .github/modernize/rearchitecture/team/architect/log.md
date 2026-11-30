## [project-decomposition] Produced repository topology

- Discovery: the authoritative JavaScript/TypeScript graph resolves to one `app` module with 0 edges, 1 DAG layer, and 88% target-language coverage.
- Grouping: used a single G1 for the complete effective source because no module-level dependency affinity or split signal exists.
- Validation: L3 is complete and invariant-clean (1 outlier ratio, 0 SCC violations, 0 group cycles, complete coverage).
- Learnings consumed: none

## [t2] Current architecture and compatibility analysis

- Codebase/domain discoveries: one G1 Angular application; current runtime units are root `/`, public `/guida`, guarded `/mappa`, and the audio Function. Root `App` currently coordinates auth/local profiles, event flows, backup and audio. Existing IndexedDB and backup v1 formats, JSON import, Neon SQL/Auth/API and audio Function are compatibility boundaries. Separate plan IndexedDB stores PDF/room image Blobs without local-vault encryption, a privacy risk against the repository classification.
- Wrong assumptions and corrections: the supplied `t1-teamlead.md`/`t3-pm.md` and root context/decisions were not present at those paths; available constitution and `spec.md` were consumed instead. The role inbox contained t1's note. Ionic is requested/described but absent from package declarations, so usage remains NOT VERIFIED.
- Debugging dead-ends and what worked: PowerShell's `Get-Date -AsUTC` is unsupported here; `(Get-Date).ToUniversalTime()` captured UTC. Python/YAML modules were unavailable; Prettier's YAML parser and explicit per-unit/reference/seam checks validated the generated artifact set. Prettier formatting initially touched the upstream project profile; it was restored immediately.
- Techniques/patterns worth reusing: use the audit plus source anchors; identify only externally triggerable routes/functions as units; preserve existing formats as frozen contracts; treat future roadmap surfaces as absent until implemented; keep real floor plans out of test data pending privacy review.
- Learnings consumed: [architect/dependency-topology-grouping]
