// Profile photo and own-story extraction: manifest parsing, selection, targeted reads, lazy story
// loading, cancellation and cleanup. Runs on real in-memory ZIP archives.
import { describe, expect, it } from 'vitest'
import { strToU8 } from 'fflate'
import { readZipDirectory } from '../../export/inspect-zip'
import { indexZipMedia, MediaReadError, readZipMedia, sniffImageFormat } from '../../export/zip-media'
import { buildZip, toBlob } from '../../export/__tests__/zip-fixtures'
import { processExport, processExportWithMedia } from '../../process-export'
import {
  collectMediaManifest,
  createMediaManifest,
  isStoryMediaPath,
  normalizeMediaUri,
  profilePhotoCandidates,
  storyFolderMonth,
  type MediaManifest,
} from '../manifest'
import { extractReportMedia } from '../report-media'
import {
  bytesOf,
  exportZip,
  followersFile,
  jpeg,
  personalInfo,
  png,
  profilePhotos,
  RecordingBlob,
  ROOT,
  storiesFile,
  T,
} from './media-fixtures'

const NOW = Date.UTC(2026, 11, 5)
const PERSONAL = 'personal_information/personal_information/personal_information.json'
const PROFILE_PHOTOS = 'your_instagram_activity/media/profile_photos.json'
const STORIES = 'your_instagram_activity/media/stories.json'
const FOLLOWERS = 'connections/followers_and_following/followers_1.json'

/** Collects a manifest from the JSON entries of an export map (as the pipeline would). */
function manifestOf(files: Record<string, unknown>): MediaManifest {
  const manifest = createMediaManifest()
  for (const [path, value] of Object.entries(files)) {
    if (!(value instanceof Uint8Array)) collectMediaManifest(manifest, `${ROOT}/${path}`, value, NOW)
  }
  return manifest
}

async function mediaOf(files: Record<string, unknown>, signal?: AbortSignal) {
  return extractReportMedia(exportZip(files), manifestOf(files), signal)
}

const text = async (blob: Blob | null) => (blob ? new TextDecoder().decode((await bytesOf(blob)).slice(4)) : null)

describe('media manifest', () => {
  it('accepts only safe export-relative media paths', () => {
    expect(normalizeMediaUri('media/other/1.jpg')).toBe('media/other/1.jpg')
    expect(normalizeMediaUri('Media\\Stories\\202610\\A.JPG')).toBe('media/stories/202610/a.jpg')
    for (const bad of ['../media/x.jpg', '/media/x.jpg', 'C:media/x.jpg', 'https://cdn.example/x.jpg', 'photos/x.jpg', '', 42, null]) {
      expect(normalizeMediaUri(bad), String(bad)).toBeNull()
    }
  })

  it('reads story month folders and recognizes only files directly in them', () => {
    expect(storyFolderMonth('media/stories/202610/1.jpg')).toBe('2026-10')
    expect(storyFolderMonth('media/stories/202613/1.jpg')).toBeNull()
    expect(storyFolderMonth('media/stories/misc/1.jpg')).toBeNull()
    expect(isStoryMediaPath('media/stories/202610/1.jpg')).toBe(true)
    expect(isStoryMediaPath('media/stories/1.jpg')).toBe(true)
    expect(isStoryMediaPath('media/stories/a/b/1.jpg')).toBe(false)
    expect(isStoryMediaPath('media/posts/202610/1.jpg')).toBe(false)
  })

  it('keeps only uri and timestamp from stories.json, never EXIF or device ids', () => {
    const manifest = manifestOf({ [STORIES]: storiesFile({ uri: 'media/stories/202610/1.jpg', ts: T }, { uri: '../evil.jpg' }) })
    expect(manifest.stories).toEqual([{ path: 'media/stories/202610/1.jpg', takenAt: T * 1000 }])
    expect(manifest.invalidStoryReferences).toBe(1)
    expect(JSON.stringify(manifest)).not.toContain('PRIVATE-DEVICE-ID')
  })
})

describe('profile photo', () => {
  it('extracts the photo personal_information.json names, not other images in media/other', async () => {
    const media = await mediaOf({
      [PERSONAL]: personalInfo('media/other/180.jpg'),
      'media/other/170.jpg': jpeg('unrelated'),
      'media/other/180.jpg': jpeg('profile'),
    })
    expect(media.status).toBe('ready')
    expect(media.profilePhoto?.type).toBe('image/jpeg')
    expect(await text(media.profilePhoto)).toBe('profile')
  })

  it('falls back to the newest profile_photos.json entry', async () => {
    const media = await mediaOf({
      [PERSONAL]: personalInfo(null),
      [PROFILE_PHOTOS]: profilePhotos({ uri: 'media/other/old.jpg', ts: T - 1000 }, { uri: 'media/other/new.png', ts: T }),
      'media/other/old.jpg': jpeg('old'),
      'media/other/new.png': png('new'),
    })
    expect(media.profilePhoto?.type).toBe('image/png')
  })

  it('chooses none of several history entries that cannot be ordered', () => {
    const manifest = manifestOf({ [PROFILE_PHOTOS]: profilePhotos({ uri: 'media/other/a.jpg' }, { uri: 'media/other/b.jpg' }) })
    expect(profilePhotoCandidates(manifest)).toEqual([])
    const tied = manifestOf({ [PROFILE_PHOTOS]: profilePhotos({ uri: 'media/other/a.jpg', ts: T }, { uri: 'media/other/b.jpg', ts: T }) })
    expect(profilePhotoCandidates(tied)).toEqual([])
    const single = manifestOf({ [PROFILE_PHOTOS]: profilePhotos({ uri: 'media/other/a.jpg' }) })
    expect(profilePhotoCandidates(single)).toEqual(['media/other/a.jpg'])
  })

  it('never guesses from media/other when the export names no profile photo', async () => {
    const media = await mediaOf({ [PERSONAL]: personalInfo(null), 'media/other/1.jpg': jpeg('maybe') })
    expect(media.profilePhoto).toBeNull()
  })

  it('returns no photo when the referenced file is missing', async () => {
    const media = await mediaOf({ [PERSONAL]: personalInfo('media/other/gone.jpg') })
    expect(media.profilePhoto).toBeNull()
  })

  it('rejects a referenced file that is not a JPEG or PNG, then tries the next reference', async () => {
    const invalidOnly = await mediaOf({ [PERSONAL]: personalInfo('media/other/a.jpg'), 'media/other/a.jpg': strToU8('<html>') })
    expect(invalidOnly.profilePhoto).toBeNull()

    const withFallback = await mediaOf({
      [PERSONAL]: personalInfo('media/other/a.jpg'),
      [PROFILE_PHOTOS]: profilePhotos({ uri: 'media/other/b.jpg', ts: T }),
      'media/other/a.jpg': strToU8('GIF89a not supported'),
      'media/other/b.jpg': jpeg('fallback'),
    })
    expect(await text(withFallback.profilePhoto)).toBe('fallback')
  })

  it('finds the photo at the archive root and under a wrapper folder', async () => {
    const files = { [PERSONAL]: personalInfo('media/other/1.jpg'), 'media/other/1.jpg': jpeg('p') }
    const unwrapped = await extractReportMedia(exportZip(files, { root: '' }), manifestOf(files))
    expect(unwrapped.profilePhoto).not.toBeNull()
  })

  it('rejects cancellation instead of returning partial media', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(mediaOf({ [PERSONAL]: personalInfo('media/other/1.jpg'), 'media/other/1.jpg': jpeg('p') }, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
  })

  it('releases the photo and the archive on dispose', async () => {
    const media = await mediaOf({
      [PERSONAL]: personalInfo('media/other/1.jpg'),
      'media/other/1.jpg': jpeg('p'),
      'media/stories/202610/1.jpg': jpeg('s'),
    })
    expect(media.profilePhoto).not.toBeNull()
    await media.loadStory('media/stories/202610/1.jpg')
    expect(media.cachedCount).toBe(1)
    media.dispose()
    expect(media.disposed).toBe(true)
    expect(media.profilePhoto).toBeNull()
    expect(media.cachedCount).toBe(0)
    await expect(media.loadStory('media/stories/202610/1.jpg')).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('own stories', () => {
  it('lists story photos newest first with their month and date, and loads them on demand', async () => {
    const files = {
      [STORIES]: storiesFile({ uri: 'media/stories/202610/a.jpg', ts: T }, { uri: 'media/stories/202610/b.jpg', ts: T + 3600 }),
      'media/stories/202610/a.jpg': jpeg('a'),
      'media/stories/202610/b.jpg': jpeg('b'),
    }
    const media = await mediaOf(files)
    const { items, listed, missing, videos } = media.stories
    expect(listed).toBe(true)
    expect(missing).toBe(0)
    expect(videos).toBe(0)
    expect(items.map((item) => [item.id, item.month, item.takenAt])).toEqual([
      ['media/stories/202610/b.jpg', '2026-10', (T + 3600) * 1000],
      ['media/stories/202610/a.jpg', '2026-10', T * 1000],
    ])
    // Nothing is decompressed until asked for
    expect(media.cachedCount).toBe(0)
    const blob = await media.loadStory(items[0].id)
    expect(blob.type).toBe('image/jpeg')
    expect(await text(blob)).toBe('b')
  })

  it('groups nested month folders newest first and keeps unlisted and undated files', async () => {
    const media = await mediaOf({
      [STORIES]: storiesFile({ uri: 'media/stories/202609/sep.jpg', ts: T }),
      'media/stories/202609/sep.jpg': jpeg('sep'),
      'media/stories/202610/oct.png': png('oct'), // not in stories.json: still the owner's story
      'media/stories/misc/undated.jpg': jpeg('undated'),
    })
    expect(media.stories.items.map((item) => [item.id, item.month])).toEqual([
      ['media/stories/202610/oct.png', '2026-10'],
      ['media/stories/202609/sep.jpg', '2026-09'],
      ['media/stories/misc/undated.jpg', null],
    ])
  })

  it('distinguishes an empty stories list from an export without stories', async () => {
    const empty = await mediaOf({ [STORIES]: storiesFile(), [FOLLOWERS]: followersFile() })
    expect(empty.stories).toMatchObject({ listed: true, items: [] })
    const none = await mediaOf({ [FOLLOWERS]: followersFile() })
    expect(none.stories).toMatchObject({ listed: false, items: [] })
    expect(none.status).toBe('none')
  })

  it('counts videos and unsupported formats without reading them', async () => {
    const files = {
      [STORIES]: storiesFile({ uri: 'media/stories/202610/v.mp4', ts: T }, { uri: 'media/stories/202610/gone.jpg', ts: T }),
      'media/stories/202610/v.mp4': new Uint8Array(64),
      'media/stories/202610/h.heic': new Uint8Array(64),
      'media/stories/202610/ok.jpg': jpeg('ok'),
    }
    const media = await mediaOf(files)
    expect(media.stories).toMatchObject({ videos: 1, unsupported: 1, missing: 1 })
    expect(media.stories.items.map((item) => item.id)).toEqual(['media/stories/202610/ok.jpg'])
  })

  it('rejects a story file that is not really an image, and remembers the failure', async () => {
    const media = await mediaOf({ 'media/stories/202610/fake.jpg': strToU8('not an image') })
    const id = 'media/stories/202610/fake.jpg'
    await expect(media.loadStory(id)).rejects.toMatchObject({ reason: 'unsupported-format' })
    await expect(media.loadStory(id)).rejects.toBeInstanceOf(MediaReadError)
  })

  it('refuses oversized media before decompressing it', async () => {
    const bytes = buildZip([
      { name: `${ROOT}/connections/followers_and_following/following.json`, data: '{}' },
      { name: `${ROOT}/media/stories/202610/big.jpg`, data: jpeg('x'), method: 0 },
    ])
    const file = toBlob(bytes)
    const index = await indexZipMedia(file, { include: isStoryMediaPath })
    const entry = index.entries.get('media/stories/202610/big.jpg')!
    await expect(readZipMedia(file, index, entry, { maxBytes: 4 })).rejects.toMatchObject({ reason: 'too-large' })
  })

  it('skips unsafe and duplicate story paths', async () => {
    const bytes = buildZip([
      { name: `${ROOT}/media/stories/202610/ok.jpg`, data: jpeg('ok') },
      { name: `${ROOT}/media/stories/202610/dup.jpg`, data: jpeg('one') },
      { name: `${ROOT}/media/stories/202610\\dup.jpg`, data: jpeg('two') },
      { name: `${ROOT}/media/stories/202610/../../../x.jpg`, data: jpeg('escape') },
      { name: `${ROOT}/connections/followers_and_following/followers_1.json`, data: JSON.stringify(followersFile()) },
    ])
    const media = await extractReportMedia(toBlob(bytes), createMediaManifest())
    expect(media.stories.items.map((item) => item.id)).toEqual(['media/stories/202610/ok.jpg'])
    expect(media.stories.invalid).toBe(1)
  })

  it('cancels a story read for one caller without affecting another', async () => {
    const media = await mediaOf({ 'media/stories/202610/a.jpg': jpeg('a'), 'media/stories/202610/b.jpg': jpeg('b') })
    const aborted = new AbortController()
    aborted.abort()
    await expect(media.loadStory('media/stories/202610/a.jpg', aborted.signal)).rejects.toMatchObject({ name: 'AbortError' })

    const first = new AbortController()
    const cancelled = media.loadStory('media/stories/202610/b.jpg', first.signal)
    const kept = media.loadStory('media/stories/202610/b.jpg')
    first.abort()
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' })
    expect(await text(await kept)).toBe('b')
  })

  it('decompresses each story once even when requested twice at the same time', async () => {
    const media = await mediaOf({ 'media/stories/202610/a.jpg': jpeg('a') })
    const [x, y] = await Promise.all([media.loadStory('media/stories/202610/a.jpg'), media.loadStory('media/stories/202610/a.jpg')])
    expect(x).toBe(y)
  })
})

describe('targeted reads', () => {
  it('never reads data of unrelated media such as message videos or posts', async () => {
    const files: Record<string, unknown> = {
      [PERSONAL]: personalInfo('media/other/1.jpg'),
      [FOLLOWERS]: followersFile(),
      'media/other/1.jpg': jpeg('profile'),
      'media/stories/202610/s.jpg': jpeg('story'),
      'media/posts/202610/post.jpg': jpeg('post'),
      'your_instagram_activity/messages/inbox/x_1/videos/v.mp4': new Uint8Array(4096),
    }
    const source = exportZip(files)
    const recording = new RecordingBlob([await source.arrayBuffer()])
    const directory = await readZipDirectory(source)
    const offsetOf = (suffix: string) => directory.entries.find((entry) => entry.name.endsWith(suffix))!.localOffset
    const unrelated = [offsetOf('post.jpg'), offsetOf('v.mp4'), offsetOf('s.jpg')]

    const media = await extractReportMedia(recording, manifestOf(files))
    expect(media.profilePhoto).not.toBeNull()
    // Only the profile photo was decompressed: no read starts at another media entry
    for (const offset of unrelated) expect(recording.reads.some(([start]) => start === offset)).toBe(false)

    await media.loadStory('media/stories/202610/s.jpg')
    expect(recording.reads.some(([start]) => start === offsetOf('s.jpg'))).toBe(true)
    expect(recording.reads.some(([start]) => start === offsetOf('post.jpg'))).toBe(false)
  })

  it('identifies images by signature', () => {
    expect(sniffImageFormat(jpeg(''))).toBe('jpeg')
    expect(sniffImageFormat(png(''))).toBe('png')
    expect(sniffImageFormat(strToU8('GIF89a'))).toBeNull()
    expect(sniffImageFormat(new Uint8Array([0xff, 0xd8]))).toBeNull()
  })
})

describe('processExportWithMedia', () => {
  const files = {
    [PERSONAL]: personalInfo('media/other/1.jpg'),
    [FOLLOWERS]: followersFile(),
    [STORIES]: storiesFile({ uri: 'media/stories/202610/s.jpg', ts: T }),
    'media/other/1.jpg': jpeg('profile'),
    'media/stories/202610/s.jpg': jpeg('story'),
  }

  it('builds the same report as processExport, plus the media', async () => {
    const archive = exportZip(files)
    const plain = await processExport(archive, { now: NOW })
    const { report, media } = await processExportWithMedia(archive, { now: NOW })
    expect(report).toEqual(plain)
    expect(media.profilePhoto).not.toBeNull()
    expect(media.stories.items).toHaveLength(1)
    // Media never leaks into the serializable report
    expect(JSON.stringify(report)).not.toContain('media/stories')
  })

  it('keeps the report when media cannot be read', async () => {
    const { report, media } = await processExportWithMedia(exportZip({ [FOLLOWERS]: followersFile() }), { now: NOW })
    expect(report.social?.followers).toBe(followersFile().length)
    expect(media.profilePhoto).toBeNull()
  })

  it('rejects with AbortError when cancelled during the media step', async () => {
    const controller = new AbortController()
    let armed = false
    let mediaReads = 0
    // Abort on the first archive read after the report is built, i.e. inside the media step
    class AbortingBlob extends Blob {
      slice(start?: number, end?: number, type?: string): Blob {
        if (armed) {
          mediaReads++
          controller.abort()
        }
        return super.slice(start, end, type)
      }
    }
    const archive = new AbortingBlob([await exportZip(files).arrayBuffer()])
    const run = processExportWithMedia(archive, {
      now: NOW,
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.stage === 'building') armed = true
      },
    })
    await expect(run).rejects.toMatchObject({ name: 'AbortError' })
    expect(mediaReads).toBeGreaterThan(0)
  })
})
