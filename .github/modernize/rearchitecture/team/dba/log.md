## [t2.1] Bounded mitigation of persistence privacy and partial-write risks

- Codebase/domain discoveries: `PlanStore` directly stores source PDF and derived room `Blob`s in IndexedDB v1, separate from the event/audio vault. Account sessions can open the map without the local vault key, so reusing the vault for plan encryption would require an explicit account/local key boundary decision.
- Existing cloud behavior: Neon events, audio metadata, and object storage are separate writes. Services expose partial outcomes and some cleanup; the guide warns that cloud import can be partial. None of this establishes transactionality or live provider behavior.
- Wrong assumptions and corrections: no key ownership or reviewed legacy-migration strategy was available, so changing only the plan record format would risk stranding plaintext v1 data; formal containment is safer than an invented irreversible migration.
- Verification: lint, content, unit tests, production build, and E2E passed; visual screenshot cases were skipped; live cloud, dedicated plan migration tests, and extended privacy/security/accessibility/performance checks remain NOT VERIFIED.
- Learnings consumed: [architect/diario-rumore-phased-compatibility-boundary, teamlead/incremental-compatibility-guardrails]
