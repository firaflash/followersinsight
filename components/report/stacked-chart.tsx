import { formatNumber } from '@/lib/insights/format'
import { cn } from '@/lib/utils'

export interface ChartSeries {
  key: string
  label: string
  /** Tailwind background class, e.g. "bg-chart-1" */
  className: string
}

export interface ChartRow {
  /** Unique, stable identity of the row (e.g. "2026-03"). Labels can repeat, e.g. two Novembers. */
  id: string
  label: string
  /** Longer label for tooltips and screen readers */
  fullLabel?: string
  values: Record<string, number>
}

export function ChartLegend({ series }: { series: ChartSeries[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
      {series.map((s) => (
        <li key={s.key} className="inline-flex items-center gap-1.5">
          <span className={cn('size-2.5 rounded-[3px]', s.className)} aria-hidden="true" />
          {s.label}
        </li>
      ))}
    </ul>
  )
}

export function StackedChart({
  rows,
  series,
  mode = 'stacked',
  summary,
  heightClass = 'h-48',
  className,
}: {
  rows: ChartRow[]
  series: ChartSeries[]
  mode?: 'stacked' | 'grouped'
  summary: string
  heightClass?: string
  className?: string
}) {
  const totalOf = (row: ChartRow) => series.reduce((acc, s) => acc + (row.values[s.key] ?? 0), 0)
  const max = Math.max(
    1,
    ...rows.map((row) =>
      mode === 'stacked' ? totalOf(row) : Math.max(0, ...series.map((s) => row.values[s.key] ?? 0)),
    ),
  )

  const caption = rows
    .map(
      (row) =>
        `${row.fullLabel ?? row.label}: ${series.map((s) => `${formatNumber(row.values[s.key] ?? 0)} ${s.label.toLowerCase()}`).join(', ')}`,
    )
    .join('; ')

  return (
    <figure className={cn('w-full', className)}>
      <div className={cn('relative', heightClass)} aria-hidden="true">
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          {[max, max / 2, 0].map((tick, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-9 shrink-0 text-right font-mono text-[10px] text-text-muted">
                {formatNumber(Math.round(tick))}
              </span>
              <span className="h-px flex-1 bg-line/70" />
            </div>
          ))}
        </div>

        <div className="relative flex h-full items-end gap-1.5 pl-11">
          {rows.map((row, i) => (
            <div key={row.id} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
              <div
                role="presentation"
                className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 min-w-28 -translate-x-1/2 rounded-lg bg-text px-2.5 py-1.5 text-[11px] text-bg opacity-0 shadow-lg transition group-hover:opacity-100"
              >
                <p className="font-semibold">{row.fullLabel ?? row.label}</p>
                {series.map((s) => (
                  <p key={s.key} className="flex items-center justify-between gap-3 font-mono">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={cn('size-2 rounded-full', s.className)} />
                      {s.label}
                    </span>
                    <span>{formatNumber(row.values[s.key] ?? 0)}</span>
                  </p>
                ))}
              </div>

              {mode === 'stacked' ? (
                <div
                  className="bar flex w-full flex-col-reverse overflow-hidden rounded-t-[4px] transition-opacity group-hover:opacity-85"
                  style={{ height: `${(totalOf(row) / max) * 100}%`, animationDelay: `${i * 30}ms` }}
                >
                  {series.map((s) => {
                    const total = totalOf(row)
                    const share = total > 0 ? ((row.values[s.key] ?? 0) / total) * 100 : 0
                    return <div key={s.key} className={s.className} style={{ height: `${share}%` }} />
                  })}
                </div>
              ) : (
                <div className="flex h-full items-end gap-0.5">
                  {series.map((s) => (
                    <div
                      key={s.key}
                      className={cn('bar min-w-0 flex-1 rounded-t-[3px] transition-opacity group-hover:opacity-85', s.className)}
                      style={{
                        height: `${Math.max(((row.values[s.key] ?? 0) / max) * 100, row.values[s.key] ? 2 : 0)}%`,
                        animationDelay: `${i * 30}ms`,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-1.5 flex gap-1.5 pl-11" aria-hidden="true">
        {rows.map((row) => (
          <span key={row.id} className="min-w-0 flex-1 truncate text-center font-mono text-[10px] text-text-muted">
            {row.label}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">
        {summary}. {caption}
      </figcaption>
    </figure>
  )
}
