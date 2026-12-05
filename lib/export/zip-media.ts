// Targeted extraction of media files (profile photo, own story images) from an Instagram export
// ZIP, in the browser.
//
// The JSON extractor (zip-processing.ts) deliberately never reads media. This module is its narrow
// counterpart: indexZipMedia() reads only the central directory and keeps the few entries a caller
// asks for (by relative path); readZipMedia() then decompresses ONE such entry on demand. Nothing
// else in the archive is decompressed, so a multi-GB export full of message videos costs only its
// file index here.
//
// It reuses the shared pieces rather than re-implementing them: the central-directory parser
// (inspect-zip.ts), the path policy and export-root detection, and the verified entry reader
// (local header, sizes and CRC-32 checked) from zip-processing.ts. Media is identified by its
// leading bytes (JPEG / PNG), never trusted from the file extension.

import { createYielder, isAbortError, readZipDirectory, throwIfAborted, type ZipEntry } from './inspect-zip'
import {
  checkPath,
  findExportRoot,
  FLAG_ENCRYPTED,
  FLAG_STRONG_ENCRYPTION,
  METHOD_DEFLATE,
  METHOD_STORED,
  readEntryData,
} from './zip-processing'

export type ImageFormat = 'jpeg' | 'png'

export const IMAGE_MIME: Readonly<Record<ImageFormat, string>> = { jpeg: 'image/jpeg', png: 'image/png' }

/** Why a matched entry can't be used. */
export type MediaRejectReason =
  | 'unsafe-path'
  | 'duplicate-path'
  | 'encrypted'
  | 'unsupported-compression'
  | 'corrupt'
  | 'empty'

/** Why reading an indexed entry failed. */
export type MediaReadFailure = 'too-large' | 'corrupt' | 'unsupported-format'

export class MediaReadError extends Error {
  constructor(readonly reason: MediaReadFailure) {
    super(
      reason === 'too-large'
        ? 'The media file is larger than the preview limit.'
        : reason === 'unsupported-format'
          ? 'The media file is not a supported image.'
          : 'The media file could not be read.',
    )
    this.name = 'MediaReadError'
  }
}

export interface ZipMediaEntry {
  /** Normalized archive path, including any wrapper folder. */
  readonly path: string
  /** Path relative to the export root, as stored (case preserved), e.g. `media/stories/202610/1.jpg`. */
  readonly relativePath: string
  /** Declared uncompressed size. */
  readonly size: number
  readonly entry: ZipEntry
}

export interface ZipMediaIndex {
  readonly exportRoot: string
  readonly directoryOffset: number
  /** Usable entries keyed by lower-cased relative path. */
  readonly entries: ReadonlyMap<string, ZipMediaEntry>
  /** Entries that matched `include` but can't be used, keyed by lower-cased relative path. */
  readonly rejected: ReadonlyMap<string, MediaRejectReason>
  /** Matching entries beyond `maxEntries`, not indexed. */
  readonly truncated: number
}

export interface IndexZipMediaOptions {
  readonly signal?: AbortSignal
  /** Receives each lower-cased path relative to the export root; return true to index it. */
  readonly include: (relativeLower: string) => boolean
  /** Upper bound on indexed entries (each holds a small metadata record). Default 20,000. */
  readonly maxEntries?: number
}

const MAX_ENTRIES = 20_000

/** Indexes the media entries selected by `include`. Reads the central directory only. */
export async function indexZipMedia(file: Blob, options: IndexZipMediaOptions): Promise<ZipMediaIndex> {
  const { signal, include } = options
  const maxEntries = options.maxEntries ?? MAX_ENTRIES
  throwIfAborted(signal)
  const directory = await readZipDirectory(file, { signal })
  const pause = createYielder(signal)
  const files = directory.entries.filter((entry) => !entry.isDirectory && entry.problem !== 'invalid-name')
  const checks = files.map((entry) => checkPath(entry.name))
  const exportRoot = findExportRoot(checks.filter((check) => check.safe).map((check) => check.path))

  const entries = new Map<string, ZipMediaEntry>()
  const rejected = new Map<string, MediaRejectReason>()
  let truncated = 0

  for (let i = 0; i < files.length; i++) {
    await pause()
    const entry = files[i]
    const check = checks[i]
    const lower = check.path.toLowerCase()
    if (!lower.startsWith(exportRoot)) continue
    const relativeLower = lower.slice(exportRoot.length)
    if (!include(relativeLower)) continue

    let reason: MediaRejectReason | null = null
    if (!check.safe) reason = 'unsafe-path'
    else if (entries.has(relativeLower) || rejected.get(relativeLower) === 'duplicate-path') reason = 'duplicate-path'
    else if (entry.flags & (FLAG_ENCRYPTED | FLAG_STRONG_ENCRYPTION)) reason = 'encrypted'
    else if (entry.method !== METHOD_STORED && entry.method !== METHOD_DEFLATE) reason = 'unsupported-compression'
    else if (entry.problem === 'invalid-zip64') reason = 'corrupt'
    else if (entry.size === 0) reason = 'empty'

    if (reason === 'duplicate-path') {
      // Two files claim the same path: neither can be trusted to be the right one
      entries.delete(relativeLower)
      rejected.set(relativeLower, reason)
      continue
    }
    if (reason) {
      rejected.set(relativeLower, reason)
      continue
    }
    if (entries.size >= maxEntries) {
      truncated++
      continue
    }
    entries.set(relativeLower, {
      path: check.path,
      relativePath: check.path.slice(exportRoot.length),
      size: entry.size,
      entry,
    })
  }

  return { exportRoot, directoryOffset: directory.directoryOffset, entries, rejected, truncated }
}

/** Identifies JPEG and PNG data by their signatures. */
export function sniffImageFormat(bytes: Uint8Array): ImageFormat | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (bytes.length >= png.length && png.every((byte, i) => bytes[i] === byte)) return 'png'
  return null
}

export type MediaExtensionKind = 'image' | 'video' | 'other'

/** What a file name claims to be. Only `image` entries are ever read. */
export function mediaExtensionKind(path: string): MediaExtensionKind {
  const extension = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? ''
  if (extension === 'jpg' || extension === 'jpeg' || extension === 'png') return 'image'
  if (extension === 'mp4' || extension === 'mov' || extension === 'm4v' || extension === 'webm') return 'video'
  return 'other'
}

export interface ReadZipMediaOptions {
  readonly signal?: AbortSignal
  /** Largest uncompressed size to read. */
  readonly maxBytes: number
}

/**
 * Decompresses one indexed entry and returns it as an image Blob. The decompressed bytes are
 * handed to the Blob and not kept. Cancellation rejects with the AbortError.
 */
export async function readZipMedia(
  file: Blob,
  index: Pick<ZipMediaIndex, 'directoryOffset'>,
  media: ZipMediaEntry,
  options: ReadZipMediaOptions,
): Promise<{ blob: Blob; format: ImageFormat }> {
  const { signal, maxBytes } = options
  throwIfAborted(signal)
  if (media.size > maxBytes) throw new MediaReadError('too-large')
  let bytes: Uint8Array
  try {
    bytes = await readEntryData(file, media.entry, index.directoryOffset, signal, createYielder(signal))
  } catch (error) {
    if (isAbortError(error)) throw error
    throw new MediaReadError('corrupt')
  }
  const format = sniffImageFormat(bytes)
  if (!format) throw new MediaReadError('unsupported-format')
  return { blob: new Blob([bytes as BlobPart], { type: IMAGE_MIME[format] }), format }
}
