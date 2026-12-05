import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  copyShareImage,
  describeOutcome,
  downloadBlob,
  renderShareBlob,
  shareShareImage,
  type ShareMeta,
} from '../share-image'
import { createFakeCanvas, type FakeCanvas } from './fake-canvas'

const META: ShareMeta = { fileBase: 'followersinsight-messages', title: 'Messages', text: 'My messages' }
const BLOB = new Blob(['png'], { type: 'image/png' })

type FakeAnchor = { href: string; download: string; rel: string; click: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> }

let anchors: FakeAnchor[]
let canvases: FakeCanvas[]
let created: string[]
let revoked: string[]
let failBlob: boolean

beforeEach(() => {
  vi.useFakeTimers()
  anchors = []
  canvases = []
  created = []
  revoked = []
  failBlob = false
  vi.stubGlobal('document', {
    createElement(tag: string) {
      if (tag === 'canvas') {
        const canvas = createFakeCanvas({ failBlob })
        canvases.push(canvas)
        return canvas
      }
      const anchor: FakeAnchor = { href: '', download: '', rel: '', click: vi.fn(), remove: vi.fn() }
      anchors.push(anchor)
      return anchor
    },
    body: { appendChild: vi.fn() },
  })
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    const url = `blob:test/${created.length}`
    created.push(url)
    return url
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url: string) => void revoked.push(url))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('downloadBlob', () => {
  it('downloads through a temporary object URL and revokes it afterwards', () => {
    downloadBlob(BLOB, 'followersinsight-story.png')
    expect(anchors).toHaveLength(1)
    expect(anchors[0]).toMatchObject({ download: 'followersinsight-story.png', href: 'blob:test/0' })
    expect(anchors[0].click).toHaveBeenCalledOnce()
    expect(anchors[0].remove).toHaveBeenCalledOnce()
    expect(revoked).toEqual([])
    vi.runAllTimers()
    expect(revoked).toEqual(['blob:test/0'])
  })
})

describe('copyShareImage', () => {
  it('copies the PNG when the clipboard accepts images', async () => {
    const write = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { write } })
    vi.stubGlobal('ClipboardItem', class {
      constructor(readonly items: Record<string, Blob>) {}
    })
    await expect(copyShareImage(BLOB, META)).resolves.toBe('copied')
    expect(write).toHaveBeenCalledOnce()
    expect(anchors).toHaveLength(0)
  })

  it('downloads the story image when image copying is unsupported', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn() } })
    await expect(copyShareImage(BLOB, META)).resolves.toBe('downloaded')
    expect(anchors[0].download).toBe('followersinsight-messages-story.png')
  })

  it('downloads when the clipboard rejects the write', async () => {
    vi.stubGlobal('navigator', { clipboard: { write: vi.fn().mockRejectedValue(new Error('denied')) } })
    vi.stubGlobal('ClipboardItem', class {})
    await expect(copyShareImage(BLOB, META)).resolves.toBe('downloaded')
    expect(anchors).toHaveLength(1)
  })
})

describe('shareShareImage', () => {
  it('shares the image file natively when supported', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share, canShare: () => true })
    await expect(shareShareImage(BLOB, META)).resolves.toBe('shared')
    const [data] = share.mock.calls[0]
    expect(data.files[0].name).toBe('followersinsight-messages-story.png')
    expect(data.files[0].type).toBe('image/png')
    expect(data).toMatchObject({ title: 'Messages', text: 'My messages' })
  })

  it('falls back to downloading when files cannot be shared', async () => {
    vi.stubGlobal('navigator', { share: vi.fn(), canShare: () => false })
    await expect(shareShareImage(BLOB, META)).resolves.toBe('downloaded')
    expect(anchors).toHaveLength(1)
  })

  it('falls back to downloading when the Web Share API is missing', async () => {
    vi.stubGlobal('navigator', {})
    await expect(shareShareImage(BLOB, META, 'square')).resolves.toBe('downloaded')
    expect(anchors[0].download).toBe('followersinsight-messages-square.png')
  })

  it('treats a dismissed share sheet as cancelled, without downloading', async () => {
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new DOMException('x', 'AbortError')), canShare: () => true })
    await expect(shareShareImage(BLOB, META)).resolves.toBe('cancelled')
    expect(anchors).toHaveLength(0)
  })

  it('downloads when sharing fails for another reason', async () => {
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new DOMException('x', 'NotAllowedError')), canShare: () => true })
    await expect(shareShareImage(BLOB, META)).resolves.toBe('downloaded')
  })
})

describe('renderShareBlob', () => {
  it('renders the requested size and releases the canvas afterwards', async () => {
    const render = vi.fn((canvas: HTMLCanvasElement) => {
      canvas.width = 1080
      canvas.height = 1920
    })
    const blob = await renderShareBlob(render, 'story')
    expect(render).toHaveBeenCalledWith(expect.anything(), 'story')
    expect(await blob.text()).toBe('png:1080x1920')
    expect(canvases[0]).toMatchObject({ width: 0, height: 0 })
  })

  it('rejects and still releases the canvas when rendering fails', async () => {
    await expect(
      renderShareBlob(() => {
        throw new Error('boom')
      }, 'square'),
    ).rejects.toThrow('boom')
    expect(canvases[0]).toMatchObject({ width: 0, height: 0 })
  })

  it('rejects when the browser cannot encode the image', async () => {
    failBlob = true
    await expect(renderShareBlob(() => undefined, 'story')).rejects.toThrow('Could not create image.')
  })
})

describe('describeOutcome', () => {
  it('explains fallbacks and stays silent on cancel', () => {
    expect(describeOutcome('download', 'downloaded', 'square')).toBe('Square image downloaded.')
    expect(describeOutcome('share', 'downloaded', 'story')).toMatch(/Sharing images isn't supported here/)
    expect(describeOutcome('copy', 'downloaded', 'story')).toMatch(/Copying images isn't supported here/)
    expect(describeOutcome('share', 'cancelled', 'story')).toBe('')
  })
})
