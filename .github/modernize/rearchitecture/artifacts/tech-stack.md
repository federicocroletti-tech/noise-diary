# Existing Technology Stack

## Runtime and languages

- Browser frontend: Angular standalone application / PWA, TypeScript.
- Target runtime stated by manifest/tooling: Node/npm for Angular builds and tests. No `engines` field was observed in the inspected `package.json`; a supported Node version is not asserted here.
- Native container: Capacitor Android, Gradle-based native project.
- Backend: Neon Auth, Neon Data API/PostgreSQL and a Neon serverless Function integrating S3-compatible private Object Storage.
- Static hosting described by `docs/CURRENT_ARCHITECTURE.md`: GitHub Pages; deployment reachability/configuration was not checked.
- Additional languages: SQL migration; HTML templates; SCSS; Java/Gradle configuration for Android.

## Declared package versions

Manifest evidence from `package.json`:

| Package/tool                                                                                   | Declared version    |
| ---------------------------------------------------------------------------------------------- | ------------------- |
| `@angular/common`, `compiler`, `core`, `forms`, `platform-browser`, `router`, `service-worker` | `^22.2.0`           |
| `@angular/build`, `@angular/cli`                                                               | `^22.2.5`           |
| `@angular/compiler-cli`                                                                        | `^22.2.0`           |
| TypeScript                                                                                     | `~6.0.2`            |
| RxJS                                                                                           | `~7.8.0`            |
| Capacitor Android/core/CLI                                                                     | `8.6.2`             |
| `@capacitor/filesystem`, `@capacitor/share`                                                    | `^8.0.0`            |
| `@neon/auth`                                                                                   | `^0.8.2`            |
| `@neon/neon-js`                                                                                | `^0.10.2`           |
| `tslib`                                                                                        | `^2.3.0`            |
| PDF.js (`pdfjs-dist`)                                                                          | `^6.5.438`          |
| Playwright Test                                                                                | `^1.65.0`           |
| Vitest                                                                                         | `^5.0.0`            |
| `fake-indexeddb`, `jsdom`                                                                      | `^6.2.6`, `^30.0.0` |
| Prettier                                                                                       | `^3.8.1`            |
| npm package manager                                                                            | `npm@10.9.8`        |

`functions/diary-audio/package.json` separately declares `aws4fetch@^1.0.20`, `jose@^6.0.0`, and development types `@types/node@^24.0.0`. Installed package versions are not inferred from a failed/unavailable build; package-lock files are the resolution source.

## Framework wiring and build

- `src/main.ts` uses Angular `bootstrapApplication`.
- Standalone components and Angular signals/RxJS are used; router uses hash location and lazy component imports.
- `angular.json` builds with `@angular/build:application`, uses `src/main.ts`, SCSS, production bundle budgets and Angular Service Worker.
- `package.json` scripts include build, test, E2E, lint, content check and Capacitor tasks.
- Capacitor 8 config targets Android.
- The package manifest confirms Angular 22 and TypeScript 6. It does **not** declare `@ionic/angular`, Ionic CLI, Ionic UI components, or an Ionic build plugin. Ionic integration is **NOT VERIFIED**; no conclusion that it is installed or used should be made from repository description text alone.
- The app uses Web Crypto, IndexedDB, localStorage, MediaRecorder/getUserMedia, Blob/object URLs, and PDF.js browser APIs.

## Integration libraries and protocols

- Neon Auth SDK wraps email/password and OTP flows; Neon client SDK attaches the JWT to Data API calls.
- Neon Data API serves PostgreSQL REST-style table operations (`select`, `upsert`, delete); schema uses RLS and composite owner keys.
- The `diary-audio` function verifies JWT via remote JWKS and signs short-lived S3-compatible object operations; browser uploads/downloads through signed URLs.
- Browser audio capture uses `MediaRecorder`; uploaded file size and MIME metadata are checked by application code.
- Floor-plan parsing uses PDF.js; no separate chart, grid/table, report-generation, Excel or 3D library was observed in root manifest.

## Runtime configuration and unknowns

- Client-side URLs are defined in `src/app/services/neon-config.ts`; static presence is not live provider verification.
- Function config is read from environment names in `functions/diary-audio/index.ts`; actual values are not copied here or checked.
- Neon Auth issuer, JWKS availability, RLS grants/policies, SMTP, Object Storage permissions/CORS, Function deployment, production browser, Android device behavior and quotas are **NOT VERIFIED**.
- The source audit reports no deployed CSP verification. This document does not assert a complete security-header inventory.
- Ionic decision, UI design system/table/PDF format and cloud-provider live behavior are not inferred.

## Upstream Artifacts Consumed

- `package.json`, `angular.json`, `src/app/services/neon-client.ts`, `src/app/services/neon-config.ts`, and `functions/diary-audio/package.json` — declared stack and dependency versions.
- `docs/audit/NOISE_DIARY_CURRENT_STATE.md#Architettura verificata` and `#Evidenze non verificabili` — static stack findings and live-service gaps.
- `.github/modernize/rearchitecture/artifacts/constitution.md#Project Technology and Roadmap Constraints` — exact-stack and Ionic evidence requirements.

## Evidence Mapping

- `constitution.md#Project Technology and Roadmap Constraints` → Angular 22/TypeScript retained; Ionic explicitly NOT VERIFIED.
- `package.json#dependencies` and `#devDependencies` → version inventory.
- `angular.json#projects.noise-diary-app.architect` → bootstrap, build, test and service worker wiring.
- `neon-client.ts`, `neon-config.ts`, and Function source → integration points; live operation remains NOT VERIFIED.
