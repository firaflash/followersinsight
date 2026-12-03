import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.restoreAllMocks()
})
import { zipSync, strToU8 } from 'fflate'
import { crc32, inspectZip, listZipEntries, readZipDirectory } from '../inspect-zip'
import { buildZip, toBlob } from './zip-fixtures'

const file = (bytes: Uint8Array, name = 'export.zip') => new File([bytes], name)

describe('crc32', () => {
  it('matches the standard check value and continues across chunks', () => {
    const data = strToU8('123456789')
    expect(crc32(data)).toBe(0xcbf43926)
    expect(crc32(data.subarray(4), crc32(data.subarray(0, 4)))).toBe(0xcbf43926)
    expect(crc32(new Uint8Array())).toBe(0)
  })
})

describe('readZipDirectory', () => {
  it('returns entries in archive order with metadata and directory flags', async () => {
    const zip = buildZip([
      { name: 'b/', data: '', method: 0 },
      { name: 'b/z.json', data: '{"z":1}' },
      { name: 'a.json', data: '[]', method: 0 },
    ])
    const { entries, directoryOffset } = await readZipDirectory(toBlob(zip))

    expect(entries.map((e) => [e.name, e.isDirectory, e.method, e.size])).toEqual([
      ['b/', true, 0, 0],
      ['b/z.json', false, 8, 7],
      ['a.json', false, 0, 2],
    ])
    expect(entries[1].crc32).toBe(crc32(strToU8('{"z":1}')))
    expect(directoryOffset).toBeGreaterThan(entries[2].localOffset)
  })

  it('finds the end record past a ZIP comment that contains a fake end signature', async () => {
    const fakeEocd = new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...new Array<number>(18).fill(0)])
    const comment = new Uint8Array([...strToU8('note '), ...fakeEocd, ...strToU8(' end')])
    const names = await listZipEntries(toBlob(buildZip([{ name: 'a.json', data: '{}' }], { comment })))
    expect(names).toEqual(['a.json'])
  })

  it('reads ZIP64 end records and per-entry ZIP64 extra fields', async () => {
    const zip = buildZip(
      [
        { name: 'one.json', data: '{"n":1}', zip64: true },
        { name: 'two.json', data: '{"n":2}', method: 0, zip64: true },
      ],
      { zip64: true },
    )
    const { entries } = await readZipDirectory(toBlob(zip))

    expect(entries.map((e) => [e.name, e.size, e.problem])).toEqual([
      ['one.json', 7, undefined],
      ['two.json', 7, undefined],
    ])
    expect(entries[1].localOffset).toBeGreaterThan(0)
  })

  it('flags an entry whose ZIP64 sentinel has no ZIP64 extra field', async () => {
    const zip = buildZip([{ name: 'a.json', data: '{}', zip64: true, zip64Extra: new Uint8Array() }])
    const { entries } = await readZipDirectory(toBlob(zip))
    expect(entries[0].problem).toBe('invalid-zip64')
  })

  it('flags an entry whose ZIP64 extra field is too short', async () => {
    const short = new Uint8Array([0x01, 0x00, 0x08, 0x00, 7, 0, 0, 0, 0, 0, 0, 0])
    const zip = buildZip([{ name: 'a.json', data: '{}', zip64: true, zip64Extra: short }])
    const { entries } = await readZipDirectory(toBlob(zip))
    expect(entries[0].problem).toBe('invalid-zip64')
  })

  it('rejects ZIP64 sentinels without a ZIP64 locator', async () => {
    const zip = buildZip([{ name: 'a.json', data: '{}' }], {
      tamper: (v, l) => v.setUint16(l.eocd + 10, 0xffff, true),
    })
    await expect(readZipDirectory(toBlob(zip))).rejects.toThrow('Unsupported ZIP layout.')
  })

  it('rejects a ZIP64 locator that points outside the archive', async () => {
    const zip = buildZip([{ name: 'a.json', data: '{}' }], {
      zip64: true,
      tamper: (v, l) => v.setBigUint64((l.locator ?? 0) + 8, BigInt(2 ** 40), true),
    })
    await expect(readZipDirectory(toBlob(zip))).rejects.toThrow('Unsupported ZIP layout.')
  })

  it('rejects a ZIP64 end record with the wrong signature', async () => {
    const zip = buildZip([{ name: 'a.json', data: '{}' }], {
      zip64: true,
      tamper: (v, l) => v.setUint32(l.zip64Eocd ?? 0, 0, true),
    })
    await expect(readZipDirectory(toBlob(zip))).rejects.toThrow('Unsupported ZIP layout.')
  })

  it('rejects multi-disk archives', async () => {
    const zip = buildZip([{ name: 'a.json', data: '{}' }], { tamper: (v, l) => v.setUint16(l.eocd + 4, 1, true) })
    await expect(readZipDirectory(toBlob(zip))).rejects.toThrow('Multi-part')
  })

  it('rejects a central directory that overlaps the end record', async () => {
    const zip = buildZip([{ name: 'a.json', data: '{}' }], {
      tamper: (v, l) => v.setUint32(l.eocd + 16, l.centralOffset + 10, true),
    })
    await expect(readZipDirectory(toBlob(zip))).rejects.toThrow('out of bounds')
  })

  it('rejects an entry count the directory cannot hold', async () => {
    const zip = buildZip([{ name: 'a.json', data: '{}' }], {
      tamper: (v, l) => (v.setUint16(l.eocd + 8, 50, true), v.setUint16(l.eocd + 10, 50, true)),
    })
    await expect(readZipDirectory(toBlob(zip))).rejects.toThrow('entry count')
  })

  it('rejects an entry count that stops short of the directory', async () => {
    const zip = buildZip(
      [
        { name: 'a.json', data: '{}' },
        { name: 'b.json', data: '{}' },
      ],
      { tamper: (v, l) => (v.setUint16(l.eocd + 8, 1, true), v.setUint16(l.eocd + 10, 1, true)) },
    )
    await expect(readZipDirectory(toBlob(zip))).rejects.toThrow('entry count does not match')
  })

  it('rejects a truncated central-directory entry', async () => {
    const zip = buildZip([{ name: 'a.json', data: '{}' }], {
      tamper: (v, l) => v.setUint16(l.centralOffset + 28, 500, true),
    })
    await expect(readZipDirectory(toBlob(zip))).rejects.toThrow('truncated')
  })

  it('rejects data that is not a ZIP archive', async () => {
    await expect(readZipDirectory(new Blob(['hello']))).rejects.toThrow('Not a readable ZIP archive.')
    await expect(readZipDirectory(new Blob([new Uint8Array(4096)]))).rejects.toThrow('Not a readable ZIP archive.')
  })

  it('flags names that claim UTF-8 but are not, and decodes legacy names as CP437', async () => {
    const invalid = new Uint8Array([0x61, 0xff, 0x2e, 0x6a, 0x73, 0x6f, 0x6e])
    const legacy = new Uint8Array([0x82, 0x2e, 0x6a, 0x73, 0x6f, 0x6e]) // "é.json" in CP437
    const { entries } = await readZipDirectory(
      toBlob(
        buildZip([
          { name: invalid, data: '{}' },
          { name: legacy, data: '{}', flags: 0 },
        ]),
      ),
    )
    expect(entries[0].problem).toBe('invalid-name')
    expect(entries[1].name).toBe('é.json')
    expect(entries[1].problem).toBeUndefined()
  })

  it('rejects an already-aborted signal with AbortError', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      readZipDirectory(toBlob(buildZip([{ name: 'a.json', data: '{}' }])), { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('readZipDirectory cancellation', () => {
  it('stops parsing a large central directory when aborted mid-way', async () => {
    const files: Record<string, Uint8Array> = {}
    for (let i = 0; i < 5000; i++) files[`media/${i}.jpg`] = new Uint8Array()
    const blob = new Blob([zipSync(files)])
    const controller = new AbortController()
    const original = Blob.prototype.slice
    let calls = 0
    vi.spyOn(Blob.prototype, 'slice').mockImplementation(function (this: Blob, ...args) {
      // 1: end records, 2: the central directory itself
      if (++calls === 2) controller.abort()
      return original.apply(this, args)
    })
    await expect(readZipDirectory(blob, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('inspectZip', () => {
  it('recognizes a wrapped Instagram export and ignores directory entries', async () => {
    const zip = zipSync({
      'instagram-me-2024/': new Uint8Array(),
      'instagram-me-2024/connections/followers_and_following/followers_1.json': strToU8('[]'),
      'instagram-me-2024/connections/followers_and_following/following.json': strToU8('{}'),
      'instagram-me-2024/your_instagram_activity/messages/inbox/friend_1/message_1.json': strToU8('{}'),
      'instagram-me-2024/media/posts/1.jpg': strToU8('jpg'),
    })
    const result = await inspectZip(file(zip))

    expect(result).toMatchObject({
      entryCount: 4,
      jsonCount: 3,
      format: 'json',
      isInstagram: true,
      found: { followers: true, following: true, messages: true, likes: false },
    })
  })
})
