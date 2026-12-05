// Shared plumbing for every share image in the app (dashboard summary card and Wrapped slides):
// output sizes, canvas helpers, web-font resolution, and the export actions (download, copy,
// native share) with their fallbacks. Renderers only draw; everything else lives here so the two
// share experiences cannot drift apart.

export type ShareCardSize = 'story' | 'square'

export const SHARE_CARD_SIZES: Record<ShareCardSize, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
}

/** Draws something onto a canvas sized for `size`. May be async (fonts, images). */
export type ShareRenderer = (canvas: HTMLCanvasElement, size: ShareCardSize) => void | Promise<void>

export function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

/** The FollowersInsight logo mark (same geometry as components/brand/logo.tsx). */
export function drawLogoMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / 512
  ctx.save()
  ctx.fillStyle = '#FF4B1F'
  roundedRect(ctx, x, y, size, size, 116 * s)
  ctx.fill()
  const circle = (cx: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x + cx * s, y + 256 * s, 118 * s, 0, Math.PI * 2)
    ctx.fill()
  }
  circle(198, '#F6F0E4')
  circle(314, '#F6F0E4')
  // The lens where the two circles overlap
  ctx.beginPath()
  ctx.arc(x + 198 * s, y + 256 * s, 118 * s, 0, Math.PI * 2)
  ctx.clip()
  circle(314, '#16130F')
  ctx.restore()
}

export interface ShareFonts {
  display: string
  body: string
  mono: string
}

export const FALLBACK_FONTS: ShareFonts = {
  display: 'ui-sans-serif, system-ui, sans-serif',
  body: 'ui-sans-serif, system-ui, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, monospace',
}

/**
 * The app's web fonts as canvas font-family lists. next/font generates hashed family names, so
 * they are read from the computed style of elements using the Tailwind font utilities, then
 * loaded before drawing so the image doesn't fall back to system fonts on first use.
 */
export async function resolveShareFonts(): Promise<ShareFonts> {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return FALLBACK_FONTS
  const read = (className: string, fallback: string) => {
    const probe = document.createElement('span')
    probe.className = className
    probe.style.position = 'absolute'
    probe.style.visibility = 'hidden'
    document.body.appendChild(probe)
    const family = getComputedStyle(probe).fontFamily
    probe.remove()
    return family || fallback
  }
  const fonts: ShareFonts = {
    display: read('font-display', FALLBACK_FONTS.display),
    body: read('font-sans', FALLBACK_FONTS.body),
    mono: read('font-mono', FALLBACK_FONTS.mono),
  }
  if (document.fonts?.load) {
    await Promise.all(
      [`600 64px ${fonts.display}`, `500 32px ${fonts.body}`, `600 32px ${fonts.body}`, `500 24px ${fonts.mono}`].map((font) =>
        document.fonts.load(font).catch(() => []),
      ),
    )
  }
  return fonts
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not create image.'))
    }, 'image/png')
  })
}

/** Renders `size` onto a fresh canvas and encodes it as PNG. */
export async function renderShareBlob(render: ShareRenderer, size: ShareCardSize): Promise<Blob> {
  const canvas = document.createElement('canvas')
  try {
    await render(canvas, size)
    return await canvasToBlob(canvas)
  } finally {
    // Release the backing store right away instead of waiting for GC (matters on iOS)
    canvas.width = 0
    canvas.height = 0
  }
}

/** Saves a blob through a temporary object URL that is revoked once the download has started. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  try {
    anchor.click()
  } finally {
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

export function canCopyImages(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.clipboard?.write === 'function' && typeof ClipboardItem !== 'undefined'
}

export type ShareOutcome = 'shared' | 'copied' | 'downloaded' | 'cancelled'

export interface ShareMeta {
  /** File name without size suffix or extension, e.g. `followersinsight-messages`. */
  fileBase: string
  title: string
  text: string
}

export const shareFileName = (meta: ShareMeta, size: ShareCardSize) => `${meta.fileBase}-${size}.png`

/** Copies the image, or downloads it when the browser can't put images on the clipboard. */
export async function copyShareImage(blob: Blob, meta: ShareMeta, size: ShareCardSize = 'story'): Promise<ShareOutcome> {
  if (canCopyImages()) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      return 'copied'
    } catch {
      // Permission denied or unsupported type: fall through to the download
    }
  }
  downloadBlob(blob, shareFileName(meta, size))
  return 'downloaded'
}

/**
 * Opens the native share sheet with the image file, or downloads it when files can't be shared.
 * A dismissed share sheet is reported as `cancelled`, not as a failure.
 */
export async function shareShareImage(blob: Blob, meta: ShareMeta, size: ShareCardSize = 'story'): Promise<ShareOutcome> {
  const filename = shareFileName(meta, size)
  const file = typeof File !== 'undefined' ? new File([blob], filename, { type: 'image/png' }) : null
  if (file && typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: meta.title, text: meta.text })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      // NotAllowedError (no user activation left after rendering) etc.: download instead
    }
  }
  downloadBlob(blob, filename)
  return 'downloaded'
}

export function describeOutcome(action: 'download' | 'copy' | 'share', outcome: ShareOutcome, size: ShareCardSize): string {
  const label = size === 'story' ? 'Story image' : 'Square image'
  switch (outcome) {
    case 'shared':
      return 'Shared.'
    case 'copied':
      return 'Image copied. Paste it into a story or post.'
    case 'cancelled':
      return ''
    case 'downloaded':
      if (action === 'copy') return `Copying images isn't supported here, so the ${label.toLowerCase()} was downloaded instead.`
      if (action === 'share') return `Sharing images isn't supported here, so the ${label.toLowerCase()} was downloaded instead.`
      return `${label} downloaded.`
  }
}
