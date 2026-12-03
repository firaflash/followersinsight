// Reads only the ZIP's file index (central directory) in the browser.
// No file contents are decompressed, parsed or sent anywhere.
//
// readZipDirectory() is the single ZIP metadata parser in the app: inspectZip() uses it for the
// upload preview and processZip() (zip-processing.ts) uses it to locate entries for extraction.

export interface ZipInspection {
  entryCount: number
  jsonCount: number
  htmlCount: number
  format: 'json' | 'html' | 'mixed' | 'unknown'
  isInstagram: boolean
  found: {
    followers: boolean
    following: boolean
    likes: boolean
    comments: boolean
    messages: boolean
    saved: boolean
  }
}

/** One central-directory record. All numbers are validated safe integers. */
export type ZipEntry = {
  /** Decoded name exactly as stored (may contain `\`, `..`, a leading `/`, …). */
  readonly name: string
  /** Raw name bytes: a view into the central-directory buffer, used to check the local header. */
  readonly rawName: Uint8Array
  readonly isDirectory: boolean
  readonly flags: number
  readonly method: number
  readonly crc32: number
  readonly compressedSize: number
  readonly size: number
  readonly localOffset: number
  /**
   * Set when this record's metadata can't be trusted (undecodable name, missing ZIP64 field).
   * The archive as a whole is still readable; consumers must not extract such an entry.
   */
  readonly problem?: 'invalid-name' | 'invalid-zip64'
}

export type ZipDirectory = {
  /** Entries in central-directory order, directories included. */
  readonly entries: readonly ZipEntry[]
  /** Where the central directory starts; every entry's data must end before it. */
  readonly directoryOffset: number
}

export type ReadZipDirectoryOptions = {
  readonly signal?: AbortSignal
}

const EOCD_SIG = 0x06054b50
const ZIP64_LOCATOR_SIG = 0x07064b50
const ZIP64_EOCD_SIG = 0x06064b50
const CEN_SIG = 0x02014b50
const EOCD_MIN = 22
const ZIP64_LOCATOR_SIZE = 20
const ZIP64_EOCD_SIZE = 56
const CEN_HEADER = 46
const MAX_COMMENT = 65535
const MAX_DIRECTORY_BYTES = 128 * 1024 * 1024
const FLAG_UTF8 = 0x0800
const EXTRA_ZIP64 = 0x0001
const EXTRA_UNICODE_PATH = 0x7075
const U16_MAX = 0xffff
const U32_MAX = 0xffffffff

// ---------- shared helpers (also used by zip-processing.ts) ----------

export function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

const YIELD_AFTER_MS = 12

/**
 * Returns a function to call inside long loops. It checks for cancellation every call and only
 * yields to the event loop once ~12 ms of continuous work have passed. Yielding per item instead
 * costs ≥1 ms (≥4 ms in browsers once timers nest) per item, which dominated large archives.
 */
export function createYielder(signal: AbortSignal | undefined): () => Promise<void> {
  let sliceStart = performance.now()
  return async () => {
    throwIfAborted(signal)
    if (performance.now() - sliceStart < YIELD_AFTER_MS) return
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    throwIfAborted(signal)
    sliceStart = performance.now()
  }
}

async function readBytes(file: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await file.slice(start, end).arrayBuffer())
}

function toSafeInt(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Unsupported ZIP layout.')
  return Number(value)
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

/** CRC-32 (ZIP/IEEE). Pass the previous result as `crc` to continue over another chunk. */
export function crc32(bytes: Uint8Array, crc = 0): number {
  let c = ~crc
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return ~c >>> 0
}

// Legacy ZIP encoding (used when the UTF-8 flag is absent and bytes aren't valid UTF-8)
const CP437_HIGH =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐' +
  '└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ '

function decodeCp437(bytes: Uint8Array): string {
  let out = ''
  for (const b of bytes) out += b < 0x80 ? String.fromCharCode(b) : CP437_HIGH[b - 0x80]
  return out
}

const utf8Strict = new TextDecoder('utf-8', { fatal: true })
const utf8Lossy = new TextDecoder('utf-8')

// Info-ZIP Unicode Path Extra Field (0x7075); only trusted if its CRC matches the raw name
function unicodePathFromExtra(extra: Uint8Array, rawName: Uint8Array): string | null {
  const dv = new DataView(extra.buffer, extra.byteOffset, extra.byteLength)
  let p = 0
  while (p + 4 <= dv.byteLength) {
    const id = dv.getUint16(p, true)
    const len = dv.getUint16(p + 2, true)
    const start = p + 4
    if (start + len > dv.byteLength) break
    if (id === EXTRA_UNICODE_PATH && len >= 5 && dv.getUint8(start) === 1) {
      if (dv.getUint32(start + 1, true) === crc32(rawName)) {
        try {
          return utf8Strict.decode(extra.subarray(start + 5, start + len))
        } catch {
          return null
        }
      }
    }
    p = start + len
  }
  return null
}

function decodeEntryName(rawName: Uint8Array, flags: number, extra: Uint8Array): { name: string; valid: boolean } {
  const unicode = unicodePathFromExtra(extra, rawName)
  if (unicode !== null) return { name: unicode, valid: true }
  try {
    // Flag bit 11 says UTF-8; many tools also write UTF-8 without the flag, so try it either way
    return { name: utf8Strict.decode(rawName), valid: true }
  } catch {
    // The entry claims UTF-8 but isn't: keep a readable (lossy) name and flag the entry
    if (flags & FLAG_UTF8) return { name: utf8Lossy.decode(rawName), valid: false }
    return { name: decodeCp437(rawName), valid: true }
  }
}

// ---------- central directory ----------

type DirectoryLocation = { offset: number; size: number; count: number }

async function locateCentralDirectory(file: Blob): Promise<DirectoryLocation> {
  if (!Number.isSafeInteger(file.size) || file.size < EOCD_MIN) throw new Error('Not a readable ZIP archive.')

  const tailStart = Math.max(0, file.size - (MAX_COMMENT + EOCD_MIN + ZIP64_LOCATOR_SIZE))
  const tail = await readBytes(file, tailStart, file.size)

  // Scan backwards, but accept only a candidate whose comment length lands exactly on EOF,
  // so a signature embedded inside the ZIP comment can't be mistaken for the real record.
  let eocd = -1
  for (let i = tail.byteLength - EOCD_MIN; i >= 0; i--) {
    if (tail.getUint32(i, true) !== EOCD_SIG) continue
    const commentLen = tail.getUint16(i + 20, true)
    if (i + EOCD_MIN + commentLen === tail.byteLength) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('Not a readable ZIP archive.')

  const diskNo = tail.getUint16(eocd + 4, true)
  const cdDisk = tail.getUint16(eocd + 6, true)
  if ((diskNo !== 0 && diskNo !== U16_MAX) || (cdDisk !== 0 && cdDisk !== U16_MAX)) {
    throw new Error('Multi-part ZIP archives are not supported.')
  }

  let diskCount = tail.getUint16(eocd + 8, true)
  let count = tail.getUint16(eocd + 10, true)
  let size = tail.getUint32(eocd + 12, true)
  let offset = tail.getUint32(eocd + 16, true)
  // The central directory must end where the record that describes it begins
  let directoryLimit = tailStart + eocd

  const needsZip64 =
    diskCount === U16_MAX || count === U16_MAX || size === U32_MAX || offset === U32_MAX
  if (needsZip64) {
    const locator = eocd - ZIP64_LOCATOR_SIZE
    if (locator < 0 || tail.getUint32(locator, true) !== ZIP64_LOCATOR_SIG) {
      throw new Error('Unsupported ZIP layout.')
    }
    // Some writers record 0 instead of 1 for "total number of disks"; both mean a single file
    if (tail.getUint32(locator + 4, true) !== 0 || tail.getUint32(locator + 16, true) > 1) {
      throw new Error('Multi-part ZIP archives are not supported.')
    }
    const zip64Offset = toSafeInt(tail.getBigUint64(locator + 8, true))
    if (zip64Offset + ZIP64_EOCD_SIZE > tailStart + locator) throw new Error('Unsupported ZIP layout.')

    const zip64 = await readBytes(file, zip64Offset, zip64Offset + ZIP64_EOCD_SIZE)
    if (zip64.getUint32(0, true) !== ZIP64_EOCD_SIG) throw new Error('Unsupported ZIP layout.')
    if (zip64.getUint32(16, true) !== 0 || zip64.getUint32(20, true) !== 0) {
      throw new Error('Multi-part ZIP archives are not supported.')
    }
    diskCount = toSafeInt(zip64.getBigUint64(24, true))
    count = toSafeInt(zip64.getBigUint64(32, true))
    size = toSafeInt(zip64.getBigUint64(40, true))
    offset = toSafeInt(zip64.getBigUint64(48, true))
    directoryLimit = zip64Offset
  }

  if (diskCount !== count) throw new Error('Multi-part ZIP archives are not supported.')
  if (size > MAX_DIRECTORY_BYTES) throw new Error('This archive has an unusually large file index.')
  if (offset > directoryLimit || size > directoryLimit - offset) {
    throw new Error('Corrupt ZIP: file index is out of bounds.')
  }
  // Each entry needs at least CEN_HEADER bytes, so an inflated count can't be legitimate
  if (count > Math.floor(size / CEN_HEADER)) {
    throw new Error('Corrupt ZIP: entry count does not match index.')
  }

  return { offset, size, count }
}

/**
 * Parses the central directory without touching any entry data. Throws for archives that are
 * structurally unreadable; per-entry metadata problems are reported through `ZipEntry.problem`.
 */
export async function readZipDirectory(file: Blob, options?: ReadZipDirectoryOptions): Promise<ZipDirectory> {
  const signal = options?.signal
  throwIfAborted(signal)
  const { offset, size, count } = await locateCentralDirectory(file)
  throwIfAborted(signal)
  const buffer = await file.slice(offset, offset + size).arrayBuffer()
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  const entries: ZipEntry[] = []
  const pause = createYielder(signal)

  let pos = 0
  for (let index = 0; index < count; index++) {
    if ((index & 1023) === 1023) await pause()
    if (pos + CEN_HEADER > view.byteLength || view.getUint32(pos, true) !== CEN_SIG) {
      throw new Error('Corrupt ZIP: file index is damaged or incomplete.')
    }
    const flags = view.getUint16(pos + 8, true)
    const method = view.getUint16(pos + 10, true)
    const crc = view.getUint32(pos + 16, true)
    let compressedSize = view.getUint32(pos + 20, true)
    let entrySize = view.getUint32(pos + 24, true)
    const nameLen = view.getUint16(pos + 28, true)
    const extraLen = view.getUint16(pos + 30, true)
    const commentLen = view.getUint16(pos + 32, true)
    let disk = view.getUint16(pos + 34, true)
    let localOffset = view.getUint32(pos + 42, true)
    const end = pos + CEN_HEADER + nameLen + extraLen + commentLen
    if (end > view.byteLength) throw new Error('Corrupt ZIP: file index entry is truncated.')

    const nameStart = pos + CEN_HEADER
    const extraStart = nameStart + nameLen
    const rawName = bytes.subarray(nameStart, extraStart)
    const extra = bytes.subarray(extraStart, extraStart + extraLen)
    const decoded = decodeEntryName(rawName, flags, extra)

    // ZIP64 extended information: only the fields whose 32/16-bit value is a sentinel are present,
    // in this fixed order. A sentinel without its ZIP64 value leaves the entry unusable.
    let zip64Valid = true
    const needsSize = entrySize === U32_MAX
    const needsCompressed = compressedSize === U32_MAX
    const needsOffset = localOffset === U32_MAX
    const needsDisk = disk === U16_MAX
    if (needsSize || needsCompressed || needsOffset || needsDisk) {
      zip64Valid = false
      let p = extraStart
      const extraEnd = extraStart + extraLen
      while (p + 4 <= extraEnd) {
        const id = view.getUint16(p, true)
        const len = view.getUint16(p + 2, true)
        const data = p + 4
        if (data + len > extraEnd) break
        if (id === EXTRA_ZIP64) {
          const needed = (needsSize ? 8 : 0) + (needsCompressed ? 8 : 0) + (needsOffset ? 8 : 0) + (needsDisk ? 4 : 0)
          if (len >= needed) {
            let v = data
            try {
              if (needsSize) {
                entrySize = toSafeInt(view.getBigUint64(v, true))
                v += 8
              }
              if (needsCompressed) {
                compressedSize = toSafeInt(view.getBigUint64(v, true))
                v += 8
              }
              if (needsOffset) {
                localOffset = toSafeInt(view.getBigUint64(v, true))
                v += 8
              }
              if (needsDisk) disk = view.getUint32(v, true)
              zip64Valid = true
            } catch {
              // Values beyond 2^53 can't be real offsets in a browser File; leave the entry invalid
            }
          }
          break
        }
        p = data + len
      }
    }
    if (zip64Valid && disk !== 0) throw new Error('Multi-part ZIP archives are not supported.')

    const lastChar = decoded.name.charAt(decoded.name.length - 1)
    entries.push({
      name: decoded.name,
      rawName,
      isDirectory: lastChar === '/' || lastChar === '\\',
      flags,
      method,
      crc32: crc,
      compressedSize,
      size: entrySize,
      localOffset,
      ...(!decoded.valid ? { problem: 'invalid-name' as const } : !zip64Valid ? { problem: 'invalid-zip64' as const } : {}),
    })
    pos = end
  }
  // A count that stops short of the directory usually means a truncated 16-bit count (>65535
  // entries written without ZIP64); silently ignoring the rest would hide files.
  if (pos !== view.byteLength) throw new Error('Corrupt ZIP: entry count does not match index.')

  return { entries, directoryOffset: offset }
}

export async function listZipEntries(file: Blob, options?: ReadZipDirectoryOptions): Promise<string[]> {
  const { entries } = await readZipDirectory(file, options)
  return entries.map((entry) => entry.name)
}

// ---------- path matching ----------

function toSegments(name: string): string[] {
  return name
    .replace(/\\/g, '/')
    .toLowerCase()
    .split('/')
    .filter((s) => s !== '' && s !== '.')
}

// Matches e.g. followers.json, followers_1.json, followers_2.html (basename only, anchored)
const exportFile = (...stems: string[]) =>
  new RegExp(`^(?:${stems.join('|')})(?:_\\d+)?\\.(?:json|html)$`)

const RE = {
  followers: exportFile('followers'),
  following: exportFile('following'),
  likes: exportFile('liked_posts', 'post_likes', 'story_likes'),
  comments: exportFile('post_comments', 'reel_comments', 'liked_comments'),
  saved: exportFile('saved_posts', 'saved_collections'),
}

function hasSequence(segments: string[], seq: string[]): boolean {
  for (let i = 0; i + seq.length <= segments.length; i++) {
    if (seq.every((s, j) => segments[i + j] === s)) return true
  }
  return false
}

const INSTAGRAM_DIRS = new Set(['your_instagram_activity', 'instagram_activity', 'connections', 'personal_information'])

export async function inspectZip(file: File, options?: ReadZipDirectoryOptions): Promise<ZipInspection> {
  const { entries } = await readZipDirectory(file, options)
  const paths = entries
    .filter((entry) => !entry.isDirectory)
    .map((entry) => toSegments(entry.name))
    .filter((s) => s.length > 0)
  const basename = (s: string[]) => s[s.length - 1]
  const any = (test: (s: string[]) => boolean) => paths.some(test)

  const jsonCount = paths.filter((s) => basename(s).endsWith('.json')).length
  const htmlCount = paths.filter((s) => basename(s).endsWith('.html')).length

  const found = {
    followers: any((s) => RE.followers.test(basename(s))),
    following: any((s) => RE.following.test(basename(s))),
    likes: any((s) => RE.likes.test(basename(s))),
    comments: any((s) => RE.comments.test(basename(s))),
    messages: any(
      (s) => hasSequence(s, ['messages', 'inbox']) || hasSequence(s, ['your_instagram_activity', 'messages']),
    ),
    saved: any((s) => RE.saved.test(basename(s))),
  }

  const format: ZipInspection['format'] =
    jsonCount > 0 && htmlCount > 0 ? 'mixed' : jsonCount > 0 ? 'json' : htmlCount > 0 ? 'html' : 'unknown'

  return {
    entryCount: paths.length,
    jsonCount,
    htmlCount,
    format,
    isInstagram:
      found.followers ||
      found.following ||
      any((s) => s.slice(0, -1).some((seg) => INSTAGRAM_DIRS.has(seg))),
    found,
  }
}
