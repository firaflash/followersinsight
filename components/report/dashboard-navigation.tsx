import { Bookmark, Eye, Heart, Info, MessageCircle, Users, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface DashboardSectionLink {
  id: string
  label: string
  icon: LucideIcon
}

export const DASHBOARD_SECTIONS: DashboardSectionLink[] = [
  { id: 'overview', label: 'Overview', icon: Eye },
  { id: 'social-circle', label: 'Social circle', icon: Users },
  { id: 'engagement', label: 'Engagement', icon: Heart },
  { id: 'conversations', label: 'Conversations', icon: MessageCircle },
  { id: 'content', label: 'Content', icon: Bookmark },
  { id: 'about', label: 'About the data', icon: Info },
]

export function DashboardNavigation({
  active,
  variant = 'tabs',
}: {
  active: string
  variant?: 'tabs' | 'sidebar'
}) {
  const sidebar = variant === 'sidebar'

  return (
    <nav
      aria-label="Dashboard sections"
      className={cn(sidebar ? '' : '-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6')}
    >
      <div className={cn(sidebar ? 'flex flex-col gap-1' : 'flex gap-1.5')}>
        {DASHBOARD_SECTIONS.map(({ id, label, icon: Icon }) => {
          const isActive = active === id
          return (
            <a
              key={id}
              href={`#${id}`}
              aria-current={isActive ? 'true' : undefined}
              className={cn(
                'inline-flex items-center gap-2.5 whitespace-nowrap text-sm font-medium transition',
                sidebar ? 'rounded-xl px-3 py-2.5' : 'rounded-full px-3.5 py-2',
                isActive
                  ? 'bg-text text-bg shadow-sm'
                  : 'text-text-muted hover:bg-surface hover:text-text',
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {label}
            </a>
          )
        })}
      </div>
    </nav>
  )
}
