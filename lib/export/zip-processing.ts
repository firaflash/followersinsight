// Extracts and parses the relevant JSON files of an Instagram export ZIP, in the browser.
//
// Entries are located with the shared central-directory parser (inspect-zip.ts), then read one
// at a time with Blob.slice(). fflate's streaming Inflate decompresses a selected entry in small
// pushes, so neither the archive nor unselected entries are ever materialized (unzipSync would
// do both). Media and other non-JSON entries are skipped without reading their data.
//
// Path policy: names are normalized by turning `\` into `/` and dropping empty and `.` segments.
// Names that are absolute (`/x`, `C:x`), contain a `..` segment or control characters, or are
// undecodable are never extracted; they are reported as `failed` with reason `unsafe-path` /
// `invalid-name` and counted in the warnings, never silently dropped or rewritten into a
// different path. When two entries normalize to the same path, the first one (archive order) is
// processed and later ones fail with `duplicate-path`.
//
// Memory: per extracted file the peak is roughly the decoded string (1–2× the bytes) + the parsed
// objects (~0.8–1.9× the bytes for Instagram-shaped JSON, measured in V8 on synthetic data); the
// decompressed bytes are released before parsing. extractZipJson() hands each parsed file to
// `onFile` and keeps nothing, so a consumer that keeps only compact state holds about one file
// at a time. processZip() collects every parsed file, so `maxTotalBytes` of input can retain about
// 1–2× as much heap. The compressed archive size is unrelated to either: a multi-GB export is
// mostly media we skip.

import { Inflate } from 'fflate'
import {
  crc32,
  createYielder,
  isAbortError,
  readZipDirectory,
  throwIfAborted,
  type ZipEntry,
} from './inspect-zip'

export type ZipFileStatus = 'extracted' | 'skipped' | 'failed'

/** Intentionally not extracted. Nothing is wrong with the entry. */
export type ZipSkipReason = 'not-json' | 'irrelevant' | 'too-large' | 'empty'

/** Should have been usable but wasn't. */
export type ZipFailureReason =
  | 'invalid-name' // the stored file name can't be decoded
  | 'unsafe-path' // absolute, `..`, control characters, or empty
  | 'duplicate-path' // same normalized path as an earlier entry
  | 'encrypted'
  | 'unsupported-compression' // anything other than stored (0) or DEFLATE (8)
  | 'corrupt' // bad metadata, local header mismatch, out-of-bounds data, bad DEFLATE, size or CRC mismatch
  | 'invalid-json' // not UTF-8 or not JSON

type ZipFileBase = {
  /** Normalized relative path (see the path policy above); the slash-normalized raw name for unsafe paths. */
  readonly path: string
  /** Declared uncompressed size from the central directory. */
  readonly size: number
}

type ZipSkippedFile = ZipFileBase & {
  readonly status: 'skipped'
  readonly reason: ZipSkipReason
  readonly json?: undefined
  readonly error?: undefined
}

type ZipFailedFile = ZipFileBase & {
  readonly status: 'failed'
  readonly reason: ZipFailureReason
  readonly error: string
  readonly json?: undefined
}

/** Per-entry outcome without contents, as returned by extractZipJson(). */
export type ZipFileRecord =
  | (ZipFileBase & {
      readonly status: 'extracted'
      readonly json?: undefined
      readonly reason?: undefined
      readonly error?: undefined
    })
  | ZipSkippedFile
  | ZipFailedFile

/** Per-entry outcome including the parsed JSON, as returned by processZip(). */
export type ZipFileResult =
  | (ZipFileBase & {
      readonly status: 'extracted'
      readonly json: unknown
      readonly reason?: undefined
      readonly error?: undefined
    })
  | ZipSkippedFile
  | ZipFailedFile

/** One successfully parsed JSON file, handed to `onFile`. */
export type ExtractedJsonFile = {
  readonly path: string
  readonly size: number
  readonly json: unknown
}

type ZipRunReport<TFile> = {
  /** One entry per non-directory entry, in archive order. */
  readonly files: readonly TFile[]
  readonly summary: {
    readonly extracted: number
    readonly skipped: number
    readonly failed: number
    /**
     * Declared uncompressed bytes of the entries whose data was actually read (extracted, or
     * failed during reading/parsing). This is what `maxTotalBytes` budgets. Entries rejected from
     * metadata alone (unsafe path, encrypted, unsupported method, …) are not counted.
     */
    readonly totalBytes: number
    readonly durationMs: number
  }
  readonly warnings: readonly string[]
}

export type ZipExtractionSummary = ZipRunReport<ZipFileRecord>
export type ZipProcessingResult = ZipRunReport<ZipFileResult>

export type ProcessZipOptions = {
  readonly signal?: AbortSignal
  /** Largest single JSON file (uncompressed) to extract. Default 64 MiB. */
  readonly maxFileBytes?: number
  /** Budget of uncompressed bytes across all extracted files. Default 512 MiB. */
  readonly maxTotalBytes?: number
  /**
   * Called synchronously once per non-directory entry, after its result is final, with
   * (entries done, total entries). Large exports have tens of thousands of entries, so a UI
   * should throttle what it renders. An exception thrown here aborts processing.
   */
  readonly onProgress?: (done: number, total: number) => void
}

export type ExtractZipJsonOptions = ProcessZipOptions & {
  /**
   * Receives each parsed file in archive order, before that entry's onProgress call. Returned
   * promises are awaited, so files are never delivered concurrently. The JSON is not kept after
   * this returns. Anything thrown here (including AbortError) ends the run and rejects
   * extractZipJson(); it is never recorded as a per-file failure.
   */
  readonly onFile: (file: ExtractedJsonFile) => void | Promise<void>
}

const LOCAL_SIGNATURE = 0x04034b50
const LOCAL_HEADER_SIZE = 30
export const METHOD_STORED = 0
export const METHOD_DEFLATE = 8
export const FLAG_ENCRYPTED = 0x0001
const FLAG_DATA_DESCRIPTOR = 0x0008
export const FLAG_STRONG_ENCRYPTION = 0x0040
const U32_MAX = 0xffffffff
const MAX_FILE_BYTES = 64 * 1024 * 1024
const MAX_TOTAL_BYTES = 512 * 1024 * 1024
const COMPRESSED_CHUNK_BYTES = 64 * 1024
// fflate inflates everything it is given before calling back, so the push size bounds the
// transient output of a single push (DEFLATE expands at most ~1032×: 16 KiB → ~16.5 MiB).
const INFLATE_PUSH_BYTES = 16 * 1024
const MAX_DEFLATE_RATIO = 1032
const MAX_WARNING_PATH_LENGTH = 160
const MAX_LISTED_FAILURES = 5
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/
const CONTROL_CHARS_GLOBAL = /[\u0000-\u001f\u007f]/g
const MESSAGE_MEDIA_PATH = /(?:^|\/)(?:photos|videos|audio)(?:\/|$)/
const INBOX_PREFIXES = ['your_instagram_activity/messages/inbox/', 'messages/inbox/']
// Top-level folders of an Instagram export, used to find the export root inside a wrapper
// folder (e.g. `instagram-name-2024-01-01/`). `media` is deliberately absent: newer exports also
// contain `your_instagram_activity/media/*.json`, which is useful metadata.
const EXPORT_ROOT_MARKERS = new Set([
  'your_instagram_activity',
  'connections',
  'personal_information',
  'ads_information',
  'logged_information',
  'preferences',
  'security_and_login_information',
  'apps_and_websites_off_of_instagram',
])

class EntryFailure extends Error {
  constructor(
    readonly reason: ZipFailureReason,
    message: string,
  ) {
    super(message)
  }
}

const corrupt = (message: string) => new EntryFailure('corrupt', `Corrupt ZIP: ${message}`)

export type PathCheck = { readonly safe: true; readonly path: string } | { readonly safe: false; readonly path: string; readonly error: string }

/** Applies the path policy above. Shared with the media extractor (zip-media.ts). */
export function checkPath(name: string): PathCheck {
  const slashed = name.replace(/\\/g, '/')
  const shown = slashed.replace(CONTROL_CHARS_GLOBAL, '�')
  const unsafe = (error: string): PathCheck => ({ safe: false, path: shown, error })
  if (CONTROL_CHARS.test(slashed)) return unsafe('The file name contains control characters.')
  if (slashed.startsWith('/') || /^[a-z]:/i.test(slashed)) return unsafe('The file name is an absolute path.')
  const segments = slashed.split('/').filter((s) => s !== '' && s !== '.')
  if (segments.includes('..')) return unsafe('The file name points outside the archive.')
  if (segments.length === 0) return unsafe('The file name is empty.')
  return { safe: true, path: segments.join('/') }
}

/** Lower-cased wrapper prefix (`''` or `'folder/'`) in front of the export's top-level folders. */
export function findExportRoot(paths: readonly string[]): string {
  for (const path of paths) {
    const segments = path.toLowerCase().split('/')
    for (let i = 0; i < segments.length - 1; i++) {
      if (EXPORT_ROOT_MARKERS.has(segments[i])) return i === 0 ? '' : `${segments.slice(0, i).join('/')}/`
    }
  }
  return ''
}

function isIrrelevant(path: string, exportRoot: string): boolean {
  const lower = path.toLowerCase()
  if (!lower.startsWith(exportRoot)) return false
  const relative = lower.slice(exportRoot.length)
  if (relative.startsWith('media/')) return true
  return INBOX_PREFIXES.some(
    (prefix) => relative.startsWith(prefix) && MESSAGE_MEDIA_PATH.test(relative.slice(prefix.length)),
  )
}

async function readBytes(file: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await file.slice(start, end).arrayBuffer())
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

/**
 * Reads, decompresses and verifies (local header, sizes, CRC-32) one entry. The caller has already
 * checked method, flags and size limits. Shared with the media extractor (zip-media.ts).
 */
export async function readEntryData(
  file: Blob,
  entry: ZipEntry,
  directoryOffset: number,
  signal: AbortSignal | undefined,
  pause: () => Promise<void>,
): Promise<Uint8Array> {
  const nameLength = entry.rawName.length
  const headerEnd = entry.localOffset + LOCAL_HEADER_SIZE
  if (headerEnd + nameLength > directoryOffset) throw corrupt('local file header is out of bounds.')
  const header = await readBytes(file, entry.localOffset, headerEnd + nameLength)
  if (header.byteLength !== LOCAL_HEADER_SIZE + nameLength || header.getUint32(0, true) !== LOCAL_SIGNATURE) {
    throw corrupt('local file header is invalid.')
  }

  const localFlags = header.getUint16(6, true)
  if (header.getUint16(8, true) !== entry.method) throw corrupt('compression method differs from the file index.')
  if ((localFlags ^ entry.flags) & FLAG_ENCRYPTED) throw corrupt('encryption flag differs from the file index.')
  const localNameLength = header.getUint16(26, true)
  const localName = new Uint8Array(header.buffer, LOCAL_HEADER_SIZE, nameLength)
  if (localNameLength !== nameLength || !sameBytes(localName, entry.rawName)) {
    throw corrupt('file name differs from the file index.')
  }
  // With a data descriptor (bit 3) the local CRC and sizes are written after the data, usually as 0
  if (!(localFlags & FLAG_DATA_DESCRIPTOR)) {
    const localCompressed = header.getUint32(18, true)
    const localSize = header.getUint32(22, true)
    if (
      header.getUint32(14, true) !== entry.crc32 ||
      (localCompressed !== U32_MAX && localCompressed !== entry.compressedSize) ||
      (localSize !== U32_MAX && localSize !== entry.size)
    ) {
      throw corrupt('local file header differs from the file index.')
    }
  }

  const dataStart = headerEnd + localNameLength + header.getUint16(28, true)
  const dataEnd = dataStart + entry.compressedSize
  if (dataEnd > directoryOffset) throw corrupt('compressed data is out of bounds.')
  if (entry.method === METHOD_STORED && entry.compressedSize !== entry.size) {
    throw corrupt('stored size does not match.')
  }
  // Reject sizes DEFLATE can't produce before allocating a buffer for them
  if (entry.method === METHOD_DEFLATE && entry.size > entry.compressedSize * MAX_DEFLATE_RATIO) {
    throw corrupt('declared size is impossible for the compressed data.')
  }

  // Bounded by maxFileBytes (checked by the caller); output can never exceed it
  const output = new Uint8Array(entry.size)
  let written = 0
  let crc = 0
  const accept = (chunk: Uint8Array) => {
    if (chunk.length > output.length - written) throw corrupt('decompressed data is larger than declared.')
    output.set(chunk, written)
    written += chunk.length
    crc = crc32(chunk, crc)
  }
  const inflater = entry.method === METHOD_DEFLATE ? new Inflate(accept) : null

  for (let offset = dataStart; offset < dataEnd; offset += COMPRESSED_CHUNK_BYTES) {
    await pause()
    const chunkEnd = Math.min(offset + COMPRESSED_CHUNK_BYTES, dataEnd)
    const chunk = new Uint8Array(await file.slice(offset, chunkEnd).arrayBuffer())
    throwIfAborted(signal)
    if (chunk.length !== chunkEnd - offset) throw corrupt('compressed data is truncated.')
    if (!inflater) {
      accept(chunk)
      continue
    }
    for (let p = 0; p < chunk.length; p += INFLATE_PUSH_BYTES) {
      const pushEnd = Math.min(p + INFLATE_PUSH_BYTES, chunk.length)
      inflater.push(chunk.subarray(p, pushEnd), chunkEnd === dataEnd && pushEnd === chunk.length)
    }
  }
  if (written !== entry.size) throw corrupt('decompressed size does not match.')
  if (crc !== entry.crc32) throw corrupt('CRC-32 checksum does not match.')
  return output
}

// fatal: invalid UTF-8 fails the file instead of silently becoming U+FFFD.
// ignoreBOM defaults to false, so the decoder strips one leading UTF-8 BOM.
const utf8 = new TextDecoder('utf-8', { fatal: true })

function decodeText(bytes: Uint8Array): string {
  try {
    return utf8.decode(bytes)
  } catch {
    throw new EntryFailure('invalid-json', 'The file is not valid UTF-8 text.')
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    // The engine's message quotes the file's contents; keep user data out of error strings
    throw new EntryFailure('invalid-json', 'The file is not valid JSON.')
  }
}

async function readJson(
  file: Blob,
  entry: ZipEntry,
  directoryOffset: number,
  signal: AbortSignal | undefined,
  pause: () => Promise<void>,
): Promise<unknown> {
  // The decompressed bytes are never bound to a variable, so they can be collected while parsing
  const text = decodeText(await readEntryData(file, entry, directoryOffset, signal, pause))
  return parseJson(text)
}

function describeFailure(error: unknown): { reason: ZipFailureReason; error: string } {
  if (error instanceof EntryFailure) return { reason: error.reason, error: error.message }
  // fflate throws plain errors such as "invalid block type" / "unexpected EOF"
  const detail = error instanceof Error && error.message ? ` (${error.message})` : ''
  return { reason: 'corrupt', error: `Corrupt ZIP: compressed data could not be decompressed${detail}.` }
}

function displayPath(path: string): string {
  return path.length > MAX_WARNING_PATH_LENGTH ? `${path.slice(0, MAX_WARNING_PATH_LENGTH - 1)}…` : path
}

/**
 * Extracts the relevant JSON files one at a time and passes each to `onFile` without keeping it.
 * Use this for anything that consumes a real export (normalization); the returned records hold
 * only metadata.
 */
export async function extractZipJson(file: File | Blob, options: ExtractZipJsonOptions): Promise<ZipExtractionSummary> {
  const started = performance.now()
  const { signal, onFile } = options
  const maxFileBytes = options.maxFileBytes ?? MAX_FILE_BYTES
  const maxTotalBytes = options.maxTotalBytes ?? MAX_TOTAL_BYTES
  if (!Number.isSafeInteger(maxFileBytes) || maxFileBytes < 0) {
    throw new RangeError('maxFileBytes must be a non-negative safe integer.')
  }
  if (!Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < 0) {
    throw new RangeError('maxTotalBytes must be a non-negative safe integer.')
  }

  throwIfAborted(signal)
  const directory = await readZipDirectory(file, { signal })
  const entries = directory.entries.filter((entry) => !entry.isDirectory)
  const checks = entries.map((entry) => checkPath(entry.name))
  const exportRoot = findExportRoot(checks.filter((check) => check.safe).map((check) => check.path))
  const pause = createYielder(signal)

  const files: ZipFileRecord[] = []
  const seenPaths = new Set<string>()
  const failedPaths: string[] = []
  let extracted = 0
  let skipped = 0
  let failed = 0
  let totalBytes = 0
  let tooLargeCount = 0
  let suspiciousPathCount = 0

  for (let index = 0; index < entries.length; index++) {
    await pause()
    const entry = entries[index]
    const check = checks[index]
    const { size } = entry
    const path = check.path
    const fail = (reason: ZipFailureReason, error: string): ZipFileRecord => ({ path, size, status: 'failed', reason, error })
    const skip = (reason: ZipSkipReason): ZipFileRecord => ({ path, size, status: 'skipped', reason })

    let result: ZipFileRecord
    let json: unknown
    if (entry.problem === 'invalid-name') {
      suspiciousPathCount++
      result = fail('invalid-name', 'The file name is not valid UTF-8.')
    } else if (!check.safe) {
      suspiciousPathCount++
      result = fail('unsafe-path', check.error)
    } else if (seenPaths.has(path)) {
      suspiciousPathCount++
      result = fail('duplicate-path', 'Another entry in the archive has the same path.')
    } else if (!path.toLowerCase().endsWith('.json')) {
      result = skip('not-json')
    } else if (isIrrelevant(path, exportRoot)) {
      result = skip('irrelevant')
    } else if (entry.flags & (FLAG_ENCRYPTED | FLAG_STRONG_ENCRYPTION)) {
      result = fail('encrypted', 'Encrypted ZIP entries are not supported.')
    } else if (entry.method !== METHOD_STORED && entry.method !== METHOD_DEFLATE) {
      result = fail('unsupported-compression', `ZIP compression method ${entry.method} is not supported.`)
    } else if (entry.problem === 'invalid-zip64') {
      result = fail('corrupt', 'Corrupt ZIP: ZIP64 size information is missing or invalid.')
    } else if (size === 0) {
      result = skip('empty')
    } else if (size > maxFileBytes || size > maxTotalBytes - totalBytes) {
      tooLargeCount++
      result = skip('too-large')
    } else {
      totalBytes += size
      try {
        json = await readJson(file, entry, directory.directoryOffset, signal, pause)
        result = { path, size, status: 'extracted' }
      } catch (error) {
        // Cancellation ends the whole run; it is never reported as a per-file failure
        if (isAbortError(error)) throw error
        const failure = describeFailure(error)
        result = fail(failure.reason, failure.error)
      }
    }
    if (check.safe) seenPaths.add(path)
    if (result.status === 'extracted') {
      await onFile({ path, size, json })
      json = undefined
    }

    files.push(result)
    if (result.status === 'extracted') extracted++
    else if (result.status === 'skipped') skipped++
    else {
      failed++
      if (failedPaths.length < MAX_LISTED_FAILURES) failedPaths.push(displayPath(result.path))
    }
    options.onProgress?.(index + 1, entries.length)
  }

  const warnings: string[] = []
  if (tooLargeCount > 0) warnings.push(`Skipped ${tooLargeCount} file(s) over the processing size limit.`)
  if (suspiciousPathCount > 0) {
    warnings.push(`${suspiciousPathCount} file(s) had unsafe, unreadable or duplicate names and were not processed.`)
  }
  if (failed > 0) {
    warnings.push(`${failed} file(s) could not be processed.`)
    warnings.push(`Failed paths: ${failedPaths.join(', ')}${failed > MAX_LISTED_FAILURES ? ', …' : ''}`)
  }

  return {
    files,
    summary: {
      extracted,
      skipped,
      failed,
      totalBytes,
      durationMs: Math.round(performance.now() - started),
    },
    warnings,
  }
}

/**
 * Extracts and parses every relevant JSON file and returns them all at once. Convenient for tests
 * and debugging; it retains every parsed file, so real exports should use extractZipJson().
 */
export async function processZip(file: File | Blob, options?: ProcessZipOptions): Promise<ZipProcessingResult> {
  const parsed: unknown[] = []
  const report = await extractZipJson(file, { ...options, onFile: ({ json }) => void parsed.push(json) })
  let next = 0
  const files = report.files.map((record): ZipFileResult =>
    record.status === 'extracted' ? { ...record, json: parsed[next++] } : record,
  )
  return { ...report, files }
}
