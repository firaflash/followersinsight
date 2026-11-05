import type { InsightReport } from '@/lib/insights/types'
import { formatDateRange, formatNumber } from '@/lib/insights/format'

export type ShareCardSize = 'story' | 'square'

export const SHARE_CARD_SIZES: Record<ShareCardSize, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
}

const COLORS = {
  bg: '#16130f',
  surface: '#221f1b',
  text: '#f3eee4',
  muted: '#a39b8d',
  accent: '#ff4b1f',
  accentInk: '#16130f',
  line: '#34302a',
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

function drawBrand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
) {
  const radius = 28 * scale
  ctx.fillStyle = COLORS.accent
  roundedRect(ctx, x, y - radius, radius * 2, radius * 2, radius * 0.42)
  ctx.fill()

  ctx.fillStyle = COLORS.text
  ctx.font = `700 ${Math.round(42 * scale)}px system-ui, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText('Instagram·Insight', x + radius * 2 + 18 * scale, y)
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  scale: number,
) {
  const fontSize = Math.round(30 * scale)
  ctx.font = `700 ${fontSize}px system-ui, sans-serif`
  const width = ctx.measureText(text).width + 44 * scale
  const height = 62 * scale
  ctx.fillStyle = COLORS.accent
  roundedRect(ctx, x - width, y - height / 2, width, height, height / 2)
  ctx.fill()
  ctx.fillStyle = COLORS.accentInk
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x - width / 2, y + 2 * scale)
}

function drawStat(
  ctx: CanvasRenderingContext2D,
  label: string,
  value: string,
  x: number,
  y: number,
  labelSize: number,
  valueSize: number,
) {
  ctx.fillStyle = COLORS.muted
  ctx.font = `600 ${labelSize}px system-ui, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(label.toUpperCase(), x, y)

  ctx.fillStyle = COLORS.text
  ctx.font = `700 ${valueSize}px ui-monospace, SFMono-Regular, monospace`
  ctx.fillText(value, x, y + valueSize * 1.25)
}

function reportStats(report: InsightReport): [string, string][] {
  const social = report.social
  const engagement = report.engagement
  const total =
    engagement === null
      ? null
      : engagement.totals.postLikes + engagement.totals.commentLikes + engagement.totals.storyLikes

  return [
    ['Followers', social ? formatNumber(social.followers) : '—'],
    ['Following', social ? formatNumber(social.following) : '—'],
    ['Mutuals', social ? formatNumber(social.mutuals.length) : '—'],
    ['Total engagement', total === null ? '—' : formatNumber(total)],
  ]
}

export function renderShareCard(
  canvas: HTMLCanvasElement,
  report: InsightReport,
  size: ShareCardSize,
) {
  const spec = SHARE_CARD_SIZES[size]
  canvas.width = spec.width
  canvas.height = spec.height

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const W = spec.width
  const H = spec.height
  const scale = size === 'story' ? 1 : 0.72
  const pad = Math.round(92 * scale)
  const isSample = report.meta.source === 'sample'

  ctx.fillStyle = COLORS.bg
  ctx.fillRect(0, 0, W, H)

  drawBrand(ctx, pad, pad * 1.35, scale)
  if (isSample) drawBadge(ctx, 'SAMPLE DATA', W - pad, pad * 1.35, scale)

  const centerY = size === 'story' ? H * 0.43 : H * 0.45

  ctx.fillStyle = COLORS.accent
  ctx.font = `700 ${Math.round(34 * scale)}px system-ui, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('YOUR INSTAGRAM', pad, centerY - Math.round(250 * scale))

  const handle = report.meta.ownerHandle ? `@${report.meta.ownerHandle}` : '@unknown'
  ctx.fillStyle = COLORS.text
  ctx.font = `700 ${Math.round(112 * scale)}px system-ui, sans-serif`
  ctx.fillText(handle, pad, centerY - Math.round(120 * scale))

  ctx.fillStyle = COLORS.muted
  ctx.font = `600 ${Math.round(42 * scale)}px system-ui, sans-serif`
  ctx.fillText(formatDateRange(report), pad, centerY - Math.round(54 * scale))

  const stats = reportStats(report)
  const gapX = Math.round(120 * scale)
  const gapY = Math.round(120 * scale)
  const labelSize = Math.round(30 * scale)
  const valueSize = Math.round(72 * scale)

  stats.forEach(([label, value], index) => {
    const col = index % 2
    const row = Math.floor(index / 2)
    drawStat(
      ctx,
      label,
      value,
      pad + col * (W / 2 - pad + gapX / 2),
      centerY + row * (valueSize * 1.25 + gapY),
      labelSize,
      valueSize,
    )
  })

  const footerY = H - pad
  ctx.strokeStyle = COLORS.line
  ctx.lineWidth = Math.max(2, 2 * scale)
  ctx.beginPath()
  ctx.moveTo(pad, footerY - Math.round(150 * scale))
  ctx.lineTo(W - pad, footerY - Math.round(150 * scale))
  ctx.stroke()

  ctx.fillStyle = COLORS.text
  ctx.font = `600 ${Math.round(34 * scale)}px system-ui, sans-serif`
  ctx.textAlign = 'left'
  ctx.fillText('Built with Instagram·Insight', pad, footerY - Math.round(72 * scale))

  ctx.fillStyle = COLORS.muted
  ctx.font = `500 ${Math.round(30 * scale)}px system-ui, sans-serif`
  ctx.fillText(
    isSample
      ? 'Sample data — your file has not been analyzed yet'
      : 'Private by design · analyzed on your device',
    pad,
    footerY - Math.round(24 * scale),
  )
}
