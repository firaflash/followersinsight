// The media that belongs to one processed export: the owner's profile photo and the stories they
// posted. Kept OUTSIDE InsightReport on purpose: the report is plain serializable data, while
// media needs the original File (to decompress story images lazily) and Blobs.
//
// Memory model
// - The profile photo is extracted once during processing (one small file, size-capped).
// - Story images are NOT extracted up front. Only their ZIP entry metadata is kept; an image is
//   decompressed when a thumbnail actually needs it, at most MAX_CONCURRENT at a time, and kept in
//   a small LRU of Blobs. Object URLs are created and revoked by the components showing them.
// - dispose() aborts pending reads and drops the File, the cache and the profile photo, so a new
//   upload or "Start over" releases everything.
// Nothing here is uploaded, persisted, or put in localStorage.

import type { Epoch } from '../insights/types'
import { isAbortError, throwIfAborted } from '../export/inspect-zip'
import {
  indexZipMedia,
  mediaExtensionKind,
  MediaReadError,
  readZipMedia,
  type ImageFormat,
  type ZipMediaEntry,
  type ZipMediaIndex,
} from '../export/zip-media'
import { isStoryMediaPath, profilePhotoCandidates, storyFolderMonth, type MediaManifest } from './manifest'

export const PROFILE_PHOTO_MAX_BYTES = 8 * 1024 * 1024
export const STORY_IMAGE_MAX_BYTES = 32 * 1024 * 1024
const MAX_STORY_ITEMS = 5_000
const MAX_CONCURRENT = 3
const CACHE_MAX_ITEMS = 48
const CACHE_MAX_BYTES = 96 * 1024 * 1024

export interface StoryMediaItem {
  /** Stable id: the lower-cased path relative to the export root. */
  readonly id: string
  /** Path relative to the export root, as stored in the archive. */
  readonly path: string
  /** `YYYY-MM` from the archive's month folder, else from the timestamp (UTC); null if undated. */
  readonly month: string | null
  readonly takenAt: Epoch | null
  readonly size: number
  /** What the extension claims; the real format is checked when the image is read. */
  readonly format: ImageFormat
}

export interface StoryMediaSummary {
  /** Newest month first, newest story first within a month; undated stories last. */
  readonly items: readonly StoryMediaItem[]
  /** stories.json was present (so "no stories" is known, not assumed). */
  readonly listed: boolean
  /** Story videos found (not previewable yet). */
  readonly videos: number
  /** Other story files in formats we don't preview (HEIC, WebP, …). */
  readonly unsupported: number
  /** Stories listed in stories.json whose file is not in the archive. */
  readonly missing: number
  /** Story files present but unusable (unsafe or duplicate path, encrypted, empty, …). */
  readonly invalid: number
  /** Stories beyond the display cap. */
  readonly truncated: number
}

export type MediaStatus = 'ready' | 'none' | 'failed'

const EMPTY_STORIES: StoryMediaSummary = { items: [], listed: false, videos: 0, unsupported: 0, missing: 0, invalid: 0, truncated: 0 }

const abortError = () => new DOMException('Aborted', 'AbortError')

const monthOf = (epoch: Epoch) => new Date(epoch).toISOString().slice(0, 7)

interface StoryPlan {
  readonly summary: StoryMediaSummary
  readonly entries: ReadonlyMap<string, ZipMediaEntry>
}

/**
 * Decides which story files to show, combining stories.json (dates) with the files actually in
 * media/stories/ (stories missing from the manifest are still the owner's own and are included).
 */
export function planStories(manifest: MediaManifest, index: ZipMediaIndex): StoryPlan {
  const listedRefs = manifest.stories ?? []
  const dates = new Map<string, Epoch | null>()
  for (const ref of listedRefs) if (!dates.has(ref.path)) dates.set(ref.path, ref.takenAt)

  let videos = 0
  let unsupported = 0
  let missing = manifest.invalidStoryReferences
  let invalid = 0
  const candidates = new Map<string, { entry: ZipMediaEntry; takenAt: Epoch | null }>()

  const consider = (path: string, takenAt: Epoch | null) => {
    if (!isStoryMediaPath(path) || candidates.has(path)) return
    const kind = mediaExtensionKind(path)
    const entry = index.entries.get(path)
    if (!entry) {
      if (index.rejected.has(path)) invalid++
      else if (dates.has(path)) missing++
      return
    }
    if (kind === 'video') videos++
    else if (kind === 'other') unsupported++
    else candidates.set(path, { entry, takenAt })
  }
  for (const [path, takenAt] of dates) consider(path, takenAt)
  for (const path of index.entries.keys()) if (!dates.has(path)) consider(path, null)
  for (const path of index.rejected.keys()) if (!dates.has(path) && isStoryMediaPath(path)) invalid++

  const items: StoryMediaItem[] = [...candidates].map(([id, { entry, takenAt }]) => ({
    id,
    path: entry.relativePath,
    month: storyFolderMonth(id) ?? (takenAt !== null ? monthOf(takenAt) : null),
    takenAt,
    size: entry.size,
    format: /\.png$/i.test(id) ? 'png' : 'jpeg',
  }))
  items.sort((a, b) => {
    if (a.month !== b.month) return a.month === null ? 1 : b.month === null ? -1 : a.month < b.month ? 1 : -1
    if (a.takenAt !== b.takenAt) return a.takenAt === null ? 1 : b.takenAt === null ? -1 : b.takenAt - a.takenAt
    return a.id < b.id ? -1 : 1
  })
  const kept = items.slice(0, MAX_STORY_ITEMS)
  const entries = new Map(kept.map((item) => [item.id, candidates.get(item.id)!.entry]))
  return {
    summary: {
      items: kept,
      listed: manifest.stories !== null,
      videos,
      unsupported,
      missing,
      invalid,
      truncated: items.length - kept.length + index.truncated,
    },
    entries,
  }
}

interface Task {
  readonly id: string
  readonly controller: AbortController
  readonly promise: Promise<Blob>
  resolve(blob: Blob): void
  reject(error: unknown): void
  waiters: number
}

export class ReportMedia {
  private file: Blob | null
  private profile: Blob | null
  private readonly entries: ReadonlyMap<string, ZipMediaEntry>
  private readonly directoryOffset: number
  private readonly lifetime = new AbortController()
  private readonly cache = new Map<string, Blob>()
  private cacheBytes = 0
  private readonly failures = new Map<string, MediaReadError>()
  private readonly tasks = new Map<string, Task>()
  private readonly queue: Task[] = []
  private active = 0

  constructor(
    source: { file: Blob; index: Pick<ZipMediaIndex, 'directoryOffset'>; entries: ReadonlyMap<string, ZipMediaEntry> } | null,
    profilePhoto: Blob | null,
    readonly stories: StoryMediaSummary,
    /** `failed` when media could not be read at all (the report itself is still fine). */
    readonly status: MediaStatus,
  ) {
    this.file = source?.file ?? null
    this.entries = source?.entries ?? new Map()
    this.directoryOffset = source?.index.directoryOffset ?? 0
    this.profile = profilePhoto
  }

  static none(): ReportMedia {
    return new ReportMedia(null, null, EMPTY_STORIES, 'none')
  }

  static failed(): ReportMedia {
    return new ReportMedia(null, null, EMPTY_STORIES, 'failed')
  }

  get profilePhoto(): Blob | null {
    return this.profile
  }

  get disposed(): boolean {
    return this.lifetime.signal.aborted
  }

  /** Number of decoded story Blobs currently cached (for tests and diagnostics). */
  get cachedCount(): number {
    return this.cache.size
  }

  /**
   * Returns the story image as a Blob, decompressing it from the archive if needed. Rejects with
   * an AbortError when `signal` aborts (other callers waiting for the same image are unaffected)
   * and with a MediaReadError when the file is too large or not a valid JPEG/PNG.
   */
  loadStory(id: string, signal?: AbortSignal): Promise<Blob> {
    if (signal?.aborted || this.disposed) return Promise.reject(abortError())
    const cached = this.cache.get(id)
    if (cached) {
      // Refresh LRU position
      this.cache.delete(id)
      this.cache.set(id, cached)
      return Promise.resolve(cached)
    }
    const failure = this.failures.get(id)
    if (failure) return Promise.reject(failure)
    if (!this.entries.has(id)) return Promise.reject(new MediaReadError('corrupt'))

    const existing = this.tasks.get(id)
    // A read cancelled a moment ago may still be unwinding; start a fresh one
    const task = existing && !existing.controller.signal.aborted ? existing : this.createTask(id)
    task.waiters++
    return new Promise<Blob>((resolve, reject) => {
      let settled = false
      const onAbort = () => {
        if (settled) return
        settled = true
        task.waiters--
        // Nobody wants it any more: cancel the read (or drop it from the queue)
        if (task.waiters === 0) task.controller.abort()
        reject(abortError())
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      task.promise.then(
        (blob) => {
          if (settled) return
          settled = true
          signal?.removeEventListener('abort', onAbort)
          resolve(blob)
        },
        (error) => {
          if (settled) return
          settled = true
          signal?.removeEventListener('abort', onAbort)
          reject(error)
        },
      )
    })
  }

  private createTask(id: string): Task {
    const controller = new AbortController()
    const onDispose = () => controller.abort()
    this.lifetime.signal.addEventListener('abort', onDispose, { once: true })
    let resolve!: (blob: Blob) => void
    let reject!: (error: unknown) => void
    const promise = new Promise<Blob>((res, rej) => {
      resolve = res
      reject = rej
    })
    // Waiters attach their own handlers; this keeps an unobserved rejection from being reported
    promise.catch(() => undefined)
    const task: Task = { id, controller, promise, resolve, reject, waiters: 0 }
    controller.signal.addEventListener(
      'abort',
      () => {
        this.lifetime.signal.removeEventListener('abort', onDispose)
        const queued = this.queue.indexOf(task)
        if (queued >= 0) {
          this.queue.splice(queued, 1)
          if (this.tasks.get(id) === task) this.tasks.delete(id)
          reject(abortError())
        }
      },
      { once: true },
    )
    this.tasks.set(id, task)
    this.queue.push(task)
    this.pump()
    return task
  }

  private pump() {
    while (this.active < MAX_CONCURRENT && this.queue.length > 0) {
      const task = this.queue.shift()!
      this.active++
      void this.run(task).finally(() => {
        this.active--
        this.pump()
      })
    }
  }

  private async run(task: Task) {
    try {
      const file = this.file
      const entry = this.entries.get(task.id)
      throwIfAborted(task.controller.signal)
      if (!file || !entry) throw abortError()
      const { blob } = await readZipMedia(file, { directoryOffset: this.directoryOffset }, entry, {
        signal: task.controller.signal,
        maxBytes: STORY_IMAGE_MAX_BYTES,
      })
      throwIfAborted(task.controller.signal)
      this.remember(task.id, blob)
      task.resolve(blob)
    } catch (error) {
      // Failures are remembered so a broken file isn't decompressed again on every scroll
      if (error instanceof MediaReadError) this.failures.set(task.id, error)
      task.reject(isAbortError(error) || error instanceof MediaReadError ? error : new MediaReadError('corrupt'))
    } finally {
      if (this.tasks.get(task.id) === task) this.tasks.delete(task.id)
    }
  }

  private remember(id: string, blob: Blob) {
    this.cache.set(id, blob)
    this.cacheBytes += blob.size
    for (const [key, value] of this.cache) {
      if (this.cache.size <= CACHE_MAX_ITEMS && this.cacheBytes <= CACHE_MAX_BYTES) break
      if (key === id) continue
      this.cache.delete(key)
      this.cacheBytes -= value.size
    }
  }

  /** Releases the archive reference, cached images and the profile photo; aborts pending reads. */
  dispose() {
    if (this.disposed) return
    this.lifetime.abort()
    this.queue.length = 0
    this.cache.clear()
    this.cacheBytes = 0
    this.failures.clear()
    this.file = null
    this.profile = null
  }
}

/**
 * The media step of processing: indexes only the referenced profile photo and media/stories/,
 * extracts the profile photo, and plans the stories. Rejects only on cancellation; any other
 * problem yields a `failed` ReportMedia so the report is unaffected.
 */
export async function extractReportMedia(file: Blob, manifest: MediaManifest, signal?: AbortSignal): Promise<ReportMedia> {
  try {
    const profileCandidates = profilePhotoCandidates(manifest)
    const wanted = new Set(profileCandidates)
    const index = await indexZipMedia(file, {
      signal,
      include: (path) => wanted.has(path) || isStoryMediaPath(path),
    })

    let profile: Blob | null = null
    for (const candidate of profileCandidates) {
      const entry = index.entries.get(candidate)
      if (!entry || mediaExtensionKind(candidate) !== 'image') continue
      try {
        profile = (await readZipMedia(file, index, entry, { signal, maxBytes: PROFILE_PHOTO_MAX_BYTES })).blob
        break
      } catch (error) {
        if (isAbortError(error)) throw error
        // Invalid or oversized: try the next reference, never an unreferenced image
      }
    }

    const stories = planStories(manifest, index)
    throwIfAborted(signal)
    const hasAnything = profile !== null || stories.summary.items.length > 0 || stories.summary.listed
    return new ReportMedia({ file, index, entries: stories.entries }, profile, stories.summary, hasAnything ? 'ready' : 'none')
  } catch (error) {
    if (isAbortError(error)) throw error
    return ReportMedia.failed()
  }
}
