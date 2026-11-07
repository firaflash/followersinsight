import { formatNumber } from '@/lib/insights/format'
import { cn } from '@/lib/utils'

export interface BarDatum {
  label: string
  value: number
  highlight?: boolean
  /** Text shown under the bar. Defaults to `label`; use '' to hide it. */
  tickLabel?: string
}

export function BarChart({
  data,
  summary,
  unit = '',
  className,
  barClassName,
  labelClassName,
  heightClass = 'h-40',
  showGrid = false,
}: {
  data: BarDatum[]
  summary: string
  unit?: string
  className?: string
  barClassName?: string
  labelClassName?: string
  heightClass?: string
  showGrid?: boolean
}) {
  const max = Math.max(1, ...data.map((d) => d.value))

  return (
    <figure className={cn('w-full', className)}>
      <div className={cn('relative', heightClass)} aria-hidden="true">
        {showGrid ? (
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
        ) : null}
        <div className={cn('relative flex h-full items-end gap-1', showGrid && 'pl-11')}>
          {data.map((d, i) => {
            const pct = d.value <= 0 ? 0 : Math.max((d.value / max) * 100, 2)
            return (
              <div key={`${i}-${d.label}`} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                <div
                  role="presentation"
                  className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-text px-2 py-1 font-mono text-[11px] text-bg opacity-0 shadow-lg transition group-hover:opacity-100"
                >
                  {d.label}: {formatNumber(d.value)}
                  {unit ? ` ${unit}` : ''}
                </div>
                <div
                  className={cn(
                    'bar w-full rounded-t-[4px] transition-opacity group-hover:opacity-80',
                    d.highlight ? 'bg-accent' : 'bg-text/70',
                    barClassName,
                  )}
                  style={{ height: `${pct}%`, animationDelay: `${i * 25}ms` }}
                />
              </div>
            )
          })}
        </div>
      </div>
      <div className={cn('mt-1.5 flex h-4 gap-1', showGrid && 'pl-11')} aria-hidden="true">
        {data.map((d, i) => (
          <span key={`${i}-${d.label}`} className="relative min-w-0 flex-1">
            <span
              className={cn(
                'absolute left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] text-text-muted',
                d.highlight && 'font-semibold text-text',
                labelClassName,
              )}
            >
              {d.tickLabel ?? d.label}
            </span>
          </span>
        ))}
      </div>
      <figcaption className="sr-only">
        {summary}
        {unit ? ` Values are ${unit}.` : ''} {data.map((d) => `${d.label}: ${formatNumber(d.value)}`).join(', ')}
      </figcaption>
    </figure>
  )
}
