# followers-insight — Project Workflow

**Last updated:** 2026-12-05  
**Maintained by:** <!-- TODO: identify the maintainer or maintainer team -->

This guide describes the repository as it exists today. When it distinguishes current behavior from future plans, current source code takes precedence over older narrative documents. See [known documentation conflicts](#known-gotchas-and-footguns) before relying on the older handoff and ZIP-flow notes.

## Table of contents

1. [Project Overview](#1-project-overview)
2. [Prerequisites & Environment Setup](#2-prerequisites--environment-setup)
3. [Development Workflow (Step-by-Step)](#3-development-workflow-step-by-step)
4. [Architecture Deep Dive](#4-architecture-deep-dive)
5. [Codebase Conventions](#5-codebase-conventions)
6. [Testing Strategy](#6-testing-strategy)
7. [CI/CD & Deployment](#7-cicd--deployment)
8. [Contributing Guide (for humans)](#8-contributing-guide-for-humans)
9. [AI Assistant Context](#ai-assistant-context)
10. [Troubleshooting & FAQ](#10-troubleshooting--faq)
11. [Glossary](#11-glossary)
12. [Changelog & Roadmap](#12-changelog--roadmap)

---

## 1. Project Overview

### Purpose and current scope

followers-insight is a browser application for inspecting an Instagram data-export ZIP, extracting relevant JSON files locally, normalizing the export's varied records and paths, and presenting an `InsightReport` through Wrapped and dashboard views. Its purpose is to help an export owner understand relationships and activity represented in the export without sending that export to an application server.

The current implementation goes beyond a static mock: it inspects ZIP metadata, extracts selected JSON entries, builds a report, and hands the result to the UI. It is not an Instagram API client and has no account login, server-side data service, database, or API route. The app also includes deterministic sample data for previewing the report experience.

**Target users and use cases**

| User | Current use case |
|---|---|
| An Instagram user with a downloaded data export | Select a ZIP, inspect its contents, process supported JSON locally, and view a report |
| A visitor without an export | Open a deterministic sample report to preview the interface |
| A contributor | Improve ZIP handling, normalization, report calculations, accessibility, presentation, or documentation |
| A maintainer | Review changes and decide still-undocumented project policies such as releases, deployment, and contribution labels |

This project processes user-provided export data. Changes to file handling, persistence, network calls, or analytics must be evaluated against the current local-processing/privacy behavior; do not imply a privacy guarantee that has not been verified.

### High-level architecture

```mermaid
flowchart LR
  Browser[Browser]
  Upload[UploadZone / useUploadFlow]
  Controller[UploadController state machine]
  Inspect[ZIP directory inspection]
  Process[Stream selected JSON entries]
  Normalize[Normalize export records]
  Build[Build InsightReport]
  Context[ReportProvider in-memory context]
  Views[Wrapped / Dashboard / Results views]
  Sample[Sample report builder]

  Browser --> Upload --> Controller
  Controller --> Inspect
  Controller --> Process --> Normalize --> Build
  Build --> Context --> Views
  Upload --> Sample --> Context
```

### Technology stack and versions

The package manifest declares ranges where shown; the lockfile resolves the versions below. The package's own version is `0.1.0`, and its package name is currently `my-project` (not `followers-insight`).

| Area | Declared / resolved version |
|---|---|
| Language | TypeScript `5.7.3`; JavaScript for configuration |
| Runtime | Node.js version is not pinned in the repository. **TODO:** declare the supported Node.js version |
| Package manager | pnpm `12.3.4` (`packageManager` field) |
| Framework | Next.js `16.5.0` |
| UI runtime | React and React DOM `19.2.4` |
| Styling | Tailwind CSS and `@tailwindcss/postcss` `4.3.3`; PostCSS `8.5.32` |
| Type checking | TypeScript `5.7.3`, strict mode |
| Unit/component test runner | Vitest `5.1.2` |
| ZIP decompression | `fflate` `0.8.3` |
| Analytics | `@vercel/analytics` `1.6.1` |
| UI/support libraries | `@base-ui/react` `1.5.0`, `lucide-react` `1.17.0`, `shadcn` `4.19.0`, `class-variance-authority` `0.7.1`, `clsx` `2.1.1`, `tailwind-merge` `3.4.0`, `tw-animate-css` `1.4.0` |
| Database / backend | None present |

These are lockfile resolutions, not a promise that every transitive package is listed here. See `package.json` and `pnpm-lock.yaml` for the full dependency graph.

### Repository structure

The tree below lists tracked project files (excluding dependencies and generated build output). `AGENTS.md` includes a Next.js-generated instruction block; preserve it as described in [generated and auto-managed files](#generated-and-auto-managed-files).

```text
.
├── .gitignore                         Ignore rules
├── AGENTS.md                          Repository guidance, including generated Next.js agent instructions
├── CONTRIBUTING.md                    Present but currently empty
├── DESIGN.md                          Design notes
├── LICENSE                            Project license
├── app/                               Next.js App Router routes and global styles
│   ├── dashboard/page.tsx             Dashboard route
│   ├── globals.css                    Theme variables and global styling
│   ├── layout.tsx                     Root layout, metadata, theme setup, analytics integration
│   ├── page.tsx                       Home / upload landing page
│   ├── privacy/page.tsx               Privacy page
│   ├── results/page.tsx               Results route
│   ├── terms/page.tsx                 Terms page
│   └── wrapped/page.tsx               Wrapped/story route
├── components/                        Reusable UI grouped by feature
│   ├── brand/logo.tsx                 Brand mark and wordmark
│   ├── home/                          Landing page and upload flow
│   │   ├── __tests__/upload-controller.test.ts Upload state machine tests
│   │   ├── features-section.tsx       Landing-page feature section
│   │   ├── how-section.tsx            Landing-page workflow section
│   │   ├── navbar.tsx                 Navigation, mobile menu, theme access
│   │   ├── privacy-section.tsx         Landing-page privacy section
│   │   ├── sample-report.tsx           Static/sample report preview
│   │   ├── theme-toggle.tsx            Theme toggle control
│   │   ├── upload-controller.ts        Framework-independent upload state machine
│   │   ├── upload-zone.tsx             File selection, processing UI, report navigation
│   │   └── use-upload-flow.ts           React adapter for UploadController
│   ├── report/                        Report dashboard and Wrapped presentation
│   │   ├── __tests__/render-smoke.test.tsx Report render smoke tests
│   │   ├── __tests__/stacked-chart.test.tsx Stacked chart tests
│   │   ├── bar-chart.tsx               Bar chart
│   │   ├── conversations-table.tsx      Conversation data table
│   │   ├── count-up.tsx                 Animated count display
│   │   ├── dashboard-navigation.tsx     Report section navigation
│   │   ├── dashboard.tsx                Report dashboard
│   │   ├── empty-state.tsx              Empty/unavailable section UI
│   │   ├── report-provider.tsx          In-memory report context
│   │   ├── ring-gauge.tsx               Ring gauge visualization
│   │   ├── sample-data-banner.tsx       Marks sample report content
│   │   ├── segmented-bar.tsx            Segmented metric visualization
│   │   ├── share-stats.tsx              Share/report stats UI
│   │   ├── social-list.tsx              Social relationship list
│   │   ├── sparkline.tsx                Sparkline visualization
│   │   ├── stacked-chart.tsx            Stacked chart
│   │   ├── stat-tile.tsx                Metric tile
│   │   ├── story-cards.tsx               Wrapped story cards
│   │   ├── story-viewer.tsx              Story navigation/viewer
│   │   ├── use-count-up.ts               Count animation hook
│   │   └── wrapped-view.tsx              Full-screen Wrapped view
│   ├── results/                        Results route sections
│   │   ├── activity-section.tsx          Activity section
│   │   ├── circle-section.tsx            Relationship/circle section
│   │   ├── extras-section.tsx             Additional results section
│   │   ├── results-view.tsx               Results view composition
│   │   ├── rhythm-section.tsx             Activity rhythm section
│   │   ├── section.tsx                    Results section wrapper
│   │   └── stat-strip.tsx                 Results metric strip
│   └── ui/button.tsx                     Shared button component
├── docs/                              Project documentation
│   ├── PLAN.md                        Existing plan notes; verify current status
│   ├── PROJECT-HANDOFF.md             Older technical handoff; some details are stale
│   ├── WORKFLOW.md                    This workflow and contributor guide
│   └── ZIP-UPLOAD-FLOW.md              Older ZIP-flow description; some details are stale
├── lib/                               Domain logic, helpers, and data contracts
│   ├── __tests__/process-export.test.ts Export processing tests
│   ├── export/                        ZIP directory inspection and JSON extraction
│   │   ├── __tests__/inspect-zip.test.ts ZIP index inspection tests
│   │   ├── __tests__/zip-fixtures.ts ZIP test fixture helpers
│   │   ├── __tests__/zip-processing.bench.test.ts ZIP processing benchmark tests
│   │   ├── __tests__/zip-processing.test.ts ZIP extraction tests
│   │   ├── inspect-zip.ts              Central directory inspection
│   │   └── zip-processing.ts            Bounded JSON extraction and parsing
│   ├── insights/                      Export normalization and report domain
│   │   ├── __tests__/build-report.test.ts Report builder tests
│   │   ├── __tests__/export-fixtures.test.ts Export fixture tests
│   │   ├── __tests__/normalize-paths.test.ts Path normalization tests
│   │   ├── __tests__/normalize.test.ts Normalization tests
│   │   ├── availability.ts              Report-section availability helpers
│   │   ├── build-report.ts              Builds InsightReport from normalized data
│   │   ├── format.ts                    Shared display formatting
│   │   ├── normalize/index.ts            Normalization module entry point
│   │   ├── normalize/normalizer.ts       Record normalization orchestration
│   │   ├── normalize/paths.ts            Export path handling
│   │   ├── normalize/records.ts          Normalized record representations
│   │   ├── normalize/types.ts            Normalizer types
│   │   ├── normalize/values.ts           Value parsing/normalization helpers
│   │   ├── relationships.ts              Relationship derivation helpers
│   │   ├── sample.ts                     Sample insight data
│   │   └── types.ts                      Canonical report/data types
│   ├── process-export.ts                 Export-processing orchestration and errors/progress
│   ├── sample/sample-report.ts           Deterministic sample InsightReport builder
│   ├── share/render-share-card.ts         Share-card rendering
│   ├── site.ts                           Site/contact constants
│   └── utils.ts                          Shared class-name utilities
├── public/                            Static icons and image assets
│   ├── apple-icon.png                  Apple icon
│   ├── favicon.ico                     Favicon
│   ├── icon-192.png                    App icon
│   ├── icon-32x32.png                  Small app icon
│   ├── icon-512.png                    Large app icon
│   ├── icon-dark-32x32.png             Dark icon variant
│   ├── icon-light-32x32.png            Light icon variant
│   ├── icon.svg                        SVG icon
│   ├── placeholder-logo.png             Placeholder logo image
│   ├── placeholder-logo.svg             Placeholder logo vector
│   ├── placeholder-user.jpg             Placeholder user image
│   ├── placeholder.jpg                  Placeholder image
│   └── placeholder.svg                  Placeholder vector
├── components.json                    shadcn component generator configuration
├── next.config.mjs                    Next.js config; images unoptimized, TS build errors ignored
├── package.json                       Package metadata, scripts, dependency ranges
├── pnpm-lock.yaml                     Exact dependency resolution
├── pnpm-workspace.yaml                pnpm workspace/install policy
├── postcss.config.mjs                 Tailwind PostCSS plugin config
├── tsconfig.json                      Strict TypeScript and @/* alias config
└── vitest.config.mts                  Vitest configuration and @/* alias
```

## 2. Prerequisites & Environment Setup

### Required tools

| Tool | Required value / status | Notes |
|---|---|---|
| Node.js | **TODO: pin supported version** | Required by Next.js and package scripts. No `.nvmrc`, `engines` declaration, or equivalent version pin is documented in the repository. |
| pnpm | `12.3.4` | Declared in `package.json` as `packageManager`. |
| Git | **TODO: minimum version if required** | Needed to clone and contribute. |
| Browser | Modern browser with File, Blob, and `AbortController` support | ZIP file selection and processing occur in the browser. |
| Python / Go / Docker / database | Not required by the current application | No corresponding app service or tooling is configured. |

### Local setup

Run from the repository root:

```bash
corepack enable
corepack prepare pnpm@12.3.4 --activate
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by Next.js (normally `http://localhost:3000`). No database, credentials, or `.env` file is required by the current application. Stop the development server with `Ctrl+C`.

Build and serve the production build:

```bash
pnpm build
pnpm start
```

Run the configured tests:

```bash
pnpm test
```

Run TypeScript checking directly because there is no package script for it and the Next.js build is configured to ignore TypeScript build errors:

```bash
pnpm exec tsc --noEmit
```

### Environment variables and browser storage

There is no tracked `.env.example` and no application environment-variable schema. Do not add credentials or invent environment variables for local setup.

| Name / storage key | Purpose | Type | Default / behavior |
|---|---|---|---|
| `NODE_ENV` | Next.js runtime mode; root layout conditionally renders Vercel Analytics for production | Framework-provided string | Set by the Next.js command/runtime; no project-specific default is defined |
| `localStorage.theme` | Persists the user's light/dark theme preference | Browser storage string | Theme initialization also considers system color-scheme preference; exact key behavior is implemented in the root layout/theme toggle |

**TODO:** If application configuration is introduced, add `.env.example` with safe non-secret defaults and document every variable here. Never check real secrets into the repository.

### Modes and scripts

| Task | Command | Repository script |
|---|---|---|
| Development server | `pnpm dev` | `next dev` |
| Production build | `pnpm build` | `next build` |
| Production server | `pnpm start` | `next start` |
| Vitest suite | `pnpm test` | `vitest run` |
| Type check | `pnpm exec tsc --noEmit` | No package script currently |
| Lint / format | — | No lint or format script/config currently present |

For CI-like validation, run the test suite, type check, and production build. A successful `pnpm build` alone is not evidence that TypeScript passes because `next.config.mjs` sets `typescript.ignoreBuildErrors: true`.

### Common setup errors

| Symptom | Likely cause | Resolution |
|---|---|---|
| `pnpm` command not found | Corepack is unavailable/not enabled or pnpm is not installed | Use a supported Node installation with Corepack, then run the setup commands above. |
| Lockfile is out of sync | Dependency manifest changed without the lockfile, or install used an incompatible pnpm version | Activate pnpm `12.3.4`; review and update `pnpm-lock.yaml` intentionally, then rerun frozen install. |
| Type errors do not fail `pnpm build` | Build config explicitly ignores TypeScript errors | Run `pnpm exec tsc --noEmit`; fix type errors rather than relying on build success. |
| Browser report disappears on reload/direct route load | Report data is held in React context, not persisted | Process the export again or open sample data; persistence is not currently implemented. |
| `pnpm start` has no production build | The app has not been built | Run `pnpm build` first. |

## 3. Development Workflow (Step-by-Step)

### Branching, commits, and issue status

The repository does not define a branch strategy, commit-message convention, issue labels, or issue-status flow. These are intentionally not presented as established maintainer policy.

**TODO: maintainer decision required**

| Policy | Current status |
|---|---|
| Protected/default branch name and development branch | Not documented |
| Feature and hotfix branch naming | Not documented |
| Commit convention | Not documented |
| Issue labels, assignment, and status transitions | Not documented |
| Versioning policy and release branch/tag format | Not documented |

Until maintainers define these policies, follow the repository's active default branch and existing PR conventions, keep changes focused, and avoid assuming that branch names or commit subjects are enforced.

### Contributor workflow

1. Check the existing issue and discussion context; avoid duplicating active work.
2. Confirm scope and expected behavior with maintainers when the issue leaves product behavior ambiguous.
3. Create a focused branch according to the maintainer's current repository practice (**branch naming policy: TODO**).
4. Make the smallest change consistent with the relevant module and contracts in [Architecture Deep Dive](#4-architecture-deep-dive).
5. Add or update tests for behavior changed; ZIP, normalization, and report-building behavior have dedicated test locations described in [Testing Strategy](#6-testing-strategy).
6. Run `pnpm test`, `pnpm exec tsc --noEmit`, and `pnpm build`.
7. Review privacy, cancellation, error, and resource-limit behavior for any export-processing change.
8. Open a PR with the behavior, rationale, test results, and known limitations. No PR template or documented merge rules are currently present.
9. Respond to review feedback, keep the branch focused, and wait for required maintainer approval/CI policy (**required approvals/checks: TODO**).

### Pull request and review checklist

There is no tracked PR template or required review checklist. The following is a contributor-oriented checklist, not a claim about configured branch protection:

| Author checks | Reviewer checks |
|---|---|
| State user-visible behavior and scope | Confirm change matches issue and does not expand scope |
| Add tests for changed logic and failure cases | Inspect correctness, edge cases, and test quality |
| Run tests, type check, and build | For ZIP work, assess cancellation, malformed input, and size bounds |
| Preserve local-only handling unless a privacy design change was approved | Check no unintended file upload, logging, persistence, or analytics data exposure was introduced |
| Update docs when architecture, commands, limitations, or user behavior changes | Verify docs describe source behavior and distinguish policy from suggestions |

**Merge rules, required CI checks, template, and release approval process: TODO.** Do not represent the checklist above as enforced automation.

### Releases and versioning

The package currently declares `0.1.0`; there is no documented SemVer/release process, changelog, tag policy, or release automation. Do not infer that the project follows SemVer solely from its package version.

**TODO:** Maintainers should define who cuts releases, how versions are bumped, whether a changelog is required, the tag format, and the deployment sequence. Until then, no copy-paste release command can be stated as project policy.

## 4. Architecture Deep Dive

### Components and responsibilities

| Layer | Key paths | Responsibility |
|---|---|---|
| Routes and shell | `app/*/page.tsx`, `app/layout.tsx` | Next.js App Router pages, root metadata/theme setup, and page composition |
| Upload UI | `components/home/upload-zone.tsx`, `use-upload-flow.ts` | File selection, state-driven progress/error UI, and navigation to a report |
| Upload state machine | `components/home/upload-controller.ts` | Framework-independent state transitions, cancellation, stale-run protection, progress |
| ZIP index inspection | `lib/export/inspect-zip.ts` | Read ZIP directory metadata and locate expected export content |
| ZIP extraction | `lib/export/zip-processing.ts` | Select relevant JSON entries, safely validate paths, stream DEFLATE data, parse JSON, and report per-entry outcomes |
| Export orchestration | `lib/process-export.ts` | Coordinate extracted files, normalize data, construct a report, and expose progress/errors |
| Domain model and calculations | `lib/insights/normalize/*`, `build-report.ts`, `relationships.ts`, `availability.ts`, `types.ts` | Convert varied export records into report-domain values and represent section availability |
| Report state and presentation | `components/report/*`, `components/results/*`, `ReportProvider` | Keep current report in memory and render Wrapped, dashboard, and results UI |
| Sample data | `lib/sample/sample-report.ts`, `lib/insights/sample.ts` | Generate deterministic demonstration data |

### ZIP-to-report lifecycle

```mermaid
sequenceDiagram
  actor User
  participant UI as UploadZone
  participant C as UploadController
  participant I as inspectZip
  participant P as processExport
  participant Z as ZIP JSON extractor
  participant N as Normalizer / report builder
  participant R as ReportProvider and report route

  User->>UI: Select or drop .zip
  UI->>C: selectFile(File)
  C-->>UI: selected or error state
  User->>UI: Start inspection
  UI->>C: start()
  C->>I: inspect(file, AbortSignal)
  I-->>C: ZIP entry/index summary
  C-->>UI: inspected state and summary
  User->>UI: Analyze export
  UI->>C: analyze(onReport)
  C->>P: process(file, signal, progress callback)
  P->>Z: Extract selected JSON entries incrementally
  Z-->>P: Parsed JSON entry outcomes
  P->>N: Normalize supported records and build report
  N-->>P: InsightReport
  P-->>C: Report and progress
  C->>R: Publish current run's report
  R-->>User: Navigate to Wrapped/report UI
```

Inspection and processing are separate steps. Inspection reads the archive's index; processing extracts and parses supported JSON entries. Media and irrelevant non-JSON entries are skipped. The configured extraction defaults in `lib/export/zip-processing.ts` are 64 MiB per JSON file and 512 MiB total uncompressed bytes; the upload controller allows compressed input up to 500 GiB. See [ZIP troubleshooting](#10-troubleshooting--faq) and the file-processing tests listed in [Testing Strategy](#6-testing-strategy).

### Report model and persistence

`lib/insights/types.ts` is the canonical contract for `InsightReport`. The report represents categories including social relationships, engagement/activity, conversations, content, milestones, metadata, data quality, and section availability. Inspect that type before adding or renaming report fields; update the builder, consumers, and tests together.

There is no database schema, database migration system, server persistence, or database ER model. The report is passed through in-memory React context and is lost on reload or direct navigation that lacks the current provider state.

```mermaid
classDiagram
  class InsightReport {
    <<TypeScript contract>>
    metadata
    relationships
    engagement
    conversations
    content
    milestones
    availability
    data quality notes
  }
  class ReportProvider {
    <<in-memory React context>>
  }
  class WrappedView
  class Dashboard
  class ResultsView
  ReportProvider --> InsightReport : stores current report
  WrappedView --> InsightReport : reads
  Dashboard --> InsightReport : reads
  ResultsView --> InsightReport : consumes when wired
```

The diagram is conceptual; it is not a database ER diagram. Exact field names and optionality are defined only in `lib/insights/types.ts`.

### Routes and API reference

There are no API routes, route handlers, server actions, or external HTTP API contract in the tracked application. The following are browser page routes, not JSON API endpoints:

| Method / route | Purpose | Authentication | Request / response |
|---|---|---|---|
| `GET /` | Landing page and ZIP upload experience | None | Browser page; file is selected locally |
| `GET /wrapped` | Wrapped/story report view | None | Reads current in-memory report context |
| `GET /dashboard` | Report dashboard | None | Reads current in-memory report context |
| `GET /results` | Results page | None | Browser page; inspect route implementation for current wiring |
| `GET /privacy` | Privacy information page | None | Static/browser page |
| `GET /terms` | Terms page | None | Static/browser page |

There are no application endpoint request/response schemas or application-defined HTTP error codes. Upload and processing errors are surfaced in the client state/UI. Next.js may return framework-level errors; those are not an app API contract.

### Authentication, authorization, integrations, and operations

| Concern | Current implementation |
|---|---|
| Authentication / authorization | None; app has no user accounts or protected routes |
| Third-party APIs | No Instagram API or export-upload service |
| Analytics | `@vercel/analytics` is rendered by `app/layout.tsx` in production according to `NODE_ENV`; verify privacy copy and actual deployment configuration before making claims |
| Database / cache | None |
| Rate limiting | None; there is no server API to rate-limit |
| Background jobs / queues | None; export processing runs in the browser |
| Persistent report storage | None; current report is in memory |
| Logging / alerting | No application logging or alerting system is configured in the tracked project |

No separate authentication sequence or server request-response lifecycle exists. The browser-only upload/processing sequence is shown above.

### ZIP safety and processing constraints

`lib/export/zip-processing.ts` implements the following safeguards and behavior:

- It selects relevant JSON files; media and other non-JSON entries are skipped without reading their content.
- It reads selected entries in chunks and streams DEFLATE decompression rather than materializing the entire ZIP.
- Defaults are 64 MiB maximum uncompressed size per JSON file and 512 MiB total uncompressed bytes. The compressed input size check in `UploadController` is a separate 500 GiB ceiling.
- It rejects unsafe paths (absolute paths, `..` path segments, control characters, invalid/undecodable names) and duplicate normalized paths; it reports entry-level failures instead of extracting those paths.
- It supports stored and DEFLATE ZIP compression; unsupported/encrypted/corrupt or invalid JSON entries are represented as failures/warnings.
- An `AbortSignal` is used so cancellation, file replacement, reset, or unmount can stop work. Stale runs cannot publish report state.

These are implementation details, not a substitute for tests. Changes to parsing or resource bounds must include focused malformed-input and limit tests.

## 5. Codebase Conventions

### Organization and naming

- Keep route entry points in `app/`; group feature UI under `components/<feature>/`; keep domain logic and shared types under `lib/`.
- Co-locate tests in `__tests__/` directories near the code they exercise.
- Existing source files use lowercase kebab-case names (`upload-controller.ts`, `build-report.tsx`-style naming); React components and exported types use PascalCase.
- Prefer feature-local components and hooks where their behavior is only used by that feature; promote shared UI only when multiple features need it.
- Use the `@/*` TypeScript alias for repository-root imports. `components/home/upload-controller.ts` intentionally uses relative imports to remain directly testable without alias setup.

### Types, state, and design patterns

- TypeScript is configured with `strict: true`. Keep public data contracts explicit.
- Canonical insight/report types belong in `lib/insights/types.ts`; normalizer-specific types belong in `lib/insights/normalize/types.ts`.
- The upload flow uses a framework-independent controller plus a React hook adapter (`UploadController` + `useUploadFlow`), an explicit state machine, `AbortController`, and current-run checks.
- Report view state is provided via React context (`components/report/report-provider.tsx`); do not assume URL, server, or durable state.
- Availability helpers centralize distinctions between supported, incomplete, empty, absent, and unsupported report sections.
- No general application store library or server state manager is configured.

### Errors, progress, and logging

- Expected upload/processing failures are translated to user-facing error messages through `toExportError` in `lib/process-export.ts` and upload-controller state.
- Preserve cancellation as cancellation; do not turn an aborted/stale job into a success-shaped report or overwrite newer state with an old run.
- Per-entry ZIP problems are represented as skipped/failed records and warnings. Review `ZipSkipReason`, `ZipFailureReason`, and the processing tests before changing these semantics.
- Progress is reported by extraction/building stages and clamped to a monotonic percentage in `UploadController`.
- No structured application logger is configured. Avoid logging private export contents or usernames; add diagnostics only with an explicit privacy-aware design.

### Formatting, imports, and styling

No ESLint, Prettier, or formatter configuration/script is tracked. Do not claim a lint/format command is enforced.

| Concern | Current rule/config |
|---|---|
| TypeScript | `tsconfig.json`: strict, no emit, bundler module resolution, `@/*` root alias |
| Tailwind | Tailwind CSS v4 through `@tailwindcss/postcss` in `postcss.config.mjs` |
| Global theme | CSS variables and theme styling in `app/globals.css`; root layout initializes theme and `ThemeToggle` updates preference |
| Class composition | `cn` helper in `lib/utils.ts`, backed by `clsx` and `tailwind-merge` |
| shadcn-style UI | `components.json` configuration; shared primitives in `components/ui/` |
| Imports | Existing files commonly group framework/library imports before project imports; follow the local file's style |

## 6. Testing Strategy

### Test types and locations

The configured runner is Vitest (`vitest.config.mts`). Tests cover unit/domain logic, ZIP processing, controller behavior, and component rendering. The repository does not configure a separate browser E2E suite or coverage threshold.

| Test scope | Location |
|---|---|
| Upload state machine | `components/home/__tests__/upload-controller.test.ts` |
| Report rendering smoke test | `components/report/__tests__/render-smoke.test.tsx` |
| Stacked chart | `components/report/__tests__/stacked-chart.test.tsx` |
| Export processing orchestration | `lib/__tests__/process-export.test.ts` |
| ZIP index inspection | `lib/export/__tests__/inspect-zip.test.ts` |
| ZIP fixture builders | `lib/export/__tests__/zip-fixtures.ts` |
| ZIP extraction | `lib/export/__tests__/zip-processing.test.ts` |
| ZIP processing benchmarks | `lib/export/__tests__/zip-processing.bench.test.ts` |
| Report building / fixtures | `lib/insights/__tests__/build-report.test.ts`, `export-fixtures.test.ts` |
| Path and record normalization | `lib/insights/__tests__/normalize-paths.test.ts`, `normalize.test.ts` |

### Commands and coverage

Run all tests:

```bash
pnpm test
```

Run one focused test file:

```bash
pnpm exec vitest run lib/export/__tests__/zip-processing.test.ts
```

There is no configured coverage threshold or coverage-provider dependency in the project scripts/configuration. **TODO:** Decide whether coverage is required and configure the provider, command, and threshold together before documenting a required percentage.

### Conventions and adding tests

- Place a test in the closest feature's `__tests__/` directory and use `.test.ts` or `.test.tsx`.
- Prefer deterministic fixtures and pure logic tests for parsing/normalization.
- For asynchronous upload work, test cancellation and stale-run behavior as well as successful completion.
- For ZIP changes, exercise limits, unsupported/corrupt entries, invalid JSON, and unsafe/duplicate paths where relevant.
- Avoid using real Instagram exports or private user data in committed fixtures. Use synthetic/minimized fixtures.
- Mock browser/UI boundaries only where needed; existing ZIP fixture helpers and controller dependency injection are intended to keep tests deterministic.

Minimal Vitest example for a new pure helper (replace the clearly marked placeholders with the helper under test):

```typescript
import { describe, expect, it } from 'vitest'
import { helperUnderTest } from '../helper-under-test'

describe('helperUnderTest', () => {
  it('handles the documented input', () => {
    expect(helperUnderTest('input')).toBe('expected output')
  })
})
```

The example is a template, not an existing project helper. Keep assertions tied to observable behavior and add the test before or alongside a behavior change.

## 7. CI/CD & Deployment

### CI pipeline and local reproduction

No GitHub Actions workflow or other CI pipeline configuration is present in the tracked repository. No automated lint, test, build, or deploy stages are documented as currently running.

The local checks currently available are:

```bash
pnpm test
pnpm exec tsc --noEmit
pnpm build
```

There are no documented CI-specific environment variables or service dependencies. The build's `ignoreBuildErrors` setting makes the separate type-check especially important.

### Deployment environments and procedure

No production/staging/development deployment URLs, hosting configuration, deployment workflow, or manual deployment steps are documented in the repository. The `@vercel/analytics` dependency is not proof that the app is deployed on Vercel.

| Environment | URL / deployment owner / procedure |
|---|---|
| Development | Local Next.js dev server; normally `http://localhost:3000` |
| Staging | <!-- TODO: identify whether staging exists and provide URL --> |
| Production | <!-- TODO: provide URL, hosting provider, and owner --> |

**TODO:** Document the hosting provider, required environment settings, deployment approvals, and exact automated/manual procedure. Do not run deployment commands until this is defined and authorized.

### Rollback, monitoring, and alerting

No rollback runbook, monitoring dashboard, application log aggregation, alert routing, or on-call process is tracked.

- **Rollback:** TODO — document provider-specific rollback/redeploy procedure and data considerations.
- **Monitoring/logging:** TODO — identify dashboards and what operational data is collected.
- **Alerting:** TODO — document alert conditions, recipients, and response ownership.

Because processing is local, server monitoring cannot observe a user's export contents or browser-side parser failures unless the product deliberately adds telemetry; such a change requires privacy review.

## 8. Contributing Guide (for humans)

### Conduct, issues, and support

No `CODE_OF_CONDUCT.md`, issue templates, discussion/community channel, or support policy is tracked. `CONTRIBUTING.md` exists but is currently empty.

| Contributor need | Current repository status |
|---|---|
| Code of conduct | TODO: add/reference the adopted code of conduct |
| Bug report template | Not present; TODO: create an issue template and include reproduction/environment fields |
| Feature request template | Not present; TODO: create a template with user problem, expected behavior, and alternatives |
| Labels/assignment/status flow | Not documented; see [Development Workflow](#3-development-workflow-step-by-step) |
| Help/community channels | TODO: publish the canonical channel(s) |

When reporting a bug, include reproducible steps, expected and actual behavior, browser/OS details, and a synthetic or redacted sample if relevant. Do not attach a real Instagram export containing personal information.

### Submitting a change

The repository does not document whether contributions must use forks or branches in the main repository. Follow the repository's GitHub permissions and maintainer instructions.

Generic Git operations for a fork-based contribution (replace the remote URL with your own fork):

```bash
git clone https://github.com/<YOUR-ACCOUNT>/followersinsight.git
cd followersinsight
git switch -c <short-descriptive-branch>
```

After making changes and running checks:

```bash
git add <changed-files>
git commit -m "<descriptive change summary>"
git push -u origin <short-descriptive-branch>
```

Open a pull request against the repository's current default branch. The commands illustrate a typical fork workflow; branch naming and commit-message formats are not currently defined as project policy. **TODO:** add a canonical GitHub PR URL/process and merge requirements.

### Documentation standards

- Keep behavior claims grounded in source code or an explicit maintainer decision.
- Mark unknown facts with `<!-- TODO: ... -->`; do not fill unknown deployment, policy, or release details by guessing.
- Update this workflow document when commands, project structure, architecture, privacy behavior, tests, or deployment policy changes.
- Keep examples safe to copy and free of secrets or real user-export data.

## AI Assistant Context

### Session-start summary

followers-insight is a Next.js App Router + React + TypeScript browser application that inspects user-selected Instagram export ZIP files, extracts selected JSON entries with bounded streaming decompression, normalizes supported records, builds an `InsightReport`, and renders report experiences. The `UploadController` is the upload state machine; `lib/export/` owns ZIP inspection/extraction; `lib/insights/` owns normalization/report contracts and calculations; `components/report/` and `components/results/` own presentation.

The report currently lives in client-side React context. There is no application API, authentication, database, server-side export processing, queue, or report persistence. Sample data is generated separately and is not derived from the user's ZIP. Keep export contents local, do not introduce upload or persistence behavior without explicit product/privacy approval, and do not treat product copy or stale documentation as evidence of implemented behavior. The manifest pins pnpm `12.3.4`; use `pnpm test`, `pnpm exec tsc --noEmit`, and `pnpm build` for local checks. The build ignores TypeScript errors, so type-check independently.

### Invariants and non-negotiable implementation rules

1. **Keep the export browser-local.** Do not transmit ZIP bytes or parsed export contents to a server, log them, or persist them unless an explicitly approved design changes this privacy model.
2. **Preserve bounded processing.** Respect per-file and total uncompressed-byte limits in `lib/export/zip-processing.ts`; do not replace streaming extraction with whole-archive decompression.
3. **Preserve path safety.** Unsafe, invalid, or duplicate paths must not be extracted as if safe. Update tests if path policy changes.
4. **Preserve cancellation and stale-run protection.** A cancelled, replaced, reset, disposed, or stale run must not publish a report or overwrite current state.
5. **Keep report types consistent.** `lib/insights/types.ts` is the canonical `InsightReport` contract. Update builders, consumers, and relevant tests when changing it.
6. **Test behavior changes.** ZIP, normalization, report-builder, upload-controller, and user-visible rendering changes should have focused regression tests in their existing test areas.
7. **Do not assume `ApiResponse` or an API layer exists.** There are no API routes or shared API response wrapper in the current repository. If adding a server endpoint, first establish its design and security/privacy requirements; do not copy conventions from unrelated frameworks.
8. **Do not edit generated output.** See [Generated and auto-managed files](#generated-and-auto-managed-files).
9. **Do not trust build success as a type check.** `next.config.mjs` sets `typescript.ignoreBuildErrors: true`; run `pnpm exec tsc --noEmit`.
10. **Treat missing policies as missing.** Branching, commit format, releases, CI, deployment, and review enforcement are not specified; do not claim a convention is mandatory without maintainer confirmation.

### Where to change what

| Task | Primary paths to update |
|---|---|
| Change upload selection/state transitions | `components/home/upload-controller.ts`, `components/home/use-upload-flow.ts`, `components/home/upload-zone.tsx`; test `components/home/__tests__/upload-controller.test.ts` |
| Change ZIP index/metadata inspection | `lib/export/inspect-zip.ts`; test `lib/export/__tests__/inspect-zip.test.ts` |
| Change ZIP entry filtering, extraction, or JSON validation | `lib/export/zip-processing.ts`; use `lib/export/__tests__/zip-fixtures.ts` and test `lib/export/__tests__/zip-processing.test.ts` |
| Change export orchestration/error/progress | `lib/process-export.ts`; test `lib/__tests__/process-export.test.ts` |
| Add or change export normalization | `lib/insights/normalize/*`; update `lib/insights/__tests__/normalize.test.ts` and path tests as needed |
| Change report calculations or fields | `lib/insights/build-report.ts`, `relationships.ts`, `availability.ts`, `types.ts`; update `lib/insights/__tests__/build-report.test.ts` and affected consumers |
| Change deterministic demo data | `lib/sample/sample-report.ts`, `lib/insights/sample.ts`; update affected report tests |
| Change report presentation | `components/report/*` and, for `/results`, `components/results/*`; add/update component tests |
| Add a page route | `app/<route>/page.tsx`; reuse existing report/domain components and verify context behavior on direct navigation |
| Add a new API endpoint | No existing API convention. **First:** agree on endpoint architecture/auth/privacy; then place the route in the agreed Next.js route-handler location, define typed request/response/error contracts, and add tests. Document the decision here. |
| Add a persisted field/database schema | No database or migrations exist. **First:** obtain an explicit persistence/product design; do not create migrations or imply a schema exists. |
| Add a background job | No job system exists. **First:** agree on whether work remains browser-local and select/document an execution model before implementation. |
| Add a UI primitive | `components/ui/`; follow `components.json`, current Tailwind v4 usage, and local component patterns |
| Change theme/site metadata | `app/globals.css`, `app/layout.tsx`, `components/home/theme-toggle.tsx`, or `lib/site.ts` as appropriate |

### Glossary

| Term | Meaning in this project |
|---|---|
| Export | A ZIP archive downloaded by a user from Instagram containing account data |
| ZIP inspection | Reading archive directory metadata to summarize entries without yet building the report |
| Extraction | Reading selected supported JSON entry contents from the ZIP |
| Normalization | Mapping export-specific paths and varying record formats into stable internal records |
| `InsightReport` | Canonical typed report consumed by the report UI |
| Availability | State describing whether a report section has usable, incomplete, empty, absent, or unsupported data |
| Sample report | Deterministic demonstration data; not derived from the selected export |
| Current run | The active inspection or processing operation identified by the upload controller; older runs are stale |

For additional terms, see the [project glossary](#11-glossary).

### Generated and auto-managed files

| Path / content | Rule |
|---|---|
| `.next/` | Next.js build/dev output; generated, not source |
| `node_modules/` | Package-manager-installed dependencies; do not edit as application source |
| `next-env.d.ts` and generated Next type output | Framework-managed TypeScript declarations; do not hand-edit unless Next.js documentation specifically directs it |
| Generated block in `AGENTS.md` | `next dev` may recreate the Next.js agent-instruction block. Preserve it; do not remove it merely to clean a diff. |
| `pnpm-lock.yaml` | Not disposable generated output: it is the committed dependency lockfile. Update it intentionally through pnpm when dependencies change. |

### Known gotchas and footguns

- `docs/PROJECT-HANDOFF.md` and `docs/ZIP-UPLOAD-FLOW.md` contain older statements that ZIP processing is not implemented. Current source includes `lib/export/zip-processing.ts`, `lib/process-export.ts`, and a processing controller path. Update those docs rather than copying the obsolete claim.
- The upload controller's input ceiling is 500 GiB, while extracted JSON limits are 64 MiB per file and 512 MiB total by default. These limits apply to different representations; do not conflate compressed archive size and expanded JSON bytes.
- The report is in-memory only. A route may render without report data after reload or direct navigation; do not silently substitute sample data for a user's missing report.
- `components/home/upload-zone.tsx` separately offers a sample report. Sample metrics/usernames are fictional and must not be presented as computed from the selected archive.
- `app/layout.tsx` conditionally renders Vercel Analytics in production, while older privacy text may say analytics are absent. Resolve the product/privacy statement against the actual deployment and policy before changing either.
- `lib/site.ts` and rendered privacy/contact content have previously been reported as inconsistent. Verify current source before editing contact details.
- `next.config.mjs` ignores build-time TypeScript errors; a green build is not sufficient validation.
- `app/results/page.tsx` and `components/results/` exist alongside dashboard and Wrapped routes. Check current route wiring before assuming all three consume identical report state.

## 10. Troubleshooting & FAQ

| Problem | Cause / fix |
|---|---|
| Export selection says it is not a ZIP | The controller checks the filename extension (`.zip`), which is not a full integrity guarantee. Select the original ZIP export and run inspection; malformed archives should surface as an inspection/processing error. |
| Selected export has no usable report data | Export version/content may not contain supported files, or relevant entries may be skipped/failed. Review the inspection summary and warnings; do not assume all Instagram export formats are supported. |
| Processing fails on a large JSON file | Default extraction bounds are 64 MiB for one uncompressed JSON entry and 512 MiB total. This is separate from the upload-controller compressed-file ceiling. |
| Processing stops after cancel or file replacement | Cancellation is expected; the controller aborts the active run and returns to a stable state. Start again with the selected file. |
| Report disappears after reload | Context is not durable storage. Reprocess the ZIP or open the sample report. |
| Directly opening `/wrapped` or `/dashboard` shows no report | Those views need report context from a current session. Navigate through upload/sample flow; deep-link persistence is not implemented. |
| A code change builds despite TypeScript errors | Run `pnpm exec tsc --noEmit`; build config ignores type errors. |
| Contributor cannot find lint/format command | No lint/format script/config is tracked. Follow surrounding style and run tests, typecheck, and build. |
| Browser appears to upload the export | The application flow is designed for browser-local selection and processing. Verify the network panel and code before making a privacy claim; do not introduce a network transfer without approval. |

### FAQ

**Does this app log into Instagram or use the Instagram API?**  
No Instagram API integration or account authentication is present. The intended input is a user-selected export ZIP.

**Is the ZIP sent to a server?**  
The current processing pipeline is implemented in browser-side upload UI and local ZIP-processing modules. It does not define an application upload endpoint. Re-check actual code/network behavior before changing this guarantee.

**Does choosing “sample” analyze my selected export?**  
No. The sample flow calls the deterministic sample-report builder; its data is demonstration content.

**Can a user refresh or bookmark a report?**  
Not reliably. The current report is held in memory and is not persisted.

**Is there an API, database, account system, or server-side job queue?**  
No application API, database, authentication, or job system is configured.

**What checks should a contributor run?**  
Run `pnpm test`, `pnpm exec tsc --noEmit`, and `pnpm build`. There is no configured lint/format command.

**Where should bugs or feature requests go?**  
The repository does not currently contain issue templates or a support-channel guide. Use the project's GitHub issue tracker and avoid attaching sensitive real exports; maintainers should add canonical templates and channels.

## 11. Glossary

| Term | Definition |
|---|---|
| App Router | Next.js filesystem-based route system used under `app/` |
| Availability | Domain status for whether a report section can be rendered meaningfully; see `lib/insights/availability.ts` |
| Central directory | ZIP metadata index used to enumerate entries without extracting every file |
| DEFLATE | ZIP compression method supported by the JSON extraction pipeline |
| Export root | Folder within an archive used to identify an Instagram export's logical root |
| `fflate` | JavaScript library used for streaming DEFLATE decompression |
| Insight | A computed or summarized metric/relationship presented by the report |
| `InsightReport` | Canonical TypeScript report contract in `lib/insights/types.ts` |
| Local processing | Processing selected file data in the browser rather than sending it to an application server |
| Normalizer | Code that maps export-specific file paths/records into stable application data |
| Report provider | React context that exposes the current in-memory report to UI components |
| Sample report | Deterministic fictional report generated for preview; not sourced from the selected ZIP |
| Stale run | An asynchronous upload/processing run invalidated by a later selection, cancellation, reset, or disposal |
| Streaming extraction | Incrementally reading/decompressing selected ZIP entries instead of materializing the entire archive |
| Upload controller | Framework-independent state machine in `components/home/upload-controller.ts` |
| Wrapped | Full-screen story-style report presentation |

## 12. Changelog & Roadmap

### Changelog

No `CHANGELOG.md` is present in the tracked repository.

**TODO:** Decide whether releases should use a changelog and select a format (for example, Keep a Changelog) before adding release instructions. If adopted, link it here and state who updates it and when. Do not treat this workflow document as a release history.

### Roadmap and open design decisions

`docs/PLAN.md` exists, but this repository does not establish a canonical public roadmap, owners, milestones, or delivery dates. The project already contains ZIP extraction, normalization, report-building, and report views; do not repeat older handoff statements that these are wholly unimplemented.

Items that need maintainer confirmation before being presented as committed roadmap work:

- Supported Instagram export versions and compatibility policy.
- Which report metrics/categories are in scope and how they are defined.
- Whether report state should survive refresh/navigation, and under what privacy model.
- Resolution of privacy/analytics copy versus production analytics integration.
- Supported Node.js version, CI provider/required checks, and deployment environments.
- Contribution, branch, commit, versioning, and release policies.
- Whether `/results`, `/dashboard`, and `/wrapped` are all maintained product routes or contain overlapping/legacy UI.

**TODO:** Convert approved decisions into a maintained roadmap with owners/status and link it here. Until that exists, these are open questions, not promised features.
