# Project Topology

## Project Scale

- **Effective LOC**: 8,586 JavaScript/TypeScript LOC
- **Module count**: 1
- **Dependency density**: 0 / 1 = 0.000
- **Language mix**: JavaScript/TypeScript 100% of authoritative decompose.py effective source LOC
- **Profile-wide rough LOC**: 111,900 (project-profile inventory; not used as the authoritative grouping LOC)
- **Coverage**: 8,586 / 9,779 target-language LOC = 88%

## Module Groups

| Group | Modules | Affinity Rationale (cite edges)                                                                                                        | Effective LOC | Scope    | Flag |
| ----- | ------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------- | -------- | ---- |
| G1    | app     | 0 internal edges and 0 cross-module edges; the decompose.py graph contains one module, so there is no dependency-affinity split signal | 8,586         | in-scope | —    |

## Cross-group Dependencies

- None: the authoritative L1 graph has 0 edges and only 1 module.

## Critical Path

- G1 only; no dependency chain can be derived because the module graph has no edges.

## Provenance

### L1 Extract (decompose.py output summary)

- Detected language: javascript (TypeScript and JavaScript aliases: `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`)
- Effective LOC: 8,586 / 9,779 target-language LOC (88% coverage)
- Modules: 1, Edges: 0, SCCs: 1 (0 non-trivial), mega-SCC/degenerate singleton: yes
- DAG layers: 1 (layer 0: app, 8,586 LOC)
- Oversized modules: none
- Effective excludes: baseline directories plus Git-ignored directory segments plus caller-sensitive/local directories and Android target
- Excluded directory evidence: baseline, `.gitignore` directory segments, `dist`, `node_modules`, `.angular/cache`, `coverage`, `test-results`, `playwright-report`, `local-dev`, `backup`, `social`, `android`

### L2 Grouping decisions

- Path: B: DAG-like with degenerate singleton/mega-SCC prelude (signals: hub-ratio=0.00, depth=1, max SCC size=1, WCC=1)
- Grouping decision: all discovered source belongs to `app`; no module-level split is supported by the 0-edge graph.
- Domain overrides: none
- Implicit dependencies considered: none reported by L1
- Adapter feasibility: no non-trivial SCC or feedback edges

### L3 Validation (paste --validate output verbatim)

```
=== Grouping Validation ===
Groups: 1  Modules covered: 1/1

Group                 Mods        LOC   Int  Cross  Cohesion
G1                       1      8,586     0      0     0.000

=== Group Quality Scores ===
Outlier ratio  = 1.00    (max=8,586 / median=8,586; statistical outliers: none)
SCC integrity  = 0 violation(s)   (non-trivial module-SCCs split across groups)
Group cycles   = 0   (non-trivial group-level SCCs)
Coverage       = complete (0 missing, 0 unknown, 0 duplicate)
```

### Path classification + band judgment

```
Path: B: DAG-like with degenerate singleton prelude (signals from Graph Statistics: hub-ratio=0.00, depth=1, max SCC=1, WCC=1)

Band per dimension (per topology-thresholds.md -> Path B row):
- Outlier ratio  = 1.00 -> OK
- SCC integrity  = 0 -> OK
- Group cycles   = 0 -> OK
- Coverage       = complete -> OK

Decision: All OK — submit.
```

## Upstream Artifacts Consumed

- `.github/modernize/rearchitecture/artifacts/project-profile.yaml` — project scope, repository structure, rough LOC, stack, and grouping requirement
- Project Decomposition skill grouping and threshold references — authoritative grouping protocol and L3 band judgment

## Evidence Mapping

- `project-profile.yaml#assessment.grouping_needed=true` → topology requested and G1-only grouping assessment
- `project-profile.yaml#project.languages` → JavaScript/TypeScript effective LOC extraction
- `project-profile.yaml#project.scope_path="."` → repository-root source path
- `decompose.py L1 Graph Statistics (1 module, 0 edges, depth 1)` → G1: app
- `decompose.py L3 output` → no outliers; 0 SCC violations; 0 cycles; complete coverage
