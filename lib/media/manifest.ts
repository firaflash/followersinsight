// Collects the export's own references to its media files while the JSON files stream past, so
// media can be identified from what Instagram says rather than guessed from folder contents.
//
// Sources (audited against a real 2026 export; older `content/` paths also accepted):
// - personal_information/personal_information/personal_information.json
//     profile_user[0].media_map_data["Profile Photo"].uri        → the current profile photo
// - your_instagram_activity/media/profile_photos.json (or content/profile_photos.json)
//     ig_profile_picture[].{uri, creation_timestamp}             → profile photo history
// - your_instagram_activity/media/stories.json (or content/stories.json)
//     ig_stories[].{uri, creation_timestamp}                     → stories the owner posted
//
// Only the uri and timestamp are copied out; titles, EXIF and device ids are never kept. These are
// stories the account owner POSTED. Stories they viewed / reacted to live in story_interactions/
// and are handled (as counts only) by the normalizer, never here.

import type { Epoch } from '../insights/types'
import { checkPath } from '../export/zip-processing'

export interface MediaReference {
  /** Lower-cased path relative to the export root, e.g. `media/stories/202610/1.jpg`. */
  readonly path: string
  readonly takenAt: Epoch | null
}

export interface MediaManifest {
  /** From personal_information.json; undefined until that file is seen, null if it names none. */
  profileFromPersonalInfo: MediaReference | null | undefined
  /** From profile_photos.json; null until that file is seen. */
  profilePhotos: MediaReference[] | null
  /** From stories.json; null until that file is seen. */
  stories: MediaReference[] | null
  /** Story records whose uri was unusable (missing, unsafe, outside media/). */
  invalidStoryReferences: number
}

export function createMediaManifest(): MediaManifest {
  return { profileFromPersonalInfo: undefined, profilePhotos: null, stories: null, invalidStoryReferences: 0 }
}

const MIN_TIMESTAMP_S = Date.UTC(2010, 0, 1) / 1000 // Instagram launched in October 2010

type JsonRecord = Record<string, unknown>
const isRecord = (value: unknown): value is JsonRecord => typeof value === 'object' && value !== null && !Array.isArray(value)

const endsWithSegments = (path: string, suffix: string) => path === suffix || path.endsWith(`/${suffix}`)

/** A safe, export-relative `media/...` path, lower-cased; null for anything else. */
export function normalizeMediaUri(uri: unknown): string | null {
  if (typeof uri !== 'string' || uri.length === 0 || uri.length > 1024) return null
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(uri)) return null // http(s):// and other absolute URLs
  const check = checkPath(uri)
  if (!check.safe) return null
  const path = check.path.toLowerCase()
  return path.startsWith('media/') ? path : null
}

function readTimestamp(value: unknown, now: Epoch): Epoch | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  if (value < MIN_TIMESTAMP_S || value * 1000 > now + 86_400_000) return null
  return Math.round(value * 1000)
}

function readReference(item: unknown, now: Epoch): MediaReference | null {
  if (!isRecord(item)) return null
  const path = normalizeMediaUri(item.uri)
  return path ? { path, takenAt: readTimestamp(item.creation_timestamp, now) } : null
}

function readList(json: unknown, key: string, now: Epoch): { refs: MediaReference[]; invalid: number } | null {
  if (!isRecord(json) || !Array.isArray(json[key])) return null
  const refs: MediaReference[] = []
  let invalid = 0
  for (const item of json[key] as unknown[]) {
    const ref = readReference(item, now)
    if (ref) refs.push(ref)
    else invalid++
  }
  return { refs, invalid }
}

/**
 * Records media references from one parsed export file. Returns true when the file was a media
 * source. Never throws; unknown shapes are ignored.
 */
export function collectMediaManifest(manifest: MediaManifest, path: string, json: unknown, now: Epoch = Date.now()): boolean {
  const lower = path.toLowerCase()
  if (endsWithSegments(lower, 'personal_information/personal_information/personal_information.json')) {
    if (manifest.profileFromPersonalInfo !== undefined) return true // first file wins, like the normalizer
    const profile = isRecord(json) && Array.isArray(json.profile_user) ? json.profile_user[0] : undefined
    const photo = isRecord(profile) && isRecord(profile.media_map_data) ? profile.media_map_data['Profile Photo'] : undefined
    manifest.profileFromPersonalInfo = readReference(photo, now)
    return true
  }
  if (endsWithSegments(lower, 'your_instagram_activity/media/profile_photos.json') || endsWithSegments(lower, 'content/profile_photos.json')) {
    if (manifest.profilePhotos !== null) return true
    manifest.profilePhotos = readList(json, 'ig_profile_picture', now)?.refs ?? []
    return true
  }
  if (endsWithSegments(lower, 'your_instagram_activity/media/stories.json') || endsWithSegments(lower, 'content/stories.json')) {
    if (manifest.stories !== null) return true
    const list = readList(json, 'ig_stories', now)
    manifest.stories = list?.refs ?? []
    manifest.invalidStoryReferences = list?.invalid ?? 0
    return true
  }
  return false
}

/**
 * Profile photo paths in priority order: the photo personal_information.json names, then the most
 * recent entry of profile_photos.json. Several history entries with no usable timestamps are
 * ambiguous, so none of them is chosen. Media folders are never searched without a reference.
 */
export function profilePhotoCandidates(manifest: MediaManifest): string[] {
  const candidates: string[] = []
  if (manifest.profileFromPersonalInfo) candidates.push(manifest.profileFromPersonalInfo.path)
  const history = manifest.profilePhotos ?? []
  if (history.length === 1) candidates.push(history[0].path)
  else if (history.length > 1) {
    const dated = history.filter((ref) => ref.takenAt !== null)
    if (dated.length > 0) {
      const newest = Math.max(...dated.map((ref) => ref.takenAt as number))
      const latest = dated.filter((ref) => ref.takenAt === newest)
      // Two different photos with the same newest timestamp can't be told apart
      if (new Set(latest.map((ref) => ref.path)).size === 1) candidates.push(latest[0].path)
    }
  }
  return [...new Set(candidates)]
}

const STORY_FOLDER = /^media\/stories\/(?:([^/]+)\/)?[^/]+$/

/** True for files in the export's own stories folder (`media/stories/<YYYYMM>/<file>`). */
export function isStoryMediaPath(relativeLower: string): boolean {
  return relativeLower.startsWith('media/stories/') && STORY_FOLDER.test(relativeLower)
}

/** `YYYY-MM` from a `media/stories/YYYYMM/` folder, or null when the folder isn't a month. */
export function storyFolderMonth(relativeLower: string): string | null {
  const folder = STORY_FOLDER.exec(relativeLower)?.[1]
  const match = folder ? /^(\d{4})(\d{2})$/.exec(folder) : null
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  return year >= 2010 && month >= 1 && month <= 12 ? `${match[1]}-${match[2]}` : null
}
