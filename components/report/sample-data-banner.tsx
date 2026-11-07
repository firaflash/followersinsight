import type { InsightReport } from '@/lib/insights/types'
import { isSampleReport } from '@/lib/insights/availability'

export function SampleDataBanner({ report }: { report: InsightReport }) {
  if (!isSampleReport(report)) return null

  return (
    <div
      role="status"
      className="border-b border-accent/25 bg-accent/12 px-4 py-2 text-center"
    >
      <p className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs text-text-muted">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-text">
          <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
          Sample data
        </span>
        <span aria-hidden="true" className="hidden text-text-muted/50 sm:inline">·</span>
        <span>Your file hasn&apos;t been analyzed yet.</span>
      </p>
    </div>
  )
}
