# Floor Plan Encryption Prerequisite

Treat local floor-plan PDFs and derived room images as highly confidential; do not extend their persistence or sharing before key ownership and a compatible legacy migration are approved.

## What Happened

In noise-diary task t2.1, `PlanStore` was confirmed to write source PDF and derived room-image `Blob`s directly to `noise-diary-plans` IndexedDB v1. The local vault encrypts event/audio data, but the map route is available to an account session too, where the local vault key is not active. Reusing the vault without an explicit account/local key boundary would therefore create an invalid assumption. No real plan data was accessed or changed.

## Takeaway

Keep the existing v1 records readable and untouched until an approved design specifies encryption key lifecycle for both account and local sessions, versioned ciphertext shape, additive migration/recovery for existing plaintext records, and synthetic round-trip tests. Until then, keep tests synthetic and do not add plan backup, export, cloud, sharing, or AI flows. This containment does not encrypt existing data or close the product-level privacy finding.

## History

- 2026-11-30 (noise-diary/t2.1): initial
