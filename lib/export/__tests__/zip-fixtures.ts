// Hand-assembled in-memory ZIP archives, so tests can produce the malformed and unusual
// layouts (ZIP64, data descriptors, mismatched headers, bad names) that zipSync never writes.
import { deflateSync } from 'fflate'
import { crc32 } from '../inspect-zip'

const encoder = new TextEncoder()
const bytesOf = (value: string | Uint8Array) => (typeof value === 'string' ? encoder.encode(value) : value)

export type FixtureEntry = {
  readonly name: string | Uint8Array
  /** Uncompressed contents. */
  readonly data?: string | Uint8Array
  /** Compression method written to both headers. Default: DEFLATE (8). */
  readonly method?: number
  /** Replaces the compressed bytes (defaults to deflateSync(data) or the raw data). */
  readonly compressed?: Uint8Array
  /** General-purpose flags. Default: UTF-8 name flag (0x0800). */
  readonly flags?: number
  /** Central-directory overrides (defaults are the true values). */
  readonly crc?: number
  readonly size?: number
  readonly compressedSize?: number
  readonly localOffset?: number
  /** Set flag bit 3, zero the local CRC/sizes and write a data descriptor after the data. */
  readonly dataDescriptor?: boolean
  /** Write 0xffffffff sentinels in the central record plus a ZIP64 extra field. */
  readonly zip64?: boolean
  /** With zip64: replaces the whole extra field (an empty array omits it). */
  readonly zip64Extra?: Uint8Array
  /** Local-header overrides. */
  readonly local?: {
    readonly signature?: number
    readonly flags?: number
    readonly method?: number
    readonly crc?: number
    readonly name?: string | Uint8Array
  }
}

export type FixtureLayout = {
  readonly centralOffset: number
  readonly centralSize: number
  readonly eocd: number
  readonly zip64Eocd?: number
  readonly locator?: number
}

export type FixtureOptions = {
  readonly comment?: string | Uint8Array
  /** Write ZIP64 end records and 0xffff/0xffffffff sentinels in the classic EOCD. */
  readonly zip64?: boolean
  /** Mutate the finished archive, e.g. to corrupt an end-record field. */
  readonly tamper?: (view: DataView, layout: FixtureLayout) => void
}

function record(size: number, fill: (view: DataView) => void, ...tail: Uint8Array[]): Uint8Array {
  const head = new Uint8Array(size)
  fill(new DataView(head.buffer))
  return concat([head, ...tail])
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

export function buildZip(entries: readonly FixtureEntry[], options: FixtureOptions = {}): Uint8Array {
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0

  for (const entry of entries) {
    const name = bytesOf(entry.name)
    const data = bytesOf(entry.data ?? '')
    const method = entry.method ?? 8
    const compressed = entry.compressed ?? (method === 8 ? deflateSync(data) : data)
    const crc = entry.crc ?? crc32(data)
    const size = entry.size ?? data.length
    const compressedSize = entry.compressedSize ?? compressed.length
    const flags = (entry.flags ?? 0x0800) | (entry.dataDescriptor ? 0x0008 : 0)
    const local = entry.local ?? {}
    const localName = bytesOf(local.name ?? name)
    const localOffset = entry.localOffset ?? offset

    const header = record(
      30,
      (v) => {
        v.setUint32(0, local.signature ?? 0x04034b50, true)
        v.setUint16(4, entry.zip64 ? 45 : 20, true)
        v.setUint16(6, local.flags ?? flags, true)
        v.setUint16(8, local.method ?? method, true)
        if (!entry.dataDescriptor) {
          v.setUint32(14, local.crc ?? crc, true)
          v.setUint32(18, entry.zip64 ? 0xffffffff : compressedSize, true)
          v.setUint32(22, entry.zip64 ? 0xffffffff : size, true)
        }
        v.setUint16(26, localName.length, true)
      },
      localName,
    )
    parts.push(header, compressed)
    offset += header.length + compressed.length
    if (entry.dataDescriptor) {
      const descriptor = record(16, (v) => {
        v.setUint32(0, 0x08074b50, true)
        v.setUint32(4, crc, true)
        v.setUint32(8, compressedSize, true)
        v.setUint32(12, size, true)
      })
      parts.push(descriptor)
      offset += descriptor.length
    }

    const extra = !entry.zip64
      ? new Uint8Array(0)
      : (entry.zip64Extra ??
        record(28, (v) => {
          v.setUint16(0, 0x0001, true)
          v.setUint16(2, 24, true)
          v.setBigUint64(4, BigInt(size), true)
          v.setBigUint64(12, BigInt(compressedSize), true)
          v.setBigUint64(20, BigInt(localOffset), true)
        }))
    central.push(
      record(
        46,
        (v) => {
          v.setUint32(0, 0x02014b50, true)
          v.setUint16(4, 45, true)
          v.setUint16(6, entry.zip64 ? 45 : 20, true)
          v.setUint16(8, flags, true)
          v.setUint16(10, method, true)
          v.setUint32(16, crc, true)
          v.setUint32(20, entry.zip64 ? 0xffffffff : compressedSize, true)
          v.setUint32(24, entry.zip64 ? 0xffffffff : size, true)
          v.setUint16(28, name.length, true)
          v.setUint16(30, extra.length, true)
          v.setUint32(42, entry.zip64 ? 0xffffffff : localOffset, true)
        },
        name,
        extra,
      ),
    )
  }

  const centralBytes = concat(central)
  const centralOffset = offset
  parts.push(centralBytes)
  offset += centralBytes.length

  let zip64Eocd: number | undefined
  let locator: number | undefined
  if (options.zip64) {
    zip64Eocd = offset
    parts.push(
      record(56, (v) => {
        v.setUint32(0, 0x06064b50, true)
        v.setBigUint64(4, BigInt(44), true)
        v.setUint16(12, 45, true)
        v.setUint16(14, 45, true)
        v.setBigUint64(24, BigInt(entries.length), true)
        v.setBigUint64(32, BigInt(entries.length), true)
        v.setBigUint64(40, BigInt(centralBytes.length), true)
        v.setBigUint64(48, BigInt(centralOffset), true)
      }),
    )
    offset += 56
    locator = offset
    parts.push(
      record(20, (v) => {
        v.setUint32(0, 0x07064b50, true)
        v.setBigUint64(8, BigInt(zip64Eocd ?? 0), true)
        v.setUint32(16, 1, true)
      }),
    )
    offset += 20
  }

  const comment = bytesOf(options.comment ?? '')
  const eocd = offset
  parts.push(
    record(
      22,
      (v) => {
        v.setUint32(0, 0x06054b50, true)
        v.setUint16(8, options.zip64 ? 0xffff : entries.length, true)
        v.setUint16(10, options.zip64 ? 0xffff : entries.length, true)
        v.setUint32(12, options.zip64 ? 0xffffffff : centralBytes.length, true)
        v.setUint32(16, options.zip64 ? 0xffffffff : centralOffset, true)
        v.setUint16(20, comment.length, true)
      },
      comment,
    ),
  )

  const archive = concat(parts)
  options.tamper?.(new DataView(archive.buffer), {
    centralOffset,
    centralSize: centralBytes.length,
    eocd,
    zip64Eocd,
    locator,
  })
  return archive
}

export const toBlob = (bytes: Uint8Array) => new Blob([bytes])
