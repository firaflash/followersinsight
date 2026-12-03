import { afterEach, describe, expect, it, vi } from 'vitest'
import { Inflate, deflateSync, zipSync } from 'fflate'
import { extractZipJson, processZip, type ExtractedJsonFile, type ZipFileResult } from '../zip-processing'
import { buildZip, toBlob, type FixtureEntry } from './zip-fixtures'

const encoder = new TextEncoder()

function makeZip(entries: Record<string, string>): Blob {
  const files: Record<string, Uint8Array> = {}
  for (const [path, contents] of Object.entries(entries)) files[path] = encoder.encode(contents)
  return new Blob([zipSync(files)])
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('processZip', () => {
  it('extracts two JSON files and reports counts and bytes', async () => {
    const result = await processZip(makeZip({ 'first.json': '{"n":1}', 'second.json': '{"n":2}' }))

    expect(result.files).toEqual([
      { path: 'first.json', size: 7, status: 'extracted', json: { n: 1 } },
      { path: 'second.json', size: 7, status: 'extracted', json: { n: 2 } },
    ])
    expect(result.summary).toMatchObject({ extracted: 2, skipped: 0, failed: 0, totalBytes: 14 })
  })

  it('skips images as not-json', async () => {
    const push = vi.spyOn(Inflate.prototype, 'push')
    const result = await processZip(makeZip({ 'followers.json': '[]', 'media/profile.jpg': 'image' }))

    expect(result.files.map(({ path, status, reason }) => ({ path, status, reason }))).toEqual([
      { path: 'followers.json', status: 'extracted', reason: undefined },
      { path: 'media/profile.jpg', status: 'skipped', reason: 'not-json' },
    ])
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('fails malformed JSON without stopping other files', async () => {
    const result = await processZip(makeZip({ 'bad.json': '{"a":', 'good.json': '{"ok":true}' }))

    expect(result.summary).toMatchObject({ extracted: 1, failed: 1, totalBytes: 16 })
    expect(result.files[0]).toMatchObject({ path: 'bad.json', status: 'failed' })
    expect(result.files[1]).toMatchObject({ path: 'good.json', status: 'extracted', json: { ok: true } })
    expect(result.warnings.join(' ')).toContain('bad.json')
    expect(result.warnings.join(' ')).toContain('1 file(s)')
  })

  it('skips oversized JSON without decompressing it', async () => {
    const push = vi.spyOn(Inflate.prototype, 'push')
    const result = await processZip(makeZip({ 'large.json': '{"value":"too large"}' }), { maxFileBytes: 4 })

    expect(result.files[0]).toMatchObject({
      path: 'large.json',
      status: 'skipped',
      reason: 'too-large',
    })
    expect(result.summary).toMatchObject({ skipped: 1, totalBytes: 0 })
    expect(result.warnings.join(' ')).toContain('1 file(s)')
    expect(push).not.toHaveBeenCalled()
  })

  it('rejects an already-aborted signal with AbortError', async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(processZip(makeZip({ 'file.json': '{}' }), { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
      message: 'Aborted',
    })
  })

  it('parses JSON with a leading UTF-8 BOM', async () => {
    const result = await processZip(makeZip({ 'bom.json': '\uFEFF{"ok":true}' }))

    expect(result.files[0]).toMatchObject({ status: 'extracted', json: { ok: true } })
  })

  it('skips empty JSON entries', async () => {
    const result = await processZip(new Blob([zipSync({ 'empty.json': new Uint8Array() })]))

    expect(result.files[0]).toEqual({ path: 'empty.json', size: 0, status: 'skipped', reason: 'empty' })
  })

  it('preserves a nested relative path', async () => {
    const result = await processZip(makeZip({ 'a/b/c.json': '{"value":1}' }))

    expect(result.files[0]).toMatchObject({ path: 'a/b/c.json', status: 'extracted' })
  })

  it('skips denylisted JSON paths without decompressing them', async () => {
    const push = vi.spyOn(Inflate.prototype, 'push')
    const result = await processZip(
      makeZip({
        'media/metadata.json': '{}',
        'your_instagram_activity/messages/inbox/thread/photos/data.json': '{}',
        'your_instagram_activity/messages/inbox/thread/videos/data.json': '{}',
        'your_instagram_activity/messages/inbox/thread/audio/data.json': '{}',
      }),
    )

    expect(result.files.every((entry) => entry.status === 'skipped' && entry.reason === 'irrelevant')).toBe(true)
    expect(push).not.toHaveBeenCalled()
  })

  it('enforces the total uncompressed budget across files', async () => {
    const push = vi.spyOn(Inflate.prototype, 'push')
    const result = await processZip(makeZip({ 'first.json': '1', 'second.json': 'true' }), {
      maxTotalBytes: 4,
    })

    expect(result.files[0]).toMatchObject({ path: 'first.json', status: 'extracted', json: 1 })
    expect(result.files[1]).toMatchObject({
      path: 'second.json',
      status: 'skipped',
      reason: 'too-large',
    })
    expect(result.summary).toMatchObject({ extracted: 1, skipped: 1, totalBytes: 1 })
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('preserves the archive entry order', async () => {
    const result = await processZip(makeZip({ 'z.json': '1', 'a.json': '2', 'm.json': '3' }))

    expect(result.files.map((entry) => entry.path)).toEqual(['z.json', 'a.json', 'm.json'])
  })

  it('calls progress once for each processed file', async () => {
    const onProgress = vi.fn()
    const result = await processZip(makeZip({ 'one.json': '1', 'two.json': '2' }), { onProgress })

    expect(onProgress).toHaveBeenCalledTimes(result.files.length)
    expect(onProgress.mock.calls).toEqual([[1, 2], [2, 2]])
  })
})

const summarize = (files: readonly ZipFileResult[]) => files.map(({ path, status, reason }) => ({ path, status, reason }))
const run = (entries: FixtureEntry[], options?: Parameters<typeof processZip>[1]) =>
  processZip(toBlob(buildZip(entries)), options)

describe('processZip: compression and integrity', () => {
  it('extracts stored and DEFLATE entries', async () => {
    const result = await run([
      { name: 'stored.json', data: '{"m":0}', method: 0 },
      { name: 'deflated.json', data: '{"m":8}', method: 8 },
    ])
    expect(result.files).toEqual([
      { path: 'stored.json', size: 7, status: 'extracted', json: { m: 0 } },
      { path: 'deflated.json', size: 7, status: 'extracted', json: { m: 8 } },
    ])
  })

  it('extracts stored and DEFLATE entries larger than one read chunk', async () => {
    const big = JSON.stringify(Array.from({ length: 30000 }, (_, i) => ({ i, v: `value-${i * 7919}` })))
    const result = await run([
      { name: 'stored.json', data: big, method: 0 },
      { name: 'deflated.json', data: big },
    ])
    expect(big.length).toBeGreaterThan(256 * 1024)
    expect(result.summary).toMatchObject({ extracted: 2, failed: 0, totalBytes: big.length * 2 })
  })

  it('extracts entries written with data descriptors', async () => {
    const result = await run([
      { name: 'dd.json', data: '{"dd":true}', dataDescriptor: true },
      { name: 'dd-stored.json', data: '[1]', method: 0, dataDescriptor: true },
    ])
    expect(result.files.map((f) => f.json)).toEqual([{ dd: true }, [1]])
  })

  it('extracts entries described by ZIP64 metadata', async () => {
    const zip = buildZip(
      [
        { name: 'a.json', data: '{"a":1}', zip64: true },
        { name: 'b.json', data: '{"b":2}', method: 0, zip64: true },
      ],
      { zip64: true },
    )
    const result = await processZip(toBlob(zip))
    expect(result.files.map((f) => f.json)).toEqual([{ a: 1 }, { b: 2 }])
  })

  it('fails an entry with missing ZIP64 metadata without reading it', async () => {
    const push = vi.spyOn(Inflate.prototype, 'push')
    const result = await run([
      { name: 'bad.json', data: '{}', zip64: true, zip64Extra: new Uint8Array() },
      { name: 'ok.json', data: '{}' },
    ])
    expect(summarize(result.files)).toEqual([
      { path: 'bad.json', status: 'failed', reason: 'corrupt' },
      { path: 'ok.json', status: 'extracted', reason: undefined },
    ])
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('fails an entry with an incorrect CRC-32 and keeps going', async () => {
    const result = await run([
      { name: 'bad.json', data: '{"x":1}', crc: 0x12345678, local: { crc: 0x12345678 } },
      { name: 'good.json', data: '{"x":2}' },
    ])
    expect(result.files[0]).toMatchObject({ status: 'failed', reason: 'corrupt', error: expect.stringContaining('CRC-32') })
    expect(result.files[1]).toMatchObject({ status: 'extracted', json: { x: 2 } })
  })

  it('fails an entry whose CRC-32 only disagrees in the data descriptor case', async () => {
    const result = await run([{ name: 'dd.json', data: '{}', crc: 1, dataDescriptor: true }])
    expect(result.files[0]).toMatchObject({ status: 'failed', reason: 'corrupt' })
  })

  it.each([
    ['compression method', { local: { method: 0 } }, 'compression method'],
    ['signature', { local: { signature: 0x11111111 } }, 'local file header is invalid'],
    ['file name', { local: { name: 'other.json' } }, 'file name differs'],
    ['CRC-32', { local: { crc: 7 } }, 'local file header differs'],
    ['encryption flag', { local: { flags: 0x0801 } }, 'encryption flag'],
  ] satisfies [string, Partial<FixtureEntry>, string][])('fails when the local header %s disagrees', async (_, override, message) => {
    const result = await run([{ name: 'a.json', data: '{"a":1}', ...override }])
    expect(result.files[0]).toMatchObject({ status: 'failed', reason: 'corrupt', error: expect.stringContaining(message) })
  })

  it('fails entries whose offsets or sizes point outside the entry data', async () => {
    const result = await run([
      { name: 'offset.json', data: '{}', localOffset: 1_000_000 },
      { name: 'into-directory.json', data: '{}', compressedSize: 5000, size: 2 },
      { name: 'stored-mismatch.json', data: '{}', method: 0, size: 3 },
    ])
    expect(summarize(result.files).map((f) => f.reason)).toEqual(['corrupt', 'corrupt', 'corrupt'])
    expect(result.files[0].error).toContain('out of bounds')
  })

  it('fails corrupted DEFLATE data', async () => {
    const result = await run([{ name: 'a.json', data: '{"a":1}', compressed: new Uint8Array([0xff, 0xff, 0xff, 0xff]) }])
    expect(result.files[0]).toMatchObject({ status: 'failed', reason: 'corrupt' })
  })

  it('fails when the decompressed size differs from the declared size', async () => {
    const result = await run([
      { name: 'larger.json', data: '{"long":"value"}', size: 4 },
      { name: 'smaller.json', data: '{}', size: 50 },
    ])
    expect(result.files.map((f) => f.error)).toEqual([
      expect.stringContaining('larger than declared'),
      expect.stringContaining('size does not match'),
    ])
  })

  it('stops inflating a decompression bomb as soon as it exceeds its declared size', async () => {
    const zeros = new Uint8Array(20 * 1024 * 1024)
    const push = vi.spyOn(Inflate.prototype, 'push')
    const result = await run([{ name: 'bomb.json', data: zeros, size: 100 }])

    expect(result.files[0]).toMatchObject({ status: 'failed', reason: 'corrupt', error: expect.stringContaining('larger than declared') })
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('rejects a declared size DEFLATE cannot produce before allocating it', async () => {
    const push = vi.spyOn(Inflate.prototype, 'push')
    const compressed = deflateSync(new TextEncoder().encode('{}'))
    const result = await run([{ name: 'a.json', data: '{}', compressed, size: compressed.length * 2000 }])

    expect(result.files[0]).toMatchObject({ status: 'failed', error: expect.stringContaining('impossible') })
    expect(push).not.toHaveBeenCalled()
  })

  it('skips an honest decompression bomb over the per-file limit without inflating it', async () => {
    const push = vi.spyOn(Inflate.prototype, 'push')
    const json = `[${'0,'.repeat(2 * 1024 * 1024)}0]`
    const result = await run([{ name: 'bomb.json', data: json }], { maxFileBytes: 1024 * 1024 })

    expect(result.files[0]).toMatchObject({ status: 'skipped', reason: 'too-large' })
    expect(push).not.toHaveBeenCalled()
  })

  it('extracts a file exactly at the per-file limit', async () => {
    const result = await run([{ name: 'a.json', data: '[1,2]' }], { maxFileBytes: 5 })
    expect(result.files[0]).toMatchObject({ status: 'extracted', json: [1, 2] })
  })

  it('fails encrypted entries and unsupported compression without reading them', async () => {
    const push = vi.spyOn(Inflate.prototype, 'push')
    const slice = vi.spyOn(Blob.prototype, 'slice')
    const result = await run([
      { name: 'secret.json', data: '{}', flags: 0x0801 },
      { name: 'bzip2.json', data: '{}', method: 12, compressed: new Uint8Array(8) },
    ])
    expect(summarize(result.files)).toEqual([
      { path: 'secret.json', status: 'failed', reason: 'encrypted' },
      { path: 'bzip2.json', status: 'failed', reason: 'unsupported-compression' },
    ])
    expect(result.summary.totalBytes).toBe(0)
    expect(push).not.toHaveBeenCalled()
    // Only the end records and the central directory are read
    expect(slice).toHaveBeenCalledTimes(2)
  })

  it('counts failed reads but not metadata-only failures in totalBytes', async () => {
    const result = await run([
      { name: 'bad.json', data: '{"a":', method: 0 },
      { name: '../escape.json', data: '{"b":1}' },
    ])
    expect(result.summary).toMatchObject({ failed: 2, totalBytes: 5 })
  })
})

describe('processZip: paths', () => {
  it('fails traversal, absolute and control-character paths instead of rewriting them', async () => {
    const result = await run([
      { name: '../evil.json', data: '{}' },
      { name: 'a/../../evil.json', data: '{}' },
      { name: '/etc/passwd.json', data: '{}' },
      { name: 'C:\\Windows\\evil.json', data: '{}' },
      { name: 'bad\u0000name.json', data: '{}' },
      { name: 'evil.jpg/../..', data: '' },
    ])
    expect(summarize(result.files)).toEqual([
      { path: '../evil.json', status: 'failed', reason: 'unsafe-path' },
      { path: 'a/../../evil.json', status: 'failed', reason: 'unsafe-path' },
      { path: '/etc/passwd.json', status: 'failed', reason: 'unsafe-path' },
      { path: 'C:/Windows/evil.json', status: 'failed', reason: 'unsafe-path' },
      { path: 'bad\uFFFDname.json', status: 'failed', reason: 'unsafe-path' },
      { path: 'evil.jpg/../..', status: 'failed', reason: 'unsafe-path' },
    ])
    expect(result.warnings.join(' ')).toContain('6 file(s) had unsafe, unreadable or duplicate names')
  })

  it('normalizes Windows separators, "./" and repeated slashes', async () => {
    const result = await run([
      { name: 'dir\\sub\\a.json', data: '1' },
      { name: './b.json', data: '2' },
      { name: 'c//d.json', data: '3' },
    ])
    expect(result.files.map((f) => [f.path, f.status])).toEqual([
      ['dir/sub/a.json', 'extracted'],
      ['b.json', 'extracted'],
      ['c/d.json', 'extracted'],
    ])
  })

  it('keeps the first of duplicate paths and fails the rest', async () => {
    const result = await run([
      { name: 'a.json', data: '{"first":true}' },
      { name: 'a.json', data: '{"second":true}' },
      { name: 'dir\\b.json', data: '1' },
      { name: 'dir/b.json', data: '2' },
    ])
    expect(summarize(result.files)).toEqual([
      { path: 'a.json', status: 'extracted', reason: undefined },
      { path: 'a.json', status: 'failed', reason: 'duplicate-path' },
      { path: 'dir/b.json', status: 'extracted', reason: undefined },
      { path: 'dir/b.json', status: 'failed', reason: 'duplicate-path' },
    ])
    expect(result.files[0].json).toEqual({ first: true })
  })

  it('fails entries whose names are not valid UTF-8', async () => {
    const result = await run([{ name: new Uint8Array([0x61, 0xc3, 0x28, 0x2e, 0x6a, 0x73, 0x6f, 0x6e]), data: '{}' }])
    expect(result.files[0]).toMatchObject({ status: 'failed', reason: 'invalid-name' })
  })

  it('applies the denylist relative to a wrapper folder without hiding useful JSON', async () => {
    const push = vi.spyOn(Inflate.prototype, 'push')
    const root = 'instagram-me-2024-01-01'
    const result = await processZip(
      makeZip({
        [`${root}/connections/followers_and_following/followers_1.json`]: '[]',
        [`${root}/your_instagram_activity/media/posts_1.json`]: '[]',
        [`${root}/media/posts/202401/metadata.json`]: '{}',
        [`${root}/your_instagram_activity/messages/inbox/friend_1/photos/meta.json`]: '{}',
        [`${root}/your_instagram_activity/messages/inbox/friend_1/message_1.json`]: '{}',
      }),
    )
    expect(summarize(result.files).map((f) => [f.status, f.reason])).toEqual([
      ['extracted', undefined],
      ['extracted', undefined],
      ['skipped', 'irrelevant'],
      ['skipped', 'irrelevant'],
      ['extracted', undefined],
    ])
    expect(push).toHaveBeenCalledTimes(3)
  })

  it('does not treat a nested "media" folder as the media denylist', async () => {
    const result = await processZip(makeZip({ 'your_instagram_activity/media/stories.json': '[]' }))
    expect(result.files[0]).toMatchObject({ status: 'extracted' })
  })
})

describe('processZip: JSON decoding', () => {
  it('fails invalid UTF-8 content as invalid-json', async () => {
    const result = await run([{ name: 'a.json', data: new Uint8Array([0x22, 0xff, 0x22]) }])
    expect(result.files[0]).toMatchObject({ status: 'failed', reason: 'invalid-json', error: 'The file is not valid UTF-8 text.' })
  })

  it('does not copy file contents into JSON error messages', async () => {
    const result = await processZip(makeZip({ 'a.json': '{"password":"hunter2"' }))
    expect(result.files[0]).toMatchObject({ reason: 'invalid-json', error: 'The file is not valid JSON.' })
    expect(JSON.stringify(result)).not.toContain('hunter2')
  })
})

describe('processZip: cancellation', () => {
  const bigJson = () => JSON.stringify(Array.from({ length: 40000 }, (_, i) => ({ i, v: `v${i * 104729}` })))

  it('aborts during a DEFLATE entry with AbortError', async () => {
    const controller = new AbortController()
    const push = vi.spyOn(Inflate.prototype, 'push').mockImplementationOnce(function (this: Inflate, chunk, final) {
      controller.abort()
      push.mockRestore()
      return this.push(chunk, final)
    })
    const promise = run([{ name: 'big.json', data: bigJson() }], { signal: controller.signal })
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('aborts during a stored entry with AbortError', async () => {
    const controller = new AbortController()
    const blob = toBlob(buildZip([{ name: 'big.json', data: bigJson(), method: 0 }]))
    const original = Blob.prototype.slice
    let calls = 0
    vi.spyOn(Blob.prototype, 'slice').mockImplementation(function (this: Blob, ...args) {
      // 1: end records, 2: central directory, 3: local header, 4+: entry data
      if (++calls === 4) controller.abort()
      return original.apply(this, args)
    })
    await expect(processZip(blob, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('aborts between entries without reporting a failure', async () => {
    const controller = new AbortController()
    const onProgress = vi.fn((done: number) => {
      if (done === 1) controller.abort()
    })
    await expect(
      processZip(makeZip({ 'a.json': '1', 'b.json': '2' }), { signal: controller.signal, onProgress }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(onProgress).toHaveBeenCalledTimes(1)
  })

  it('aborts while reading a large central directory', async () => {
    const controller = new AbortController()
    const files: Record<string, Uint8Array> = {}
    for (let i = 0; i < 5000; i++) files[`media/${i}.jpg`] = new Uint8Array()
    const blob = new Blob([zipSync(files)])
    const original = Blob.prototype.slice
    let calls = 0
    vi.spyOn(Blob.prototype, 'slice').mockImplementation(function (this: Blob, ...args) {
      // 2: the central directory; the abort is noticed inside the entry loop
      if (++calls === 2) controller.abort()
      return original.apply(this, args)
    })
    const onProgress = vi.fn()
    await expect(processZip(blob, { signal: controller.signal, onProgress })).rejects.toMatchObject({ name: 'AbortError' })
    expect(onProgress).not.toHaveBeenCalled()
    expect(calls).toBe(2)
  })
})

describe('processZip: progress and order', () => {
  it('reports every non-directory entry in archive order, whatever its status', async () => {
    const onProgress = vi.fn()
    const zip = buildZip([
      { name: 'dir/', data: '', method: 0 },
      { name: 'dir/photo.jpg', data: 'jpg', method: 0 },
      { name: 'dir/z.json', data: '{' },
      { name: 'dir/a.json', data: '{}' },
    ])
    const result = await processZip(toBlob(zip), { onProgress })

    expect(summarize(result.files)).toEqual([
      { path: 'dir/photo.jpg', status: 'skipped', reason: 'not-json' },
      { path: 'dir/z.json', status: 'failed', reason: 'invalid-json' },
      { path: 'dir/a.json', status: 'extracted', reason: undefined },
    ])
    expect(onProgress.mock.calls).toEqual([[1, 3], [2, 3], [3, 3]])
    expect(result.summary).toMatchObject({ extracted: 1, skipped: 1, failed: 1 })
  })

  it('propagates an exception thrown by the progress callback', async () => {
    const onProgress = () => {
      throw new Error('ui exploded')
    }
    await expect(processZip(makeZip({ 'a.json': '1' }), { onProgress })).rejects.toThrow('ui exploded')
  })

  it('rejects structurally unreadable archives instead of returning per-file failures', async () => {
    await expect(processZip(new Blob(['not a zip at all, just text']))).rejects.toThrow('Not a readable ZIP archive.')
  })

  it('rejects invalid limit options', async () => {
    await expect(processZip(makeZip({}), { maxFileBytes: -1 })).rejects.toThrow(RangeError)
    await expect(processZip(makeZip({}), { maxTotalBytes: Number.NaN })).rejects.toThrow(RangeError)
  })
})

describe('extractZipJson', () => {
  const archive = () =>
    toBlob(
      buildZip([
        { name: 'b.json', data: '{"b":1}' },
        { name: 'photo.jpg', data: 'jpg', method: 0 },
        { name: 'bad.json', data: '{' },
        { name: 'a.json', data: '[2]', method: 0 },
      ]),
    )

  it('hands each parsed file to onFile in archive order and returns metadata only', async () => {
    const events: string[] = []
    const received: ExtractedJsonFile[] = []
    const result = await extractZipJson(archive(), {
      onFile: (file) => {
        events.push(`file:${file.path}`)
        received.push(file)
      },
      onProgress: (done) => events.push(`progress:${done}`),
    })

    expect(received).toEqual([
      { path: 'b.json', size: 7, json: { b: 1 } },
      { path: 'a.json', size: 3, json: [2] },
    ])
    expect(events).toEqual(['file:b.json', 'progress:1', 'progress:2', 'progress:3', 'file:a.json', 'progress:4'])
    expect(summarize(result.files)).toEqual([
      { path: 'b.json', status: 'extracted', reason: undefined },
      { path: 'photo.jpg', status: 'skipped', reason: 'not-json' },
      { path: 'bad.json', status: 'failed', reason: 'invalid-json' },
      { path: 'a.json', status: 'extracted', reason: undefined },
    ])
    expect(result.files.some((record) => 'json' in record)).toBe(false)
    expect(result.summary).toMatchObject({ extracted: 2, skipped: 1, failed: 1, totalBytes: 11 })
  })

  it('awaits an asynchronous onFile before reading the next entry', async () => {
    let active = 0
    let maxActive = 0
    const order: string[] = []
    await extractZipJson(archive(), {
      onFile: async ({ path }) => {
        maxActive = Math.max(maxActive, ++active)
        await new Promise((resolve) => setTimeout(resolve, 5))
        order.push(path)
        active--
      },
    })
    expect(maxActive).toBe(1)
    expect(order).toEqual(['b.json', 'a.json'])
  })

  it('rejects with an error thrown by onFile and stops processing', async () => {
    const onFile = vi.fn(() => {
      throw new Error('normalizer failed')
    })
    const onProgress = vi.fn()
    await expect(extractZipJson(archive(), { onFile, onProgress })).rejects.toThrow('normalizer failed')
    expect(onFile).toHaveBeenCalledTimes(1)
    expect(onProgress).not.toHaveBeenCalled()
  })

  it('rejects with AbortError when aborted from inside onFile', async () => {
    const controller = new AbortController()
    const onFile = vi.fn(() => controller.abort())
    await expect(extractZipJson(archive(), { onFile, signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(onFile).toHaveBeenCalledTimes(1)
  })

  it('matches processZip apart from the retained JSON', async () => {
    const [streamed, collected] = await Promise.all([
      extractZipJson(archive(), { onFile: () => undefined }),
      processZip(archive()),
    ])
    // toEqual treats `json: undefined` like a missing key, so this compares everything but the JSON
    expect(collected.files.map((file) => ({ ...file, json: undefined }))).toEqual(streamed.files)
    expect(collected.files.map((file) => file.json)).toEqual([{ b: 1 }, undefined, undefined, [2]])
    expect({ ...collected.summary, durationMs: 0 }).toEqual({ ...streamed.summary, durationMs: 0 })
    expect(collected.warnings).toEqual(streamed.warnings)
  })
})
