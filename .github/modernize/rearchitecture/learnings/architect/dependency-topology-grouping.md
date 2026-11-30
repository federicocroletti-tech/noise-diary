# Dependency Topology Grouping

Use authoritative decompose.py results before assigning topology groups; do not infer modules from directory names.

## What Happened

The project-profile rough inventory was broad, but L1 for JavaScript/TypeScript found only one discovered `app` module and 0 edges. The topology therefore had to remain G1 rather than inventing directory-based groups.

## Takeaway

When L1 coverage is usable and the graph has only one module, a single G1 is the topology-grounded result. Preserve the profile as inventory context, but use decompose.py effective LOC and graph evidence for grouping and validation.

## History

- 2026-11-30 (noise-diary/project-decomposition): initial
