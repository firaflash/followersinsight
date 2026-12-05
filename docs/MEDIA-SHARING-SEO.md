# Media, slide sharing and SEO

How the profile photo, own-story gallery, Wrapped slide images and search metadata work. Everything
here runs in the browser; nothing is uploaded.

## Pipeline

```
Instagram ZIP
 → inspectZip                         central directory only (preview)
 → processExportWithMedia
     extractZipJson ──► normalizeFile             (unchanged JSON → report path)
                    └─► collectMediaManifest      uri + timestamp only, from:
                          personal_information.json  media_map_data["Profile Photo"]
                          your_instagram_activity/media/profile_photos.json  ig_profile_picture[]
                          your_instagram_activity/media/stories.json         ig_stories[]
     buildInsightReport                           (unchanged; InsightReport has no media)
     extractReportMedia
       indexZipMedia     central directory → only the referenced profile photo + media/stories/*/*
       readZipMedia      decompresses the profile photo (≤ 8 MiB, JPEG/PNG by signature)
       planStories       stories.json dates + files actually present, newest month first
 → UploadController (discards media of a cancelled/replaced run)
 → ReportProvider { report, media }   media is disposed when replaced or on "Start over"
 → Dashboard: ProfileAvatar, StoriesPreview, StoryGallery (+ lightbox)
```

`processExport()` keeps its old signature and behaviour (no media work).

## Media rules

- **Profile photo:** the photo `personal_information.json` names, else the newest dated entry of
  `profile_photos.json`. Several undated history entries, or a tie, are treated as ambiguous and
  none is shown. `media/other/` is never searched without a reference, so an unrelated image is
  never displayed. If a file fails the JPEG/PNG signature check the next reference is tried; if the
  browser can't decode it, the avatar falls back to initials.
- **Stories:** only files directly in `media/stories/<folder>/`. Month comes from a `YYYYMM` folder,
  else the `stories.json` timestamp (UTC), else "Undated". Files missing from `stories.json` are
  still shown, since the folder only holds the owner's own stories. Videos (`.mp4/.mov/.m4v/.webm`)
  and other formats (HEIC, WebP…) are counted but never read. Story *views and reactions* are
  separate: they come from `story_interactions/` and stay counts only.
- **Safety:** the ZIP path policy, export-root detection and verified reader (local header, sizes,
  CRC-32) are shared with the JSON extractor. Duplicate paths are rejected outright; encrypted,
  unsupported-compression and empty entries are skipped. Story images are capped at 32 MiB each
  and the gallery lists at most 5,000.
- **Memory:** story images are decompressed lazily, when a thumbnail is near the viewport, at most
  3 at a time and de-duplicated, with a 48-image / 96 MiB LRU of Blobs. Thumbnails out of view
  revoke their object URL. Only URL strings are kept in React state. `ReportMedia.dispose()` aborts
  pending reads and drops the File, the cache and the profile photo. Nothing goes to localStorage.

## Wrapped slide sharing

Each `StoryCardDef` carries a `share: SlideShare` spec, built in `story-cards.tsx` from the same
values as the slide body. `lib/share/render-slide-card.ts` draws it on a canvas at 1080×1920 or
1080×1080 in the deck's palette, tone gradient, ghost slide number and the app's web fonts (read
from the Tailwind font utilities and loaded before drawing). Content that doesn't fit is scaled as
a whole, never clipped. Navigation, progress bars and buttons are not drawn.

This is a **re-render of the slide's content, not a DOM screenshot**: a DOM rasterizer would need
a new dependency or a fragile SVG `foreignObject` approach (web fonts, `color-mix()`), and its
output would depend on the viewer's screen size.

Both the dashboard and Wrapped use `ShareImageDialog` (`components/report/share-dialog.tsx`) and
`lib/share/share-image.ts`: preview = the exact exported PNG, Story (9:16), Square, Copy (falls
back to download), Share… (Web Share with files; falls back to download; dismissing is not an
error). Images are rendered when the dialog opens, so Share runs within the click's user
activation. While open, the Wrapped deck is paused, ignores keys and taps, and restores its play
state on close.

## SEO and indexing

- Brand: **FollowersInsight**; constants in `lib/site.ts` (title, tagline, description).
- `metadataBase` comes from `NEXT_PUBLIC_SITE_URL`, then Vercel's `VERCEL_PROJECT_PRODUCTION_URL`,
  then `http://localhost:3000`. **Set `NEXT_PUBLIC_SITE_URL` in production**, or canonical,
  Open Graph, sitemap and robots URLs point at the fallback.
- Public and indexable: `/` (canonical `/`), `/privacy`, `/terms`, all listed in `app/sitemap.ts`.
- Personal and noindex: `/dashboard`, `/wrapped`, `/results` set `robots: noindex, nofollow` and
  get `X-Robots-Tag: noindex, nofollow, noimageindex` (`next.config.mjs`). They are not disallowed
  in `robots.txt`, because crawlers must be able to fetch a page to see its noindex.
- `app/opengraph-image.tsx` (static 1200×630 card), `app/manifest.ts`.

## Tests

- `lib/share/__tests__/` covers every slide at both sizes, slide-specific content (messages,
  stories, …), in-bounds layout, the dashboard card, and download / copy / share fallbacks and
  canvas cleanup.
- `lib/media/__tests__/` covers manifest parsing, profile selection (missing, invalid, multiple,
  ambiguous, fallback), story planning (nested months, empty, unsupported, oversized, unsafe or
  duplicate paths, missing files), lazy loading, cancellation, dispose, "never reads unrelated
  media", and pipeline parity with `processExport`.
- `components/home/__tests__/upload-controller.test.ts` checks that cancelled runs' results are
  discarded.
- `components/report/__tests__/render-smoke.test.tsx` covers the Content gallery, initials fallback,
  and the sample and failed states.
- `app/__tests__/seo.test.ts` covers metadata, noindex pages and headers, robots, sitemap and the
  site URL.
