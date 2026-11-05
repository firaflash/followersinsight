import { cn } from '@/lib/utils'

export interface DashboardSectionLink {
  id: string
  label: string
}

export const DASHBOARD_SECTIONS: DashboardSectionLink[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'social-circle', label: 'Social circle' },
  { id: 'engagement', label: 'Engagement' },
  { id: 'conversations', label: 'Conversations' },
  { id: 'content', label: 'Content' },
  { id: 'about', label: 'About the data' },
]

export function DashboardNavigation({ active }: { active: string }) {
  return (
    <nav aria-label="Dashboard sections" className="overflow-x-auto">
      <div className="flex gap-1">
        {DASHBOARD_SECTIONS.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={active === id ? 'true' : undefined}
            className={cn(
              'whitespace-nowrap rounded-full px-4 py-2 text-sm transition',
              active === id
                ? 'bg-text text-bg'
                : 'text-text-muted hover:bg-surface hover:text-text',
            )}
          >
            {label}
          </a>
        ))}
      </div>
    </nav>
  )
}
