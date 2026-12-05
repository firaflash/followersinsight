// In-memory export archives with media files, for the profile-photo and story tests.
import { strToU8, zipSync, type Zippable } from 'fflate'
import { followersFile, ROOT, T } from '../../insights/__tests__/export-fixtures'

export { followersFile, ROOT, T }

/** A minimal JPEG/PNG: the signature followed by a recognizable payload. */
export const jpeg = (tag: string) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...strToU8(tag)])
export const png = (tag: string) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...strToU8(tag)])

export const MEDIA_PATHS = {
  personalInfo: `${ROOT}/personal_information/personal_information/personal_information.json`,
  profilePhotos: `${ROOT}/your_instagram_activity/media/profile_photos.json`,
  stories: `${ROOT}/your_instagram_activity/media/stories.json`,
  followers: `${ROOT}/connections/followers_and_following/followers_1.json`,
} as const

export function personalInfo(profileUri: string | null) {
  return {
    profile_user: [
      {
        title: 'User Information',
        media_map_data: profileUri ? { 'Profile Photo': { uri: profileUri, creation_timestamp: T, title: '' } } : {},
        string_map_data: {
          Username: { href: '', value: 'dana.owner', timestamp: 0 },
          Name: { href: '', value: 'Dana Owner', timestamp: 0 },
        },
      },
    ],
  }
}

export const profilePhotos = (...refs: Array<{ uri: string; ts?: number }>) => ({
  ig_profile_picture: refs.map(({ uri, ts }) => ({ uri, ...(ts === undefined ? {} : { creation_timestamp: ts }), title: '' })),
})

export const storiesFile = (...refs: Array<{ uri: string; ts?: number }>) => ({
  ig_stories: refs.map(({ uri, ts }) => ({
    uri,
    ...(ts === undefined ? {} : { creation_timestamp: ts }),
    media_metadata: { photo_metadata: { exif_data: [{ device_id: 'PRIVATE-DEVICE-ID' }] } },
    title: '',
  })),
})

/**
 * Builds a ZIP from export-relative paths (prefixed with ROOT). JSON values are serialized;
 * byte arrays are stored uncompressed like real exports store JPEGs.
 */
export function exportZip(files: Record<string, unknown>, options: { root?: string } = {}): Blob {
  const root = options.root ?? ROOT
  // Real exports always contain the top-level data folders the export root is detected from
  const entries: Zippable = { [`${root ? `${root}/` : ''}connections/followers_and_following/following.json`]: strToU8('{"relationships_following":[]}') }
  for (const [relative, value] of Object.entries(files)) {
    const path = root ? `${root}/${relative}` : relative
    entries[path] = value instanceof Uint8Array ? [value, { level: 0 }] : strToU8(JSON.stringify(value))
  }
  return new Blob([zipSync(entries) as BlobPart])
}

export const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer())

/** A Blob that records every byte range read from it. */
export class RecordingBlob extends Blob {
  readonly reads: Array<[number, number]> = []
  slice(start?: number, end?: number, contentType?: string): Blob {
    this.reads.push([start ?? 0, end ?? this.size])
    return super.slice(start, end, contentType)
  }
}
