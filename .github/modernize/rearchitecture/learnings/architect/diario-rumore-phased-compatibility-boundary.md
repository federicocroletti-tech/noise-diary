# Diario Rumore Phased Compatibility Boundary

Treat Diario Rumore as a staged Angular upgrade with existing route and data contracts, not as a clean rewrite.

## What Happened

In noise-diary task t2, the source and audit confirmed one G1 Angular app with four existing external entry points: `/`, `/guida`, `/mappa`, and the configured audio Function. Event list/form/detail, account/local modes, backup, and audio are currently coordinated by the root component rather than distinct pages. IndexedDB, backup v1, JSON import, Neon SQL/Auth/API and audio storage are live compatibility surfaces. The separate plan store keeps PDF and room-image Blobs in IndexedDB without vault encryption, despite the repository classifying real plans as highly confidential.

## Takeaway

Keep the migration phased and source-backed. Do not invent roadmap routes or treat preparatory model types as implemented features. Shell work should leave data contracts intact; later data changes need additive reads and synthetic round-trip verification. Keep real floor plans out of test/dev data until an approved protected-storage design is reviewed.

## History

- 2026-11-30 (noise-diary/t2): initial
