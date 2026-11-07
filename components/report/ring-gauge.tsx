import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'

export function RingGauge({
  percent,
  label,
  sublabel,
  className,
}: {
  percent: number
  label: string
  sublabel?: string
  className?: string
}) {
  const clamped = Math.max(0, Math.min(100, percent))
  const r = 52
  const c = 2 * Math.PI * r

  return (
    <div
      role="img"
      aria-label={`${label}: ${Math.round(clamped)} percent${sublabel ? `. ${sublabel}` : ''}`}
      className={cn('relative mx-auto size-40', className)}
    >
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--line)" strokeWidth="10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped / 100)}
          style={{ '--len': c, animation: 'draw 1s cubic-bezier(0.2,0.7,0.2,1) both' } as CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-3xl font-semibold tabular-nums">{Math.round(clamped)}%</span>
        <span className="text-[11px] uppercase tracking-wider text-text-muted">{label}</span>
      </div>
    </div>
  )
}
