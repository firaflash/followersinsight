import type { InsightReport } from '@/lib/insights/types'
import { isSampleReport } from '@/lib/insights/availability'

export function SampleDataBanner({ report }: { report: InsightReport }) {
  if (!isSampleReport(report)) return null

  return (
    <div
      role="status"
      className="border-b border-accent-ink/25 bg-accent px-4 py-1.5 text-center text-xs font-semibold text-accent-ink sm:text-sm"
    >
      Showing sample data. Your file hasn&apos;t been analyzed yet.
    </div>
  )
}
