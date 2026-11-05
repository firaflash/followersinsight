# FollowersInsight: Project Handoff

This document is a technical map of the repository as it currently exists. It is intended to let another agent start work without reconstructing the project from scratch.

## What this project is

FollowersInsight is presented as a privacy-focused Instagram export viewer. The intended user flow is:

1. The user downloads an Instagram data export.
2. The user drops or selects the export ZIP.
3. The app processes the export locally in the browser.
4. The app displays follower/following insights in a “Wrapped”-style dashboard.

**Important current-state distinction:** the repository currently implements a polished landing page, a sample report preview, and a simulated upload/progress experience only. It does not yet open ZIP files, parse Instagram JSON, calculate insights, or render a user-specific results dashboard.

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
  - Presents idle, selected, processing, success, and error states.
  - Delegates upload state and validation to `useUploadFlow`.
- `components/home/use-upload-flow.ts`
  - Owns the upload/progress state.
  - Validates the filename extension and size.
  - Simulates progress with a timer; it does not process a file.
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

1. `app/page.tsx` renders the landing page, `UploadZone`, and the static `SampleReport`.
2. The user selects or drops a file.
3. `useUploadFlow.selectFile()` checks:
   - The filename ends with `.zip`.
   - The file is no larger than 500 MB.
4. `useUploadFlow.start()` sets initial progress to 8 and starts a timer.
5. The timer increases progress by 7 every 260 ms until it reaches 100.
6. The flow changes to `success`.
7. No file contents are read. No ZIP integrity check, archive extraction, JSON parsing, schema validation, or insight calculation occurs.

The “Try with sample data” action invokes the same simulated flow without supplying a file. The success-state “View my Wrapped” button currently has no implemented results experience. `SampleReport` is only a visual preview and is not connected to either action.

## Data, privacy, and persistence

There is currently no application data model or persistence layer.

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

The next major feature should be implemented as a clear pipeline rather than embedded in the upload component:

1. **File acquisition**
   - Keep drag/drop and file-picker behavior in `UploadZone`.
   - Pass a selected `File` into a processing layer.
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
5. **Results route/state**
   - Decide whether results are kept in memory, encoded into a client-side route, or stored in a short-lived client state store.
   - Avoid sending export data to a server.
6. **Dashboard**
   - Replace the simulated success state with a real transition to results.
   - Preserve loading, malformed-export, unsupported-format, and cancellation states.
7. **Tests**
   - Add focused fixtures for valid exports, missing files, malformed JSON, format variations, and large/unsafe archives.
   - Add unit tests for pure insight calculations.

Before implementing, inspect current Instagram export formats and choose a supported format/version policy. Do not assume one fixed filename or JSON shape without guards.

## Conventions and cautions for future agents

- Follow the existing `@/*` import alias and Tailwind utility style.
- Reuse `lib/utils.ts` and existing UI patterns instead of duplicating class-merging logic.
- Keep client-only APIs (`window`, `localStorage`, `File`, ZIP readers) out of server-rendered code unless guarded in a client component.
- Preserve the existing responsive and theme behavior.
- Keep changes surgical; the current codebase is mostly a static frontend shell.
- Check the privacy/terms copy whenever adding telemetry, uploads, persistence, or third-party services.
- Do not treat a successful `pnpm build` as a complete correctness check while TypeScript errors are ignored.

## Current repository status summary

As of commit `927b0a7` (`Warning fix on the components`), the working tree is clean and the project is an early frontend/prototype stage:

- The landing page has been visually refreshed with Bricolage Grotesque, Hanken Grotesk, and JetBrains Mono fonts.
- A reusable orange/cream/dark `LogoMark` and `Wordmark` are used in the navbar and footer.
- The hero now includes a static `SampleReport` card with animated sample chart bars and sample metrics.
- Responsive navigation, theme switching, legal pages, FAQ, contact links, and the redesigned upload UI exist.
- Upload processing, “Try with sample data,” and “View my Wrapped” remain simulated or unimplemented.
- Core archive parsing, insight calculations, results/dashboard UI, and automated tests are not implemented.
- `docs/PLAN.md`, `AGENTS.md`, `CONTRIBUTING.md`, and `DESIGN.md` remain documentation placeholders; this file is the consolidated technical handoff.
