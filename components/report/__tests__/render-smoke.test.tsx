// Renders whole report screens to HTML in Node and checks for React errors and invalid markup.
// Effects do not run here, so this covers the first render, not interaction.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { InsightReport, MonthPoint } from '@/lib/insights/types'
import { buildSampleReport } from '@/lib/sample/sample-report'
import { Dashboard } from '../dashboard'
import { StoryViewer } from '../story-viewer'
import { Wordmark } from '@/components/brand/logo'
import { ThemeToggle } from '@/components/home/theme-toggle'
import { UploadZone } from '@/components/home/upload-zone'

// vi.mock calls are hoisted above the imports, so shared mock state must be hoisted too
const state = vi.hoisted(() => ({ report: null as InsightReport | null }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => '/',
}))
vi.mock('@/components/report/report-provider', () => ({
  useReport: () => ({ report: state.report, setReport: vi.fn(), clearReport: vi.fn() }),
  ReportProvider: ({ children }: { children: unknown }) => children,
}))

/** A report whose monthly data spans 13 months (two Novembers), like a real one-year export. */
function thirteenMonthReport(): InsightReport {
  const sample = buildSampleReport()
  const months = ['2025-11', '2025-12', ...Array.from({ length: 11 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)]
  const monthly: MonthPoint[] = months.map((month, i) => ({ month, postLikes: i + 1, commentLikes: 1, storyLikes: 1, storyViews: 2 }))
  if (!sample.engagement || !sample.conversations) throw new Error('sample report changed')
  return {
    ...sample,
    meta: { ...sample.meta, source: 'export', rangeStart: Date.UTC(2025, 10, 7), rangeEnd: Date.UTC(2026, 10, 7) },
    engagement: { ...sample.engagement, monthly, peakMonth: { month: '2026-11', total: 15 } },
    conversations: { ...sample.conversations, monthly: months.map((month) => ({ month, sent: 1, received: 2 })) },
  }
}

const duplicateIds = (html: string) => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])
  return ids.filter((id, i) => ids.indexOf(id) !== i)
}

let errors: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  errors.mockRestore()
  state.report = null
})

describe.each([
  ['sample report', buildSampleReport],
  ['13-month export report', thirteenMonthReport],
])('%s', (_, makeReport) => {
  it('renders the dashboard without React errors or duplicate ids', () => {
    state.report = makeReport()
    const html = renderToStaticMarkup(<Dashboard />)
    expect(errors).not.toHaveBeenCalled()
    expect(duplicateIds(html)).toEqual([])
    expect(html).toContain('Social circle')
  })

  it('renders every Wrapped slide without React errors', () => {
    const report = makeReport()
    const html = renderToStaticMarkup(<StoryViewer report={report} />)
    expect(errors).not.toHaveBeenCalled()
    expect(duplicateIds(html)).toEqual([])
  })
})

describe('month labels', () => {
  it('tells two Novembers apart in the dashboard table and tooltips', () => {
    state.report = thirteenMonthReport()
    const html = renderToStaticMarkup(<Dashboard />)
    expect(html).toContain('November 2025')
    expect(html).toContain('November 2026')
  })
})

describe('shared chrome', () => {
  it('gives each logo its own clip-path id', () => {
    const html = renderToStaticMarkup(
      <>
        <Wordmark />
        <Wordmark />
      </>,
    )
    expect(duplicateIds(html)).toEqual([])
    const [first, second] = [...html.matchAll(/clip-path="url\(#([^)]+)\)"/g)].map((match) => match[1])
    expect(first).toBeDefined()
    expect(first).not.toBe(second)
  })

  it('renders the theme toggle with the server snapshot (light) and an accessible name', () => {
    const html = renderToStaticMarkup(<ThemeToggle />)
    expect(html).toContain('aria-label="Switch to dark theme"')
  })

  it('renders the idle upload zone as a single button with a removed-from-tab-order file input', () => {
    const html = renderToStaticMarkup(<UploadZone />)
    expect(errors).not.toHaveBeenCalled()
    expect(html).toMatch(/role="button"[^>]*aria-label="Upload Instagram ZIP export"/)
    expect(html).toMatch(/<input[^>]*type="file"[^>]*tabindex="-1"/)
  })
})
