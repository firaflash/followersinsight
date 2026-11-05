# FollowersInsight: Project Handoff

This document is a technical map of the repository as it currently exists. It is intended to let another agent start work without reconstructing the project from scratch.

## What this project is

FollowersInsight is presented as a privacy-focused Instagram export viewer. The intended user flow is:

1. The user downloads an Instagram data export.
2. The user drops or selects the export ZIP.
3. The app processes the export locally in the browser.
4. The app displays follower/following insights in a “Wrapped”-style dashboard.

**Important current-state distinction:** the repository now implements a polished landing page, a complete sample-report experience, an in-memory report contract, a dashboard, and a Wrapped/story view. It still does not open ZIP files, parse Instagram JSON, calculate insights from user exports, or render a user-specific report.

## Technology and entry points

- Next.js App Router
- React 19
- TypeScript
- Tailwind CSS v4
- pnpm
- shadcn-style UI conventions

Main routes:

- `app/page.tsx` — home/marketing page
- `app/privacy/page.tsx` — privacy policy
- `app/terms/page.tsx` — terms page
- `app/layout.tsx` — root layout, metadata, theme initialization, global providers

The application has no API routes, server actions, middleware, database, authentication, or external data service.

## Repository structure

### Application

- `app/layout.tsx`
  - Defines global metadata and viewport settings.
  - Imports `app/globals.css`.
  - Initializes the theme from `localStorage.theme` or the system color-scheme preference.
  - Renders Vercel Analytics when `NODE_ENV === "production"`.
- `app/page.tsx`
  - Composes the home page.
  - Includes the upload area and marketing content such as preview cards, FAQ, About, Contact, CTA, and footer.
- `app/privacy/page.tsx`
  - Static privacy page.
- `app/terms/page.tsx`
  - Static terms page.
- `app/dashboard/page.tsx`
  - Route entry point for the report dashboard.
- `app/wrapped/page.tsx`
  - Route entry point for the full-screen Wrapped/story experience.
- `app/globals.css`
  - Global CSS variables, light/dark theme values, and Instagram gradient styling.
  - Dark mode is driven by `[data-theme="dark"]`.

### Home components

- `components/home/navbar.tsx`
  - Sticky responsive navigation.
  - Mobile menu with Escape-key handling.
  - Theme toggle and GitHub link.
- `components/home/upload-zone.tsx`
  - Client-side drag/drop and file-picker UI.
  - Presents idle, selected, unsupported, and error states.
  - Delegates upload state and validation to `useUploadFlow`.
- `components/home/use-upload-flow.ts`
  - Owns upload selection state.
  - Validates the filename extension and size.
  - Does not process a file; starting a selected ZIP moves to an explicit unsupported state.
- `components/report/report-provider.tsx`
  - Client-side React context holding the current `InsightReport`.
  - The report is lost on reload or direct navigation because it is not persisted.
- `components/report/dashboard.tsx`
  - Main report dashboard with Overview, Social circle, Engagement, Conversations, Content, and About sections.
  - Supports hash navigation, start-over behavior, unavailable states, and share actions.
- `components/report/wrapped-view.tsx`
  - Full-screen Wrapped/story presentation for the current report.
- `components/report/`
  - Supporting report UI: charts, stat tiles, social lists, conversation tables, story cards/viewer, navigation, empty states, sample banner, and share controls.
- `components/home/features-section.tsx`
  - Feature/benefit marketing section.
- `components/home/how-section.tsx`
  - Explains the intended workflow.
- `components/home/privacy-section.tsx`
  - Privacy-focused marketing section.
- `components/home/sample-report.tsx`
  - Static “Your year in numbers” preview card shown beside the hero.
  - Its chart and metrics are hard-coded sample values, not parsed user data.
- `components/home/theme-toggle.tsx`
  - Toggles and persists the theme setting.
- `components/ui/button.tsx`
  - Shared button component using the project’s class-variant utilities.
- `components/brand/logo.tsx`
  - Defines the SVG logo mark and reusable `Wordmark`.

### Shared code and configuration

- `lib/site.ts`
  - Site constants such as the GitHub URL and contact email.
  - Contains a TODO indicating values may need replacement before launch.
- `lib/utils.ts`
  - Shared class-name merging helper.
- `lib/insights/types.ts`
  - Canonical `InsightReport` contract consumed by report pages.
  - Defines social, engagement, conversation, content, milestones, availability, and metadata types.
- `lib/insights/availability.ts`
  - Helpers for available, incomplete, empty, absent, and unsupported sections.
- `lib/insights/relationships.ts`
  - Relationship derivation helpers for followers/following lists.
- `lib/insights/format.ts`
  - Shared date, number, month, weekday, and hour formatting helpers.
- `lib/sample/sample-report.ts`
  - Builds deterministic fake data for the sample experience.
  - Usernames and metrics are invented and are not read from a file.
- `lib/share/render-share-card.ts`
  - Client-side share-card rendering support.
- `components.json`
  - shadcn component configuration.
- `next.config.mjs`
  - Disables Next image optimization.
  - Ignores TypeScript build errors. This is a significant caveat: a successful production build does not prove type correctness.
- `tsconfig.json`
  - Strict TypeScript configuration.
  - Uses the `@/*` path alias.
- `postcss.config.mjs`
  - PostCSS/Tailwind setup.
- `package.json`
  - Scripts and dependencies.
- `public/`
  - Static assets, mostly placeholders/icons.

## Current runtime flow

### Landing page and real-file path

1. `app/page.tsx` renders the landing page, static `SampleReport`, and `UploadZone`.
2. The user selects or drops a file.
3. `useUploadFlow.selectFile()` checks:
   - The filename ends with `.zip`.
   - The file is no larger than 500 MB.
4. `useUploadFlow.start()` does not start processing. It changes the UI to `unsupported`.
5. The UI explicitly says ZIP analysis is not implemented and confirms that the file was not analyzed.

No file contents are read. There is no ZIP integrity check, archive extraction, JSON parsing, schema validation, or export-derived insight calculation.

### Sample-report path

1. The user clicks “Try sample data.”
2. `UploadZone` calls `buildSampleReport()` from `lib/sample/sample-report.ts`.
3. The resulting `InsightReport` is stored in `ReportProvider` context.
4. The app navigates to `/wrapped`.
5. `/wrapped` renders `WrappedView` and `StoryViewer`.
6. `/dashboard` renders the full report dashboard using the same context object.
7. `SampleDataBanner` marks the report as invented sample data.

The sample report exercises social relationships, engagement, conversations, content metrics, milestones, availability states, and data-quality notes. It is not persisted and disappears on reload or direct navigation to `/dashboard` or `/wrapped`.

## Data, privacy, and persistence

There is now an application-level report model, but there is still no server or persistence layer.

- `InsightReport` in `lib/insights/types.ts` is the canonical data model for report pages.
- The current report is held only in React context by `ReportProvider`.
- Selected files exist only in React state while the page is open.
- The only browser persistence is the theme preference in `localStorage`.
- There are no `fetch` calls, Axios calls, filesystem operations, upload endpoints, database clients, or authentication providers.
- The intended privacy model is browser-only processing. Any future implementation must preserve that guarantee unless the product requirements explicitly change.

### Existing inconsistencies to resolve

- `app/layout.tsx` includes Vercel Analytics in production, while the privacy page says analytics/cookies are absent at launch.
- `lib/site.ts` uses `flexflash09@gmail.com`, while some rendered page/privacy content uses `hello@example.com`.
- The UI and copy imply local ZIP/JSON processing, but the code does not perform it yet.

These are not merely documentation details: they affect the privacy promise and should be resolved before launch.

## Validation and input limitations

Current validation is intentionally minimal and is implemented in `components/home/use-upload-flow.ts`:

- Extension check only: `.zip`
- Maximum size: 500 MB

The hero FAQ currently says that JSON is the required format, while the actual picker accepts a ZIP export (`.zip`, `application/zip`). The intended contract appears to be a ZIP containing JSON files; keep the copy and validation aligned when real parsing is implemented.

It does not currently validate:

- MIME type
- ZIP integrity
- Archive path safety
- Expected Instagram export filenames
- JSON syntax
- JSON schema/version
- Missing or malformed records
- Duplicate records
- Unexpectedly large decompressed content

If archive parsing is added, keep parsing client-side, validate defensively, and surface explicit user-facing errors instead of treating malformed input as successful processing.

## Commands

From the repository root:

```bash
pnpm dev
pnpm build
pnpm start
```

`package.json` currently does not define a test, lint, or type-check script. There are no test/spec files or test runner configuration in the repository.

Because `next.config.mjs` ignores TypeScript build errors, agents making TypeScript changes should run an explicit type check if the project dependencies support it, rather than relying only on `pnpm build`.

## Configuration and deployment

- No `.env` files or environment variable references are currently tracked.
- No Dockerfile, CI workflow, or deployment manifest is tracked.
- The app appears compatible with a standard Next.js/Vercel deployment.
- Production-only Vercel Analytics is the only currently visible production integration.

Do not add secrets to the repository. If future integrations require configuration, document variable names and provide safe example values separately.

## Recommended implementation direction

The next major feature is the real export parser. It should produce the existing `InsightReport` contract rather than coupling parsing directly to report components:

1. **File acquisition**
   - Keep drag/drop and file-picker behavior in `UploadZone`.
   - Replace the unsupported state with a processing layer.
2. **Archive reading**
   - Add a browser-compatible ZIP reader.
   - Enforce both compressed-size and decompressed-size limits.
   - Reject unsafe or unexpected paths.
3. **Export parsing**
   - Locate supported Instagram JSON files.
   - Parse and validate each file with typed guards.
   - Handle missing files and format variations explicitly.
4. **Insight calculation**
   - Normalize followers/following records.
   - Derive the initial useful metrics, such as followers, following, mutuals, and accounts not following back.
   - Keep pure calculations separate from UI components so they can be tested.
5. **Report construction**
   - Map parser output into `InsightReport` from `lib/insights/types.ts`.
   - Set section availability accurately to `available`, `incomplete`, `empty`, `absent`, or `unsupported`.
   - Populate `notes` for partial date ranges, missing files, and incomplete lists.
6. **Results route/state**
   - Reuse `ReportProvider` and replace its sample report with the parsed report.
   - Keep export data browser-only and decide whether reload persistence is needed.
7. **Dashboard**
   - Replace the unsupported upload state with a real transition to `/wrapped` or `/dashboard`.
   - Preserve loading, malformed-export, unsupported-format, and cancellation states.
8. **Tests**
   - Add focused fixtures for valid exports, missing files, malformed JSON, format variations, and large/unsafe archives.
   - Add unit tests for pure insight calculations.

Before implementing, inspect current Instagram export formats and choose a supported format/version policy. Do not assume one fixed filename or JSON shape without guards.

## Conventions and cautions for future agents

- Follow the existing `@/*` import alias and Tailwind utility style.
- Reuse `lib/utils.ts` and existing UI patterns instead of duplicating class-merging logic.
- Keep client-only APIs (`window`, `localStorage`, `File`, ZIP readers) out of server-rendered code unless guarded in a client component.
- Preserve the existing responsive and theme behavior.
- Keep changes surgical; the current codebase is a client-side report UI prototype with sample data, not a completed export-processing application.
- Check the privacy/terms copy whenever adding telemetry, uploads, persistence, or third-party services.
- Do not treat a successful `pnpm build` as a complete correctness check while TypeScript errors are ignored.

## Current repository status summary

As of commit `3efc82b` (`Newfeatures with the listing and every thing`), the working tree is clean and the project is now a report UI prototype with sample data:

- The landing page has been visually refreshed with Bricolage Grotesque, Hanken Grotesk, and JetBrains Mono fonts.
- A reusable orange/cream/dark `LogoMark` and `Wordmark` are used in the navbar and footer.
- The hero now includes a static `SampleReport` card with animated sample chart bars and sample metrics.
- Responsive navigation, theme switching, legal pages, FAQ, contact links, and the redesigned upload UI exist.
- `InsightReport` types, availability helpers, relationship derivation, formatting helpers, and deterministic sample data exist.
- `/wrapped` and `/dashboard` provide working sample-data report experiences with charts, lists, tables, empty states, metadata, and sharing controls.
- “Try sample data” is wired end-to-end through the in-memory report context.
- Real ZIP processing remains explicitly unsupported; upload analysis, archive parsing, Instagram JSON parsing, and export-derived calculations are not implemented.
- Automated tests are not implemented.
- `docs/PLAN.md`, `AGENTS.md`, `CONTRIBUTING.md`, and `DESIGN.md` remain documentation placeholders; this file is the consolidated technical handoff.
