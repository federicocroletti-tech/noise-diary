## [t1] Establish modernization constitution and guardrails

- Codebase/domain discoveries: The current audit describes an incremental
  Angular/Capacitor refactor preserving local IndexedDB/backup formats and
  existing Neon auth/API paths. An older quality-plan document limits scope to
  local-only behavior and conflicts with the current user request/audit.
- Wrong assumptions and corrections: Task classification says
  `brownfield-rewrite`, but both the audit and user explicitly require a
  behavior-preserving incremental refactor; constitution uses UPGRADE mode.
  Ionic was named as part of the target stack, but it is not declared in the
  inspected package manifest and remains unverified.
- Debugging dead-ends and what actually worked: No `context.md`,
  `decisions.md`, or teamlead log/inbox existed before this task; use the
  current audit, project topology, README, and data/privacy documents as
  evidence. The task output belongs in the supplied rearchitecture artifact
  directory, not the application source tree.
- Verification outcome: static constitution checks and `npm run content:check`
  passed. `npm run lint`, `npm test`, `npm run build`, and `npm run e2e` could
  not pass because Prettier, Angular build builders, and `@playwright/test`
  are unavailable in the current `node_modules`; no commit or push was made.
- Techniques/patterns worth reusing: Make compatibility formats explicit
  contracts; record unavailable checks as NOT VERIFIED; avoid asserting
  cloud/runtime behavior based on static evidence.
- Learnings consumed: []
