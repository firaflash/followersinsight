import { formatNumber } from '@/lib/insights/format'
import { cn } from '@/lib/utils'

export interface BarDatum {
  label: string
  value: number
  highlight?: boolean
}

export function BarChart({
  data,
  summary,
  unit = '',
  className,
  barClassName,
  labelClassName,
  heightClass = 'h-40',
}: {
  data: BarDatum[]
  summary: string
  unit?: string
  className?: string
  barClassName?: string
  labelClassName?: string
  heightClass?: string
}) {
  const max = Math.max(1, ...data.map((d) => d.value))

  return (
    <figure className={cn('w-full', className)}>
      <div className={cn('flex items-end gap-1', heightClass)} aria-hidden="true">
        {data.map((d) => {
          const pct = d.value <= 0 ? 0 : Math.max((d.value / max) * 100, 2)
          return (
            <div key={d.label} className="flex h-full min-w-0 flex-1 flex-col justify-end">
              <div
                className={cn(
                  'w-full rounded-t-[3px]',
                  d.highlight ? 'bg-accent' : 'bg-text/70',
                  barClassName,
                )}
                style={{ height: `${pct}%` }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-1.5 flex gap-1" aria-hidden="true">
        {data.map((d) => (
          <span
            key={d.label}
            className={cn(
              'min-w-0 flex-1 truncate text-center font-mono text-[10px] text-text-muted',
              labelClassName,
            )}
          >
            {d.label}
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
