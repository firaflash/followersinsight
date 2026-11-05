import type { InsightReport } from '@/lib/insights/types'
import { isSampleReport } from '@/lib/insights/availability'

export function SampleDataBanner({ report }: { report: InsightReport }) {
  if (!isSampleReport(report)) return null

  return (
    <div
      role="status"
      className="sticky top-0 z-40 border-b border-accent-ink/25 bg-accent px-4 py-2 text-center text-sm font-semibold text-accent-ink"
    >
      Showing sample data. Your file hasn&apos;t been analyzed yet.
    </div>
  )
}
