// Renders one Wrapped slide as a share image. Each slide describes itself with a SlideShare spec
// (built in components/report/story-cards.tsx from the same values as its on-screen body); this
// file turns that spec into a 1080×1920 story or 1080×1080 square image in the deck's own visual
// language: the dark "theatre" palette, the slide's tone gradient, the ghost slide number, and the
// app's display / body / mono web fonts. Navigation, progress bars and buttons are never drawn.
//
// Sizes are written in CSS px of the 440 px-wide deck and multiplied by `k` (≈2.45 for a story),
// so typography keeps the proportions of what is on screen. Content that doesn't fit (e.g. a long
// ranked list in a square) is scaled down as a whole rather than clipped.

import { formatNumber } from '@/lib/insights/format'
import {
  drawLogoMark,
  FALLBACK_FONTS,
  roundedRect,
  SHARE_CARD_SIZES,
  type ShareCardSize,
  type ShareFonts,
} from './share-image'

export type SlideTone = 'ember' | 'ink' | 'sand'

export type SlideBlock =
  | { readonly kind: 'stats'; readonly items: ReadonlyArray<{ readonly label: string; readonly value: string }> }
  | {
      readonly kind: 'split'
      readonly segments: ReadonlyArray<{ readonly label: string; readonly value: number; readonly color: 'chart-1' | 'chart-2' }>
    }
  | {
      readonly kind: 'bars'
      readonly bars: ReadonlyArray<{ readonly label: string; readonly value: number; readonly highlight?: boolean }>
    }
  | { readonly kind: 'sparkline'; readonly values: readonly number[] }
  | { readonly kind: 'ranked'; readonly items: ReadonlyArray<{ readonly label: string; readonly value: number }> }
  | { readonly kind: 'chips'; readonly items: readonly string[]; readonly mono?: boolean }
  | { readonly kind: 'list'; readonly items: ReadonlyArray<{ readonly title: string; readonly detail: string }> }
  | { readonly kind: 'ring'; readonly percent: number; readonly label: string }
  | { readonly kind: 'text'; readonly text: string; readonly size?: 'lead' | 'body' | 'small' }

/** Everything a slide's share image shows. Plain data, so it is testable without a DOM. */
export interface SlideShare {
  readonly eyebrow: string
  /** Numeric hero (formatted like the on-screen count-up's final value). */
  readonly figure?: number
  /** Text hero, used when there is no figure. */
  readonly title?: string
  readonly emphasis?: 'display' | 'title'
  readonly caption?: string
  readonly blocks: readonly SlideBlock[]
  readonly tone: SlideTone
}

export interface SlideShareContext {
  /** Zero-based slide position; drawn as the ghost number like on screen. */
  readonly index: number
  readonly handle: string | null
  readonly range: string
  readonly isSample: boolean
}

// The Wrapped deck's palette (.wrapped-stage in app/globals.css), independent of the site theme
export const SLIDE_COLORS = {
  bg: '#100f0e',
  paper: '#201d1a',
  text: '#f3eee4',
  muted: '#a39b8d',
  line: '#332f29',
  accent: '#ff6a3d',
  accentInk: '#16130f',
  chart3: '#8a6f4d',
} as const

type Rgb = readonly [number, number, number]

function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** color-mix(in srgb, a weight%, b) */
function mix(a: string, b: string, weight: number): Rgb {
  const x = hexToRgb(a)
  const y = hexToRgb(b)
  return [0, 1, 2].map((i) => Math.round(x[i] * weight + y[i] * (1 - weight))) as unknown as Rgb
}

const rgba = ([r, g, b]: Rgb, alpha = 1) => `rgba(${r}, ${g}, ${b}, ${alpha})`

/** The slide's --tone (see .wrapped-slide[data-tone] in app/globals.css). */
export function toneColor(tone: SlideTone): Rgb {
  if (tone === 'ink') return mix(SLIDE_COLORS.accent, SLIDE_COLORS.text, 0.58)
  if (tone === 'sand') return mix(SLIDE_COLORS.chart3, SLIDE_COLORS.accent, 0.72)
  return hexToRgb(SLIDE_COLORS.accent)
}

const TEXT = hexToRgb(SLIDE_COLORS.text)
const PAPER = hexToRgb(SLIDE_COLORS.paper)

type Ctx = CanvasRenderingContext2D

interface Element {
  /** Height at the current scale for the given width. */
  measure(ctx: Ctx, width: number): number
  draw(ctx: Ctx, x: number, y: number, width: number): void
  /** Space above this element. */
  readonly gap: number
}

function setFont(ctx: Ctx, weight: number, size: number, family: string) {
  ctx.font = `${weight} ${Math.round(size)}px ${family}`
}

function setTracking(ctx: Ctx, px: number) {
  // letterSpacing is widely supported (Chrome 99+, Safari 17+, Firefox 115+); harmless elsewhere
  ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${px}px`
}

export function wrapText(ctx: Ctx, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth || !line) line = candidate
    else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

/** Shortens text with an ellipsis until it fits. */
function fitText(ctx: Ctx, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let end = text.length
  while (end > 1 && ctx.measureText(`${text.slice(0, end)}…`).width > maxWidth) end--
  return `${text.slice(0, end)}…`
}

const initials = (label: string) => label.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '??'

function buildElements(slide: SlideShare, fonts: ShareFonts, k: number): Element[] {
  const elements: Element[] = []

  // Eyebrow
  elements.push({
    gap: 0,
    measure: () => 14 * k,
    draw(ctx, x, y, width) {
      setFont(ctx, 600, 11 * k, fonts.mono)
      setTracking(ctx, 2.6 * k)
      ctx.fillStyle = SLIDE_COLORS.accent
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.fillText(slide.eyebrow.toUpperCase(), x + width / 2, y)
      setTracking(ctx, 0)
    },
  })

  // Hero: figure or title
  if (slide.figure !== undefined) {
    const text = formatNumber(slide.figure)
    let size = 96 * k
    elements.push({
      gap: 14 * k,
      measure(ctx, width) {
        size = 96 * k
        setFont(ctx, 600, size, fonts.display)
        const measured = ctx.measureText(text).width
        if (measured > width) size *= width / measured
        return size * 0.86
      },
      draw(ctx, x, y, width) {
        setFont(ctx, 600, size, fonts.display)
        setTracking(ctx, -0.025 * size)
        ctx.fillStyle = SLIDE_COLORS.text
        ctx.textAlign = 'center'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(text, x + width / 2, y + size * 0.78)
        setTracking(ctx, 0)
      },
    })
  } else if (slide.title) {
    const title = slide.title
    const base = (slide.emphasis === 'display' ? 54 : 43) * k
    let size = base
    let lines: string[] = []
    elements.push({
      gap: 14 * k,
      measure(ctx, width) {
        size = base
        for (;;) {
          setFont(ctx, 600, size, fonts.display)
          lines = wrapText(ctx, title, width * 0.94)
          const widest = Math.max(...lines.map((line) => ctx.measureText(line).width))
          if ((lines.length <= 3 && widest <= width) || size < base * 0.5) break
          size *= 0.9
        }
        return lines.length * size * 1.02
      },
      draw(ctx, x, y, width) {
        setFont(ctx, 600, size, fonts.display)
        setTracking(ctx, -0.025 * size)
        ctx.fillStyle = SLIDE_COLORS.text
        ctx.textAlign = 'center'
        ctx.textBaseline = 'alphabetic'
        lines.forEach((line, i) => ctx.fillText(line, x + width / 2, y + size * 0.82 + i * size * 1.02))
        setTracking(ctx, 0)
      },
    })
  }

  if (slide.caption) elements.push(paragraph(slide.caption, 16 * k, 1.5, SLIDE_COLORS.muted, fonts.body, 12 * k, 0.86))

  for (const block of slide.blocks) elements.push(blockElement(block, fonts, k))
  return elements
}

function paragraph(text: string, size: number, leading: number, color: string, family: string, gap: number, widthShare = 1): Element {
  let lines: string[] = []
  return {
    gap,
    measure(ctx, width) {
      setFont(ctx, 500, size, family)
      lines = wrapText(ctx, text, width * widthShare)
      return lines.length * size * leading
    },
    draw(ctx, x, y, width) {
      setFont(ctx, 500, size, family)
      ctx.fillStyle = color
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      lines.forEach((line, i) => ctx.fillText(line, x + width / 2, y + size * leading * (i + 0.5)))
    },
  }
}

function blockElement(block: SlideBlock, fonts: ShareFonts, k: number): Element {
  const gap = 22 * k
  switch (block.kind) {
    case 'text':
      if (block.size === 'lead') return paragraph(block.text, 23 * k, 1.3, SLIDE_COLORS.text, fonts.display, 22 * k, 0.9)
      return block.size === 'small'
        ? paragraph(block.text, 12 * k, 1.6, SLIDE_COLORS.muted, fonts.body, 16 * k)
        : paragraph(block.text, 14 * k, 1.6, SLIDE_COLORS.muted, fonts.body, 16 * k)

    case 'stats': {
      const height = 96 * k
      return {
        gap,
        measure: () => height,
        draw(ctx, x, y, width) {
          ctx.fillStyle = rgba(PAPER, 0.55)
          roundedRect(ctx, x, y, width, height, 16 * k)
          ctx.fill()
          ctx.strokeStyle = SLIDE_COLORS.line
          ctx.lineWidth = Math.max(1, k)
          ctx.stroke()
          const columns = block.items.length
          const columnWidth = width / columns
          block.items.forEach((item, i) => {
            const cx = x + columnWidth * (i + 0.5)
            if (i > 0) {
              ctx.beginPath()
              ctx.moveTo(x + columnWidth * i, y + 16 * k)
              ctx.lineTo(x + columnWidth * i, y + height - 16 * k)
              ctx.stroke()
            }
            let valueSize = (columns <= 2 ? 38 : 30) * k
            setFont(ctx, 600, valueSize, fonts.display)
            const measured = ctx.measureText(item.value).width
            if (measured > columnWidth - 16 * k) valueSize *= (columnWidth - 16 * k) / measured
            setFont(ctx, 600, valueSize, fonts.display)
            ctx.fillStyle = SLIDE_COLORS.text
            ctx.textAlign = 'center'
            ctx.textBaseline = 'alphabetic'
            ctx.fillText(item.value, cx, y + 22 * k + valueSize * 0.8)
            setFont(ctx, 500, 9.5 * k, fonts.mono)
            setTracking(ctx, 1.7 * k)
            ctx.fillStyle = SLIDE_COLORS.muted
            ctx.fillText(fitText(ctx, item.label.toUpperCase(), columnWidth - 12 * k), cx, y + height - 18 * k)
            setTracking(ctx, 0)
          })
        },
      }
    }

    case 'split': {
      const total = block.segments.reduce((sum, s) => sum + s.value, 0)
      const pct = (value: number) => (total > 0 ? (value / total) * 100 : 0)
      const colorOf = (color: 'chart-1' | 'chart-2') => (color === 'chart-1' ? SLIDE_COLORS.accent : SLIDE_COLORS.text)
      const barHeight = 12 * k
      const legendSize = 14 * k
      return {
        gap,
        measure: () => barHeight + 16 * k + block.segments.length * legendSize * 1.7,
        draw(ctx, x, y, width) {
          ctx.save()
          roundedRect(ctx, x, y, width, barHeight, barHeight / 2)
          ctx.clip()
          ctx.fillStyle = SLIDE_COLORS.line
          ctx.fillRect(x, y, width, barHeight)
          let cursor = x
          for (const segment of block.segments) {
            const w = (pct(segment.value) / 100) * width
            if (w <= 0) continue
            ctx.fillStyle = colorOf(segment.color)
            ctx.fillRect(cursor, y, Math.max(0, w - k), barHeight)
            cursor += w
          }
          ctx.restore()
          block.segments.forEach((segment, i) => {
            const rowY = y + barHeight + 16 * k + i * legendSize * 1.7 + legendSize * 0.85
            ctx.fillStyle = colorOf(segment.color)
            roundedRect(ctx, x, rowY - 5 * k, 10 * k, 10 * k, 3 * k)
            ctx.fill()
            ctx.textBaseline = 'middle'
            ctx.textAlign = 'left'
            setFont(ctx, 500, legendSize, fonts.body)
            ctx.fillStyle = SLIDE_COLORS.muted
            ctx.fillText(segment.label, x + 18 * k, rowY)
            ctx.textAlign = 'right'
            setFont(ctx, 500, 12 * k, fonts.mono)
            const percent = `${Math.round(pct(segment.value))}%`
            ctx.fillText(percent, x + width, rowY)
            const percentWidth = ctx.measureText(percent).width
            setFont(ctx, 600, legendSize, fonts.mono)
            ctx.fillStyle = SLIDE_COLORS.text
            ctx.fillText(formatNumber(segment.value), x + width - percentWidth - 12 * k, rowY)
          })
        },
      }
    }

    case 'bars': {
      const chartHeight = 104 * k
      const labelSize = 9.5 * k
      return {
        gap,
        measure: () => chartHeight + 8 * k + labelSize * 1.4,
        draw(ctx, x, y, width) {
          const count = block.bars.length
          if (count === 0) return
          const max = Math.max(1, ...block.bars.map((bar) => bar.value))
          const gapX = 4 * k
          const barWidth = (width - gapX * (count - 1)) / count
          const every = count > 13 ? Math.ceil(count / 12) : 1
          block.bars.forEach((bar, i) => {
            const h = Math.max(bar.value > 0 ? 3 * k : 1.5 * k, (bar.value / max) * chartHeight)
            const bx = x + i * (barWidth + gapX)
            ctx.fillStyle = bar.highlight ? SLIDE_COLORS.accent : rgba(TEXT, 0.7)
            roundedRect(ctx, bx, y + chartHeight - h, barWidth, h, Math.min(4 * k, barWidth / 2))
            ctx.fill()
            if (i % every === 0) {
              setFont(ctx, bar.highlight ? 600 : 500, labelSize, fonts.mono)
              ctx.fillStyle = bar.highlight ? SLIDE_COLORS.text : SLIDE_COLORS.muted
              ctx.textAlign = 'center'
              ctx.textBaseline = 'top'
              ctx.fillText(fitText(ctx, bar.label, barWidth + gapX * 2), bx + barWidth / 2, y + chartHeight + 8 * k)
            }
          })
        },
      }
    }

    case 'sparkline': {
      const height = 46 * k
      return {
        gap,
        measure: () => (block.values.length < 2 ? 0 : height),
        draw(ctx, x, y, width) {
          const values = block.values
          if (values.length < 2) return
          const max = Math.max(...values)
          const min = Math.min(...values)
          const span = max - min || 1
          const points = values.map((v, i) => [x + (i / (values.length - 1)) * width, y + height - 3 * k - ((v - min) / span) * (height - 8 * k)] as const)
          ctx.beginPath()
          points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)))
          ctx.lineTo(x + width, y + height)
          ctx.lineTo(x, y + height)
          ctx.closePath()
          ctx.fillStyle = rgba(hexToRgb(SLIDE_COLORS.accent), 0.14)
          ctx.fill()
          ctx.beginPath()
          points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)))
          ctx.strokeStyle = SLIDE_COLORS.accent
          ctx.lineWidth = 2.2 * k
          ctx.lineJoin = 'round'
          ctx.lineCap = 'round'
          ctx.stroke()
        },
      }
    }

    case 'ranked': {
      const row = 54 * k
      return {
        gap,
        measure: () => block.items.length * row - 14 * k,
        draw(ctx, x, y, width) {
          const max = Math.max(1, ...block.items.map((item) => item.value))
          block.items.forEach((item, i) => {
            const top = y + i * row
            const r = 20 * k
            ctx.beginPath()
            ctx.arc(x + r, top + r, r, 0, Math.PI * 2)
            if (i === 0) {
              ctx.fillStyle = SLIDE_COLORS.accent
              ctx.fill()
            } else {
              ctx.fillStyle = rgba(PAPER, 0.7)
              ctx.fill()
              ctx.strokeStyle = SLIDE_COLORS.line
              ctx.lineWidth = Math.max(1, k)
              ctx.stroke()
            }
            setFont(ctx, 600, 11 * k, fonts.mono)
            ctx.fillStyle = i === 0 ? SLIDE_COLORS.accentInk : SLIDE_COLORS.muted
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText(initials(item.label), x + r, top + r)

            const textX = x + 2 * r + 12 * k
            const textWidth = width - (textX - x)
            setFont(ctx, 600, 12 * k, fonts.mono)
            const value = formatNumber(item.value)
            const valueWidth = ctx.measureText(value).width
            ctx.fillStyle = SLIDE_COLORS.muted
            ctx.textAlign = 'right'
            ctx.textBaseline = 'middle'
            ctx.fillText(value, x + width, top + 12 * k)
            setFont(ctx, 500, 14 * k, fonts.body)
            ctx.fillStyle = SLIDE_COLORS.text
            ctx.textAlign = 'left'
            ctx.fillText(fitText(ctx, `@${item.label}`, textWidth - valueWidth - 12 * k), textX, top + 12 * k)

            const barY = top + 26 * k
            ctx.fillStyle = rgba(TEXT, 0.1)
            roundedRect(ctx, textX, barY, textWidth, 6 * k, 3 * k)
            ctx.fill()
            ctx.fillStyle = i === 0 ? SLIDE_COLORS.accent : rgba(TEXT, 0.45)
            roundedRect(ctx, textX, barY, Math.max(textWidth * (item.value / max), textWidth * 0.03), 6 * k, 3 * k)
            ctx.fill()
          })
        },
      }
    }

    case 'chips': {
      const size = (block.mono ? 11 : 12) * k
      const height = 30 * k
      const padX = 12 * k
      const gapX = 8 * k
      let rows: string[][] = []
      const family = block.mono ? fonts.mono : fonts.body
      return {
        gap,
        measure(ctx, width) {
          setFont(ctx, 500, size, family)
          rows = []
          let current: string[] = []
          let used = 0
          for (const item of block.items) {
            const w = ctx.measureText(item).width + padX * 2
            if (current.length > 0 && used + gapX + w > width) {
              rows.push(current)
              current = []
              used = 0
            }
            used += (current.length > 0 ? gapX : 0) + w
            current.push(item)
          }
          if (current.length > 0) rows.push(current)
          return rows.length * height + Math.max(0, rows.length - 1) * gapX
        },
        draw(ctx, x, y, width) {
          setFont(ctx, 500, size, family)
          rows.forEach((items, r) => {
            const widths = items.map((item) => ctx.measureText(item).width + padX * 2)
            const rowWidth = widths.reduce((a, b) => a + b, 0) + gapX * (items.length - 1)
            let cx = x + (width - rowWidth) / 2
            const top = y + r * (height + gapX)
            items.forEach((item, i) => {
              ctx.fillStyle = rgba(PAPER, 0.7)
              roundedRect(ctx, cx, top, widths[i], height, height / 2)
              ctx.fill()
              ctx.strokeStyle = SLIDE_COLORS.line
              ctx.lineWidth = Math.max(1, k)
              ctx.stroke()
              ctx.fillStyle = SLIDE_COLORS.muted
              ctx.textAlign = 'center'
              ctx.textBaseline = 'middle'
              ctx.fillText(item, cx + widths[i] / 2, top + height / 2)
              cx += widths[i] + gapX
            })
          })
        },
      }
    }

    case 'list': {
      const pad = 16 * k
      const titleSize = 16 * k
      const detailSize = 14 * k
      let layout: Array<{ detail: string[]; height: number }> = []
      return {
        gap,
        measure(ctx, width) {
          setFont(ctx, 500, detailSize, fonts.body)
          layout = block.items.map((item) => {
            const detail = wrapText(ctx, item.detail, width - pad * 2)
            return { detail, height: pad * 2 + titleSize * 1.3 + 4 * k + detail.length * detailSize * 1.55 }
          })
          return layout.reduce((sum, item) => sum + item.height, 0) + Math.max(0, layout.length - 1) * 12 * k
        },
        draw(ctx, x, y, width) {
          let top = y
          block.items.forEach((item, i) => {
            const { detail, height } = layout[i]
            ctx.fillStyle = rgba(PAPER, 0.6)
            roundedRect(ctx, x, top, width, height, 16 * k)
            ctx.fill()
            ctx.strokeStyle = SLIDE_COLORS.line
            ctx.lineWidth = Math.max(1, k)
            ctx.stroke()
            ctx.fillStyle = SLIDE_COLORS.accent
            ctx.beginPath()
            ctx.arc(x + pad + 6 * k, top + pad + titleSize * 0.65, 4 * k, 0, Math.PI * 2)
            ctx.fill()
            setFont(ctx, 600, titleSize, fonts.display)
            ctx.fillStyle = SLIDE_COLORS.text
            ctx.textAlign = 'left'
            ctx.textBaseline = 'middle'
            ctx.fillText(fitText(ctx, item.title, width - pad * 2 - 20 * k), x + pad + 20 * k, top + pad + titleSize * 0.65)
            setFont(ctx, 500, detailSize, fonts.body)
            ctx.fillStyle = SLIDE_COLORS.muted
            detail.forEach((line, l) =>
              ctx.fillText(line, x + pad, top + pad + titleSize * 1.3 + 4 * k + detailSize * 1.55 * (l + 0.5)),
            )
            top += height + 12 * k
          })
        },
      }
    }

    case 'ring': {
      const size = 128 * k
      return {
        gap,
        measure: () => size,
        draw(ctx, x, y, width) {
          const cx = x + width / 2
          const cy = y + size / 2
          const r = size / 2 - 6 * k
          const clamped = Math.max(0, Math.min(100, block.percent))
          ctx.lineWidth = 10 * k * (size / (120 * k))
          ctx.strokeStyle = SLIDE_COLORS.line
          ctx.beginPath()
          ctx.arc(cx, cy, r, 0, Math.PI * 2)
          ctx.stroke()
          if (clamped > 0) {
            ctx.strokeStyle = SLIDE_COLORS.accent
            ctx.lineCap = 'round'
            ctx.beginPath()
            ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (clamped / 100) * Math.PI * 2)
            ctx.stroke()
            ctx.lineCap = 'butt'
          }
          setFont(ctx, 600, 30 * k, fonts.display)
          ctx.fillStyle = SLIDE_COLORS.text
          ctx.textAlign = 'center'
          ctx.textBaseline = 'alphabetic'
          ctx.fillText(`${Math.round(clamped)}%`, cx, cy + 6 * k)
          setFont(ctx, 500, 11 * k, fonts.body)
          setTracking(ctx, 1 * k)
          ctx.fillStyle = SLIDE_COLORS.muted
          ctx.textBaseline = 'top'
          ctx.fillText(block.label.toUpperCase(), cx, cy + 14 * k)
          setTracking(ctx, 0)
        },
      }
    }
  }
}

function drawBackground(ctx: Ctx, W: number, H: number, tone: Rgb, index: number, k: number, fonts: ShareFonts) {
  ctx.fillStyle = SLIDE_COLORS.bg
  ctx.fillRect(0, 0, W, H)

  // radial-gradient(<rx> <ry> at <cx> <cy>, tone a → transparent <stop>)
  const ellipse = (cx: number, cy: number, rx: number, ry: number, alpha: number, stop: number) => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(rx, ry)
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    gradient.addColorStop(0, rgba(tone, alpha))
    gradient.addColorStop(stop, rgba(tone, 0))
    ctx.fillStyle = gradient
    ctx.fillRect(-cx / rx - 1, -cy / ry - 1, W / rx + 2, H / ry + 2)
    ctx.restore()
  }
  ellipse(W * 0.5, -0.12 * H, 1.2 * W, 0.78 * H, 0.26, 0.62)
  ellipse(W * 0.5, 1.12 * H, 0.95 * W, 0.65 * H, 0.09, 0.66)

  // Ghost slide number, bottom right
  const ghostSize = 224 * k
  setFont(ctx, 600, ghostSize, fonts.display)
  setTracking(ctx, -0.06 * ghostSize)
  ctx.strokeStyle = rgba(tone, 0.15)
  ctx.lineWidth = 1.5 * k
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  ctx.strokeText(String(index + 1).padStart(2, '0'), W + 0.06 * ghostSize, H + 0.08 * ghostSize)
  setTracking(ctx, 0)

  // Top and bottom shades
  const top = ctx.createLinearGradient(0, 0, 0, 160 * k)
  top.addColorStop(0, 'rgba(0, 0, 0, 0.35)')
  top.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = top
  ctx.fillRect(0, 0, W, 160 * k)
  const bottom = ctx.createLinearGradient(0, H - 176 * k, 0, H)
  bottom.addColorStop(0, 'rgba(0, 0, 0, 0)')
  bottom.addColorStop(1, 'rgba(0, 0, 0, 0.35)')
  ctx.fillStyle = bottom
  ctx.fillRect(0, H - 176 * k, W, 176 * k)
}

function drawHeader(ctx: Ctx, W: number, pad: number, top: number, k: number, info: SlideShareContext, fonts: ShareFonts) {
  const mark = 28 * k
  drawLogoMark(ctx, pad, top, mark)
  setFont(ctx, 600, 15 * k, fonts.display)
  ctx.fillStyle = SLIDE_COLORS.text
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText('Followers', pad + mark + 9 * k, top + mark / 2)
  const followersWidth = ctx.measureText('Followers').width
  ctx.fillStyle = SLIDE_COLORS.accent
  ctx.fillText('Insight', pad + mark + 9 * k + followersWidth, top + mark / 2)

  const right = W - pad
  if (info.isSample) {
    setFont(ctx, 600, 9 * k, fonts.mono)
    setTracking(ctx, 1.3 * k)
    const label = 'SAMPLE DATA'
    const w = ctx.measureText(label).width + 20 * k
    const h = 24 * k
    ctx.fillStyle = SLIDE_COLORS.accent
    roundedRect(ctx, right - w, top + mark / 2 - h / 2, w, h, h / 2)
    ctx.fill()
    ctx.fillStyle = SLIDE_COLORS.accentInk
    ctx.textAlign = 'center'
    ctx.fillText(label, right - w / 2, top + mark / 2 + k)
    setTracking(ctx, 0)
  } else if (info.handle) {
    setFont(ctx, 500, 13 * k, fonts.body)
    ctx.fillStyle = SLIDE_COLORS.text
    ctx.textAlign = 'right'
    ctx.fillText(fitText(ctx, `@${info.handle}`, W / 2 - pad), right, top + mark / 2)
  }
}

function drawFooter(ctx: Ctx, W: number, H: number, pad: number, k: number, info: SlideShareContext, fonts: ShareFonts) {
  const baseline = H - pad
  setFont(ctx, 500, 11 * k, fonts.body)
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = SLIDE_COLORS.muted
  ctx.textAlign = 'left'
  ctx.fillText(info.isSample ? 'Sample data · invented numbers' : 'Analyzed privately on-device', pad, baseline)
  ctx.textAlign = 'right'
  setFont(ctx, 500, 10 * k, fonts.mono)
  ctx.fillText(fitText(ctx, info.range, W / 2 - pad), W - pad, baseline)
  ctx.strokeStyle = SLIDE_COLORS.line
  ctx.lineWidth = Math.max(1, k * 0.8)
  ctx.beginPath()
  ctx.moveTo(pad, baseline - 26 * k)
  ctx.lineTo(W - pad, baseline - 26 * k)
  ctx.stroke()
}

function layout(ctx: Ctx, elements: Element[], width: number) {
  const heights = elements.map((element) => element.measure(ctx, width))
  const total = heights.reduce((sum, h, i) => sum + h + (i > 0 && h > 0 ? elements[i].gap : 0), 0)
  return { heights, total }
}

/** Draws `slide` onto `canvas` at the given export size. */
export function renderSlideCard(
  canvas: HTMLCanvasElement,
  slide: SlideShare,
  info: SlideShareContext,
  size: ShareCardSize,
  fonts: ShareFonts = FALLBACK_FONTS,
) {
  const spec = SHARE_CARD_SIZES[size]
  canvas.width = spec.width
  canvas.height = spec.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available.')

  const W = spec.width
  const H = spec.height
  // 440 CSS px deck → 1080 px image; the square is a little denser
  const frameK = (W / 440) * (size === 'story' ? 1 : 0.78)
  const tone = toneColor(slide.tone)
  const pad = 26 * frameK

  drawBackground(ctx, W, H, tone, info.index, frameK, fonts)
  drawHeader(ctx, W, pad, pad, frameK, info, fonts)
  drawFooter(ctx, W, H, pad, frameK, info, fonts)

  const areaTop = pad + 28 * frameK + 28 * frameK
  const areaBottom = H - pad - 26 * frameK - 24 * frameK
  const available = areaBottom - areaTop
  const maxWidth = Math.min(W - pad * 2, 384 * (W / 440))

  // Shrink the content as a whole until it fits (a long list in a square, a wrapped title, …)
  let k = frameK
  let elements = buildElements(slide, fonts, k)
  let measured = layout(ctx, elements, maxWidth)
  for (let i = 0; i < 6 && measured.total > available; i++) {
    k *= Math.max(0.6, (available / measured.total) * 0.98)
    elements = buildElements(slide, fonts, k)
    measured = layout(ctx, elements, Math.min(maxWidth, maxWidth * (k / frameK) * 1.15))
  }
  const width = Math.min(maxWidth, maxWidth * (k / frameK) * 1.15)
  const x = (W - width) / 2
  // Optical centre slightly above the middle, like the deck's flex centring with header chrome
  let y = areaTop + Math.max(0, (available - measured.total) / 2) * 0.92

  elements.forEach((element, i) => {
    const h = measured.heights[i]
    if (h <= 0) return
    if (i > 0) y += element.gap
    ctx.save()
    element.draw(ctx, x, y, width)
    ctx.restore()
    y += h
  })
}
