import { formatNumber } from '@/lib/insights/format'
import { cn } from '@/lib/utils'

export interface Segment {
  label: string
  value: number
  /** Tailwind background class, e.g. "bg-chart-1" */
  className: string
}

export function SegmentedBar({ segments, className }: { segments: Segment[]; className?: string }) {
  const total = segments.reduce((acc, s) => acc + s.value, 0)
  const pct = (value: number) => (total > 0 ? (value / total) * 100 : 0)
  const summary = segments.map((s) => `${s.label}: ${formatNumber(s.value)} (${Math.round(pct(s.value))}%)`).join(', ')

  return (
    <div className={className}>
      <div
        role="img"
        aria-label={summary}
        className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface"
      >
        {segments.map((s) =>
          s.value > 0 ? (
            <div key={s.label} className={cn('grow-x h-full first:rounded-l-full last:rounded-r-full', s.className)} style={{ width: `${pct(s.value)}%` }} />
          ) : null,
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {segments.map((s) => (
          <li key={s.label} className="inline-flex items-center gap-2">
            <span className={cn('size-2.5 rounded-[3px]', s.className)} aria-hidden="true" />
            <span className="text-text-muted">{s.label}</span>
            <span className="font-mono font-medium tabular-nums">{formatNumber(s.value)}</span>
            <span className="font-mono text-xs text-text-muted">{Math.round(pct(s.value))}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
