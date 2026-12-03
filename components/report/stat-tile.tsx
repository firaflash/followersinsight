'use client'

import type { LucideIcon } from 'lucide-react'
import { formatNumber } from '@/lib/insights/format'
import { cn } from '@/lib/utils'
import { Sparkline } from './sparkline'
import { useCountUp } from './use-count-up'

export function StatTile({
  label,
  value,
  count,
  hint,
  icon: Icon,
  spark,
  featured = false,
  className,
}: {
  label: string
  /** Pre-formatted value. Ignored when `count` is provided. */
  value?: string
  /** Numeric value that animates up on mount. */
  count?: number
  hint?: string
  icon?: LucideIcon
  spark?: number[]
  featured?: boolean
  className?: string
}) {
  const animated = useCountUp(count ?? 0, 900)
  const display = count !== undefined ? formatNumber(animated) : (value ?? '—')

  return (
    <div
      className={cn(
        'card group relative flex min-w-0 flex-col overflow-hidden p-5 transition [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:shadow-md',
        featured && 'border-accent/50 bg-accent/10',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-text-muted">{label}</p>
        {Icon ? (
          <span
            className={cn(
              'flex size-8 items-center justify-center rounded-full bg-surface text-text-muted transition group-hover:bg-accent group-hover:text-accent-ink',
              featured && 'bg-accent text-accent-ink',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <div className="mt-3 [container-type:inline-size]">
        <p className="whitespace-nowrap font-display text-[clamp(1.75rem,15cqw,2.6rem)] font-semibold leading-tight tabular-nums tracking-tight">
          {display}
        </p>
      </div>
      {hint ? <p className="mt-1.5 text-sm text-text-muted">{hint}</p> : null}
      {spark && spark.length > 1 ? <Sparkline values={spark} className="mt-4" /> : null}
    </div>
  )
}
