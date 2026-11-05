import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function EmptyState({
  icon: Icon,
  title,
  description,
  className,
}: {
  icon: LucideIcon
  title: string
  description?: string
  className?: string
}) {
  return (
    <div className={cn('rounded-2xl border border-dashed border-line bg-paper/60 p-8 text-center', className)}>
      <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-surface text-text-muted">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-4 font-display text-lg font-semibold">{title}</p>
      {description ? <p className="mx-auto mt-1 max-w-md text-sm text-text-muted">{description}</p> : null}
    </div>
  )
}
