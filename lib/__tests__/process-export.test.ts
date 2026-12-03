// Runs the real extraction → normalization → report pipeline on in-memory archives.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { ExportError, processExport, toExportError, type ProcessProgress } from '../process-export'
import { buildZip, toBlob } from '../export/__tests__/zip-fixtures'
import { NOW, PATHS, PRIVATE_STRINGS, ROOT, completeExport, followersFile, followingFile, labelAccount } from '../insights/__tests__/export-fixtures'

const encode = (value: unknown) => strToU8(JSON.stringify(value))

function archive(files: ReadonlyArray<readonly [string, unknown]>, extra: Record<string, Uint8Array> = {}): Blob {
  const entries: Record<string, Uint8Array> = { ...extra }
  for (const [path, json] of files) entries[path] = encode(json)
  return new Blob([zipSync(entries)])
}

const expectExportError = async (promise: Promise<unknown>, code: ExportError['code']) => {
  const error: unknown = await promise.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(ExportError)
  expect(error).toMatchObject({ code })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('processExport', () => {
  it('turns a complete export into an export report without private values', async () => {
    const report = await processExport(archive(completeExport(), { [`${ROOT}/media/posts/1.jpg`]: new Uint8Array([1, 2]) }), { now: NOW })

    expect(report.meta).toMatchObject({ source: 'export', ownerHandle: 'dana.owner', generatedAt: NOW })
    expect(report.social).toMatchObject({ followers: 3, following: 4 })
    expect(report.engagement?.totals).toEqual({ postLikes: 2, commentLikes: 2, storyLikes: 1, storyViews: 2 })
    expect(report.conversations).toMatchObject({ totalConversations: 2, messagesSent: 4, messagesReceived: 3 })
    const json = JSON.stringify(report)
    for (const value of PRIVATE_STRINGS) expect(json).not.toContain(value)
  })

  it('returns a valid incomplete report when datasets are missing', async () => {
    const report = await processExport(
      archive([
        [PATHS.followers1, followersFile()],
        [PATHS.following, followingFile()],
      ]),
      { now: NOW },
    )
    expect(report.social).not.toBeNull()
    expect(report.engagement).toBeNull()
    expect(report.availability.engagement.status).toBe('absent')
    expect(report.availability.conversations.status).toBe('absent')
  })

  it('reports progress per entry and the building stage last', async () => {
    const events: ProcessProgress[] = []
    await processExport(archive(completeExport()), { now: NOW, onProgress: (event) => events.push(event) })

    const extracting = events.filter((event) => event.stage === 'extracting')
    expect(extracting.map((event) => (event.stage === 'extracting' ? event.done : -1))).toEqual(
      Array.from({ length: completeExport().length }, (_, i) => i + 1),
    )
    expect(events.at(-1)).toEqual({ stage: 'building' })
  })

  it.each([
    ['plain text', new Blob(['not a zip']), 'not-zip'],
    ['a damaged index', toBlob(buildZip([{ name: 'a.json', data: '{}' }], { tamper: (v, l) => v.setUint16(l.centralOffset + 28, 500, true) })), 'corrupt'],
    ['a multi-part archive', toBlob(buildZip([{ name: 'a.json', data: '{}' }], { tamper: (v, l) => v.setUint16(l.eocd + 4, 1, true) })), 'multi-part'],
  ] as const)('rejects %s', async (_, blob, code) => {
    await expectExportError(processExport(blob, { now: NOW }), code)
  })

  it('recognizes an HTML export', async () => {
    const blob = new Blob([zipSync({ [`${ROOT}/connections/followers_and_following/followers_1.html`]: strToU8('<html></html>') })])
    await expectExportError(processExport(blob, { now: NOW }), 'html-export')
  })

  it('rejects a ZIP without Instagram data', async () => {
    await expectExportError(processExport(archive([['notes/todo.json', { a: 1 }]]), { now: NOW }), 'not-instagram')
  })

  it('explains password-protected Instagram files', async () => {
    const blob = toBlob(buildZip([{ name: PATHS.followers1, data: JSON.stringify(followersFile()), flags: 0x0801 }]))
    await expectExportError(processExport(blob, { now: NOW }), 'encrypted')
  })

  it('explains files over the extraction size limit', async () => {
    // Declared as 70 MiB, above the 64 MiB per-file limit, so the extractor skips it unread
    const blob = toBlob(buildZip([{ name: PATHS.followers1, data: '[]', size: 70 * 1024 * 1024, method: 8 }]))
    await expectExportError(processExport(blob, { now: NOW }), 'too-large')
  })

  it('explains Instagram files that are present but unreadable', async () => {
    const blob = archive([], { [PATHS.followers1]: strToU8('[{"title": ') })
    await expectExportError(processExport(blob, { now: NOW }), 'unreadable')
  })

  it('rejects an export with no data for any report section', async () => {
    await expectExportError(processExport(archive([[PATHS.pendingRequests, [labelAccount('solar.cafe')]]]), { now: NOW }), 'no-report')
  })

  it('rejects with AbortError when already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(processExport(archive(completeExport()), { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('rejects with AbortError when aborted during extraction', async () => {
    const controller = new AbortController()
    const promise = processExport(archive(completeExport()), {
      signal: controller.signal,
      onProgress: (event) => {
        if (event.stage === 'extracting' && event.done === 2) controller.abort()
      },
    })
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('rejects with AbortError when aborted while building', async () => {
    const controller = new AbortController()
    const promise = processExport(archive(completeExport()), {
      signal: controller.signal,
      onProgress: (event) => {
        if (event.stage === 'building') controller.abort()
      },
    })
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('never shows the text of unexpected errors', () => {
    const error = toExportError(new Error('secret path your_instagram_activity/messages/inbox/friend_123'))
    expect(error.code).toBe('unexpected')
    expect(error.message).not.toContain('friend')
    expect(toExportError('a string')).toMatchObject({ code: 'unexpected' })
  })
})
