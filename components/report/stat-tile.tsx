import { cn } from '@/lib/utils'

export function StatTile({
  label,
  value,
  hint,
  className,
}: {
  label: string
  value: string
  hint?: string
  className?: string
}) {
  return (
    <div className={cn('rounded-2xl border border-line bg-paper p-5', className)}>
      <p className="text-sm text-text-muted">{label}</p>
      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums sm:text-4xl">{value}</p>
      {hint ? <p className="mt-2 text-sm text-text-muted">{hint}</p> : null}
    </div>
  )
}
