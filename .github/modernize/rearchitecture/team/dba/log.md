## [t2.1] Bounded mitigation of persistence privacy and partial-write risks

- Codebase/domain discoveries: `PlanStore` directly stores source PDF and derived room `Blob`s in IndexedDB v1, separate from the event/audio vault. Account sessions can open the map without the local vault key, so reusing the vault for plan encryption would require an explicit account/local key boundary decision.
- Existing cloud behavior: Neon events, audio metadata, and object storage are separate writes. Services expose partial outcomes and some cleanup; the guide warns that cloud import can be partial. None of this establishes transactionality or live provider behavior.
- Wrong assumptions and corrections: no key ownership or reviewed legacy-migration strategy was available, so changing only the plan record format would risk stranding plaintext v1 data; formal containment is safer than an invented irreversible migration.
- Verification: lint, content, unit tests, production build, and E2E passed; visual screenshot cases were skipped; live cloud, dedicated plan migration tests, and extended privacy/security/accessibility/performance checks remain NOT VERIFIED.
- Learnings consumed: [architect/diario-rumore-phased-compatibility-boundary, teamlead/incremental-compatibility-guardrails]

## [t2.2] Reassessed data-layer HIGH findings with source evidence

- Codebase/domain discoveries: explicit partial-outcome errors and user guidance improve detectability of cross-store Neon/Object Storage failures but do not make writes atomic or guarantee recovery; raw plan PDF and room image blobs remain unencrypted in IndexedDB v1.
- Wrong assumptions and corrections: do not infer risk closure from synthetic-only tests or a containment rule; it does not protect existing local plan data. Do not claim cloud recovery from static error messages.
- Verification: 90 unit tests, production build, and content check passed; repository lint failed on another role's uncommitted inbox formatting; targeted plan encryption/migration, live cloud, and failure-injection checks remain NOT VERIFIED.
- Learnings consumed: [dba/floor-plan-encryption-prerequisite, dba/neon-partial-write-boundary]
