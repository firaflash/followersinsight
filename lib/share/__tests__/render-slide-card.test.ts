import { describe, expect, it } from 'vitest'
import { buildStoryCards } from '@/components/report/story-cards'
import { buildSampleReport } from '@/lib/sample/sample-report'
import { formatDateRange, formatNumber } from '@/lib/insights/format'
import type { InsightReport } from '@/lib/insights/types'
import { renderSlideCard, type SlideShareContext } from '../render-slide-card'
import { renderShareCard } from '../render-share-card'
import { SHARE_CARD_SIZES, type ShareCardSize } from '../share-image'
import { asCanvas, createFakeCanvas } from './fake-canvas'

function exportReport(): InsightReport {
  const sample = buildSampleReport()
  return { ...sample, meta: { ...sample.meta, source: 'export', ownerHandle: 'dana.owner' } }
}

function render(report: InsightReport, id: string, size: ShareCardSize = 'story') {
  const cards = buildStoryCards(report)
  const index = cards.findIndex((card) => card.id === id)
  expect(index, `slide ${id} exists`).toBeGreaterThanOrEqual(0)
  const info: SlideShareContext = {
    index,
    handle: report.meta.ownerHandle,
    range: formatDateRange(report),
    isSample: report.meta.source === 'sample',
  }
  const canvas = createFakeCanvas()
  renderSlideCard(asCanvas(canvas), cards[index].share, info, size)
  return { canvas, texts: canvas.texts.map((t) => t.text), card: cards[index] }
}

describe('Wrapped slide share images', () => {
  const report = exportReport()
  const cards = buildStoryCards(report)

  it('gives every slide a share spec that mirrors its own hero', () => {
    expect(cards.length).toBeGreaterThan(5)
    for (const card of cards) {
      expect(card.share.eyebrow).toBe(card.eyebrow)
      expect(card.share.figure).toBe(card.figure)
      if (card.figure === undefined) expect(card.share.title).toBe(card.title)
      expect(card.share.caption).toBe(card.caption)
      expect(card.share.tone).toBe(card.tone ?? 'ember')
    }
  })

  it.each(['story', 'square'] as const)('renders every slide at the %s size with its own eyebrow and hero', (size) => {
    for (const card of cards) {
      const { canvas, texts } = render(report, card.id, size)
      expect(canvas.width).toBe(SHARE_CARD_SIZES[size].width)
      expect(canvas.height).toBe(SHARE_CARD_SIZES[size].height)
      expect(texts).toContain(card.eyebrow.toUpperCase())
      if (card.figure !== undefined) expect(texts).toContain(formatNumber(card.figure))
      // The ghost slide number matches the slide's position
      expect(canvas.texts.some((t) => t.stroke && t.text === String(cards.indexOf(card) + 1).padStart(2, '0'))).toBe(true)
    }
  })

  it('draws the message statistics on the messages slide, and nothing from the stories slide', () => {
    const conversations = report.conversations!
    const { texts } = render(report, 'messages')
    const joined = texts.join('\n')
    expect(texts).toContain(formatNumber(conversations.messagesSent + conversations.messagesReceived))
    expect(texts).toContain('Sent')
    expect(texts).toContain('Received')
    expect(texts).toContain(formatNumber(conversations.messagesSent))
    expect(texts).toContain(formatNumber(conversations.messagesReceived))
    expect(joined).toContain('messages sent and')
    expect(joined).not.toContain('stories watched')
    expect(texts).not.toContain('FOLLOWERS')
  })

  it('draws the stories-watched statistics on the stories slide, and nothing from the messages slide', () => {
    const { texts } = render(report, 'story-views')
    const joined = texts.join('\n')
    expect(texts).toContain(formatNumber(report.engagement!.totals.storyViews))
    expect(joined).toContain('stories watched')
    expect(joined).toContain('Counted from the story views in this export.')
    expect(joined).not.toContain('Received')
  })

  it('draws slide-specific content for the other slides', () => {
    const social = report.social!
    expect(render(report, 'followers-following').texts).toEqual(
      expect.arrayContaining([formatNumber(social.followers), formatNumber(social.following), 'FOLLOWERS', 'FOLLOWING']),
    )
    expect(render(report, 'engagement-totals').texts).toEqual(expect.arrayContaining(['POST LIKES', 'COMMENT LIKES', 'STORY LIKES']))
    expect(render(report, 'mutuals').texts.join(' ')).toMatch(/\d+%/)
    const top = report.engagement!.topAccounts[0]
    expect(render(report, 'top-accounts').texts).toContain(`@${top.username}`)
    expect(render(report, 'intro').texts).toContain('@dana.owner')
  })

  it('keeps every drawn text inside the image, even for the tallest slides in a square', () => {
    for (const card of cards) {
      for (const size of ['story', 'square'] as const) {
        const { canvas } = render(report, card.id, size)
        for (const text of canvas.texts.filter((t) => !t.stroke)) {
          expect(text.y, `${card.id} ${size}: ${text.text}`).toBeGreaterThanOrEqual(0)
          expect(text.y, `${card.id} ${size}: ${text.text}`).toBeLessThanOrEqual(canvas.height)
        }
      }
    }
  })

  it('brands the image and marks sample data, without app chrome', () => {
    const sample = buildSampleReport()
    const { texts } = render(sample, 'intro')
    expect(texts).toEqual(expect.arrayContaining(['Followers', 'Insight', 'SAMPLE DATA']))
    // Navigation and buttons are never part of the image
    expect(texts.join(' ')).not.toMatch(/Share stat|Open dashboard|Pause|Play/)
  })
})

describe('dashboard share card', () => {
  it.each(['story', 'square'] as const)('still renders the summary at the %s size', (size) => {
    const report = exportReport()
    const canvas = createFakeCanvas()
    renderShareCard(asCanvas(canvas), report, size)
    const texts = canvas.texts.map((t) => t.text)
    expect(canvas.width).toBe(SHARE_CARD_SIZES[size].width)
    expect(canvas.height).toBe(SHARE_CARD_SIZES[size].height)
    expect(texts).toEqual(expect.arrayContaining(['FollowersInsight', '@dana.owner', 'FOLLOWERS', 'MUTUALS', 'Built with FollowersInsight']))
    expect(texts).toContain(formatNumber(report.social!.followers))
    expect(texts.join(' ')).not.toContain('Instagram·Insight')
  })
})
