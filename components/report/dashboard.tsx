'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Bookmark,
  CalendarDays,
  ChevronDown,
  Clock,
  Eye,
  Film,
  Heart,
  Inbox,
  Info,
  Layers,
  Lock,
  MessageCircle,
  MessagesSquare,
  RotateCcw,
  Send,
  Sparkles,
  TrendingUp,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { ThemeToggle } from '@/components/home/theme-toggle'
import { Wordmark } from '@/components/brand/logo'
import { cn } from '@/lib/utils'
import { useReport } from './report-provider'
import { SampleDataBanner } from './sample-data-banner'
import { DASHBOARD_SECTIONS, DashboardNavigation } from './dashboard-navigation'
import { StatTile } from './stat-tile'
import { BarChart, type BarDatum } from './bar-chart'
import { ChartLegend, StackedChart, type ChartRow, type ChartSeries } from './stacked-chart'
import { SegmentedBar } from './segmented-bar'
import { RingGauge } from './ring-gauge'
import { EmptyState } from './empty-state'
import { SocialList } from './social-list'
import { ConversationsTable } from './conversations-table'
import { ShareStats } from './share-stats'
import { ProfileAvatar, StoriesPreview, StoryGallery } from './report-media'
import { describeStatus, isSampleReport, SECTION_LABELS, sectionStatus } from '@/lib/insights/availability'
import {
  WEEKDAY_ABBR,
  formatDate,
  formatDateRange,
  formatNumber,
  hourLabel,
  monthYearLabel,
  shortMonthLabel,
  weekdayLabel,
} from '@/lib/insights/format'
import type { Account, SectionId, SocialSection } from '@/lib/insights/types'

const ENGAGEMENT_SERIES: ChartSeries[] = [
  { key: 'postLikes', label: 'Post likes', className: 'bg-chart-1' },
  { key: 'commentLikes', label: 'Comment likes', className: 'bg-chart-2' },
  { key: 'storyLikes', label: 'Story likes', className: 'bg-chart-3' },
]

const MESSAGE_SERIES: ChartSeries[] = [
  { key: 'sent', label: 'Sent', className: 'bg-chart-2' },
  { key: 'received', label: 'Received', className: 'bg-chart-1' },
]

function argMax(values: number[]): number {
  let best = 0
  values.forEach((v, i) => {
    if (v > values[best]) best = i
  })
  return best
}

function SectionHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon
  title: string
  description?: string
}) {
  return (
    <div className="flex items-start gap-4">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-ink">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <div>
        <h2 className="text-3xl font-semibold sm:text-4xl">{title}</h2>
        {description ? <p className="mt-1 max-w-2xl text-sm text-text-muted sm:text-base">{description}</p> : null}
      </div>
    </div>
  )
}

function Panel({
  title,
  description,
  aside,
  children,
  className,
}: {
  title?: string
  description?: string
  aside?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('card p-5 sm:p-6', className)}>
      {title ? (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">{title}</h3>
            {description ? <p className="mt-0.5 text-sm text-text-muted">{description}</p> : null}
          </div>
          {aside}
        </div>
      ) : null}
      {children}
    </div>
  )
}

function Highlight({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: LucideIcon
  label: string
  value: string
  detail?: string
}) {
  return (
    <div className="card flex items-start gap-3.5 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-text-muted">{label}</p>
        <p className="mt-0.5 truncate font-display text-xl font-semibold">{value}</p>
        {detail ? <p className="mt-0.5 text-xs text-text-muted">{detail}</p> : null}
      </div>
    </div>
  )
}

function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
        tone === 'accent' ? 'bg-accent text-accent-ink' : 'bg-surface text-text-muted',
      )}
    >
      {children}
    </span>
  )
}

type SocialTab = 'not-following-back' | 'fans' | 'mutuals'

interface SocialTabConfig {
  id: SocialTab
  label: string
  title: string
  description: string
  accounts: Account[]
}

function SocialTabs({ social }: { social: SocialSection }) {
  const [tab, setTab] = useState<SocialTab>('not-following-back')
  const tabRefs = useRef(new Map<SocialTab, HTMLButtonElement>())
  const incomplete = !social.followersListComplete || !social.followingListComplete

  const tabs: SocialTabConfig[] = [
    {
      id: 'not-following-back',
      label: "Don't follow back",
      title: "Accounts that don't follow back",
      description: "You follow them, but they don't follow you.",
      accounts: social.notFollowingBack,
    },
    {
      id: 'fans',
      label: 'Fans',
      title: "Fans you don't follow",
      description: "They follow you, but you don't follow them.",
      accounts: social.notFollowedBack,
    },
    {
      id: 'mutuals',
      label: 'Mutuals',
      title: 'Mutual followers',
      description: 'Accounts you follow who also follow you back.',
      accounts: social.mutuals,
    },
  ]
  const current = tabs.find((t) => t.id === tab) ?? tabs[0]

  // Tabs pattern: arrow keys, Home and End move between tabs; only the selected tab is in the tab order
  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const index = tabs.findIndex((t) => t.id === tab)
    const target =
      event.key === 'ArrowRight' ? (index + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length
      : event.key === 'Home' ? 0
      : event.key === 'End' ? tabs.length - 1
      : null
    if (target === null) return
    event.preventDefault()
    const next = tabs[target].id
    setTab(next)
    tabRefs.current.get(next)?.focus()
  }

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Relationship lists" className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const selected = t.id === tab
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`social-tab-${t.id}`}
              ref={(node) => {
                if (node) tabRefs.current.set(t.id, node)
                else tabRefs.current.delete(t.id)
              }}
              aria-selected={selected}
              aria-controls="social-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={onTabKeyDown}
              className={cn(
                'inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition',
                selected
                  ? 'border-text bg-text text-bg'
                  : 'border-line bg-paper text-text-muted hover:border-text-muted hover:text-text',
              )}
            >
              {t.label}
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 font-mono text-xs',
                  selected ? 'bg-bg/20 text-bg' : 'bg-surface text-text-muted',
                )}
              >
                {formatNumber(t.accounts.length)}
              </span>
            </button>
          )
        })}
      </div>
      <div role="tabpanel" id="social-panel" aria-labelledby={`social-tab-${current.id}`}>
        <SocialList
          key={current.id}
          title={current.title}
          description={current.description}
          accounts={current.accounts}
          incomplete={incomplete}
        />
      </div>
    </div>
  )
}

export function Dashboard() {
  const router = useRouter()
  const { report, media, clearReport } = useReport()
  const [active, setActive] = useState('overview')

  useEffect(() => {
    if (!report) {
      router.replace('/#hero')
      return
    }
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#/, '')
      setActive(DASHBOARD_SECTIONS.some((section) => section.id === hash) ? hash : 'overview')
    }
    onHashChange()
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [report, router])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [active])

  const engagementTotal = useMemo(() => {
    const engagement = report?.engagement
    if (!engagement) return 0
    return engagement.totals.postLikes + engagement.totals.commentLikes + engagement.totals.storyLikes
  }, [report])

  if (!report) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg text-text-muted">
        <p>Opening your report…</p>
      </div>
    )
  }

  const { meta, social, engagement, conversations, content, milestones, notes } = report
  const isSample = isSampleReport(report)
  const range = formatDateRange(report)
  const engagementStatus = sectionStatus(report, 'engagement')

  const monthlyTotals = engagement?.monthly.map((m) => m.postLikes + m.commentLikes + m.storyLikes) ?? []

  const monthlyEngagementRows: ChartRow[] =
    engagement?.monthly.map((m) => ({
      id: m.month,
      label: shortMonthLabel(m.month),
      fullLabel: monthYearLabel(m.month),
      values: { postLikes: m.postLikes, commentLikes: m.commentLikes, storyLikes: m.storyLikes },
    })) ?? []

  const weekdayPeak = engagement ? argMax(engagement.byWeekday) : 0
  const hourPeak = engagement ? argMax(engagement.byHour) : 0

  const weekdayData: BarDatum[] =
    engagement?.byWeekday.map((value, i) => ({
      label: weekdayLabel(i),
      tickLabel: WEEKDAY_ABBR[i] ?? String(i),
      value,
      highlight: i === weekdayPeak,
    })) ?? []

  const hourlyData: BarDatum[] =
    engagement?.byHour.map((value, i) => ({
      label: hourLabel(i),
      tickLabel: i % 4 === 0 ? hourLabel(i).replace(' ', '').toLowerCase() : '',
      value,
      highlight: i === hourPeak,
    })) ?? []

  const followBackRate = social && social.following > 0 ? (social.mutuals.length / social.following) * 100 : 0
  const topAccountMax = Math.max(1, ...(engagement?.topAccounts.map((a) => a.interactions) ?? [1]))

  const messageRows: ChartRow[] =
    conversations?.monthly.map((m) => ({
      id: m.month,
      label: shortMonthLabel(m.month),
      fullLabel: monthYearLabel(m.month),
      values: { sent: m.sent, received: m.received },
    })) ?? []

  const sentShare =
    conversations && conversations.messagesSent + conversations.messagesReceived > 0
      ? (conversations.messagesSent / (conversations.messagesSent + conversations.messagesReceived)) * 100
      : 0

  const startOver = () => {
    clearReport()
    router.push('/')
  }

  const statusDot = (status: string) =>
    status === 'available' ? 'bg-emerald-500' : status === 'incomplete' ? 'bg-amber-500' : 'bg-text-muted/50'

  return (
    <>
      <div className="sticky top-0 z-40">
        <SampleDataBanner report={report} />
        <header className="border-b border-line bg-bg/85 backdrop-blur-md">
          <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <Link href="/#main" aria-label="FollowersInsight home" onClick={clearReport}>
              <Wordmark />
            </Link>
            <div className="flex items-center gap-1.5">
              <span className="mr-2 hidden items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs text-text-muted md:inline-flex">
                <Lock className="size-3.5" aria-hidden="true" /> Processed in your browser
              </span>
              <ThemeToggle />
              <button
                type="button"
                onClick={startOver}
                aria-label="Start over"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-3.5 text-sm font-medium transition hover:bg-surface sm:px-4"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Start over</span>
              </button>
            </div>
          </div>
        </header>
        <div className="border-b border-line bg-bg/90 py-2 backdrop-blur-md lg:hidden">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
            <DashboardNavigation active={active} variant="tabs" />
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 lg:px-8">
        <aside className="hidden lg:block">
          <div className="sticky top-28 space-y-4 pt-10">
            <DashboardNavigation active={active} variant="sidebar" />
            <div className="rounded-2xl border border-dashed border-line p-4 text-xs leading-relaxed text-text-muted">
              <p className="mb-1 flex items-center gap-1.5 font-semibold text-text">
                <Lock className="size-3.5" aria-hidden="true" /> Private by design
              </p>
              Your export is read locally. Message text is never read or shown.
            </div>
          </div>
        </aside>

        <main className="min-w-0 pb-24">
          {/* Overview */}
          <section id="overview" hidden={active !== 'overview'} className="space-y-6 pt-8 lg:pt-10">
            <div className="card hero-glow rise relative overflow-hidden p-6 sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone="accent">{isSample ? 'Sample report' : 'Instagram export'}</Pill>
                    {!meta.isFullYear ? (
                      <Pill>
                        <CalendarDays className="size-3.5" aria-hidden="true" /> Partial period
                      </Pill>
                    ) : null}
                  </div>
                  <h1 className="mt-4 wrap-break-word pb-1 text-4xl font-semibold leading-[1.25] sm:text-5xl">
                    <span className="text-accent">@</span>
                    {meta.ownerHandle ?? 'unknown'}
                  </h1>
                  <span aria-hidden="true" className="mt-2 block h-1.5 w-16 rounded-full bg-accent" />
                  <p className="mt-3 text-text-muted sm:text-lg">Your Instagram, in numbers · {range}</p>
                </div>
                <div className="flex flex-col items-start gap-4 sm:items-end">
                  <div className="flex items-center gap-3 sm:flex-row-reverse">
                    <ProfileAvatar media={isSample ? null : media} handle={meta.ownerHandle} />
                    <StoriesPreview media={isSample ? null : media} />
                  </div>
                  <ShareStats report={report} />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatTile
                label="Followers"
                icon={Users}
                count={social?.followers}
                value={social ? undefined : '—'}
                hint={social ? undefined : 'Analysis for this section is not available yet.'}
              />
              <StatTile
                label="Following"
                icon={UserPlus}
                count={social?.following}
                value={social ? undefined : '—'}
                hint={social ? undefined : 'Analysis for this section is not available yet.'}
              />
              <StatTile
                label="Mutuals"
                icon={UserCheck}
                count={social?.mutuals.length}
                value={social ? undefined : '—'}
                hint={social ? 'Accounts you follow who follow back.' : 'Analysis for this section is not available yet.'}
              />
              <StatTile
                featured
                label="Total engagement"
                icon={Heart}
                count={engagement ? engagementTotal : undefined}
                value={engagement ? undefined : '—'}
                hint={engagement ? 'Post, comment and story likes.' : 'Analysis for this section is not available yet.'}
                spark={monthlyTotals}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <Panel
                className="lg:col-span-2"
                title="Monthly engagement"
                description="Post, comment and story likes per month."
                aside={<ChartLegend series={ENGAGEMENT_SERIES} />}
              >
                {engagement ? (
                  <StackedChart
                    rows={monthlyEngagementRows}
                    series={ENGAGEMENT_SERIES}
                    summary="Monthly engagement as post, comment and story likes"
                  />
                ) : (
                  <EmptyState
                    icon={Heart}
                    title="Engagement unavailable"
                    description="Analysis for this section is not available yet."
                  />
                )}
              </Panel>

              <Panel title="Follow-back rate" description="Share of accounts you follow that follow you back.">
                {social ? (
                  <div>
                    <RingGauge
                      percent={followBackRate}
                      label="follow back"
                      sublabel={`${formatNumber(social.mutuals.length)} of ${formatNumber(social.following)} accounts`}
                    />
                    <p className="mt-4 text-center text-sm text-text-muted">
                      <span className="font-medium text-text">{formatNumber(social.notFollowingBack.length)}</span>{' '}
                      accounts don&apos;t follow you back.
                    </p>
                    <a
                      href="#social-circle"
                      className="mx-auto mt-3 flex w-fit items-center gap-1 text-sm font-medium text-accent hover:underline"
                    >
                      See who they are →
                    </a>
                  </div>
                ) : (
                  <EmptyState
                    icon={Users}
                    title="Social circle unavailable"
                    description="Analysis for this section is not available yet."
                  />
                )}
              </Panel>
            </div>

            {engagement ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Highlight
                  icon={TrendingUp}
                  label="Busiest month"
                  value={engagement.peakMonth ? monthYearLabel(engagement.peakMonth.month) : '—'}
                  detail={engagement.peakMonth ? `${formatNumber(engagement.peakMonth.total)} likes` : undefined}
                />
                <Highlight
                  icon={CalendarDays}
                  label="Most active day"
                  value={weekdayLabel(weekdayPeak)}
                  detail={`${formatNumber(engagement.byWeekday[weekdayPeak] ?? 0)} likes`}
                />
                <Highlight
                  icon={Clock}
                  label="Peak hour"
                  value={hourLabel(hourPeak)}
                  detail={`${formatNumber(engagement.byHour[hourPeak] ?? 0)} likes`}
                />
                <Highlight
                  icon={Trophy}
                  label="Top account"
                  value={engagement.topAccounts[0] ? `@${engagement.topAccounts[0].username}` : '—'}
                  detail={
                    engagement.topAccounts[0]
                      ? `${formatNumber(engagement.topAccounts[0].interactions)} interactions`
                      : undefined
                  }
                />
              </div>
            ) : null}

            {milestones.length > 0 ? (
              <Panel title="Milestones" description="Moments worth remembering from this export.">
                <ul className="grid gap-3 sm:grid-cols-2">
                  {milestones.map((milestone) => (
                    <li key={milestone.id} className="flex items-start gap-3 rounded-xl bg-surface/70 p-4">
                      <Sparkles className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
                      <div>
                        <p className="font-semibold">{milestone.title}</p>
                        <p className="mt-0.5 text-sm text-text-muted">{milestone.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
          </section>

          {/* Social circle */}
          <section id="social-circle" hidden={active !== 'social-circle'} className="space-y-6 pt-8 lg:pt-10">
            <SectionHeading
              icon={Users}
              title="Social circle"
              description="Mutuals, one-way follows and accounts that don't follow back."
            />
            {social ? (
              <>
                <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                  <Panel title="Follow-back rate">
                    <RingGauge
                      percent={followBackRate}
                      label="follow back"
                      sublabel={`${formatNumber(social.mutuals.length)} of ${formatNumber(social.following)} accounts`}
                    />
                  </Panel>
                  <Panel title="Relationship balance" description="How your two lists overlap.">
                    <div className="space-y-6">
                      <div>
                        <p className="mb-2 flex items-baseline justify-between text-sm font-medium">
                          Following
                          <span className="font-mono text-text-muted">{formatNumber(social.following)}</span>
                        </p>
                        <SegmentedBar
                          segments={[
                            { label: 'Follow you back', value: social.mutuals.length, className: 'bg-chart-1' },
                            { label: "Don't follow back", value: social.notFollowingBack.length, className: 'bg-chart-3' },
                          ]}
                        />
                      </div>
                      <div>
                        <p className="mb-2 flex items-baseline justify-between text-sm font-medium">
                          Followers
                          <span className="font-mono text-text-muted">{formatNumber(social.followers)}</span>
                        </p>
                        <SegmentedBar
                          segments={[
                            { label: 'You follow back', value: social.mutuals.length, className: 'bg-chart-1' },
                            { label: "You don't follow", value: social.notFollowedBack.length, className: 'bg-chart-2' },
                          ]}
                        />
                      </div>
                    </div>
                  </Panel>
                </div>
                <SocialTabs social={social} />
              </>
            ) : (
              <EmptyState
                icon={Users}
                title="Social circle unavailable"
                description="Analysis for this section is not available yet."
              />
            )}
          </section>

          {/* Engagement */}
          <section id="engagement" hidden={active !== 'engagement'} className="space-y-6 pt-8 lg:pt-10">
            <SectionHeading
              icon={Heart}
              title="Engagement"
              description="Likes across posts, comments and stories, by month, weekday and hour."
            />
            {engagement ? (
              <>
                {engagementStatus?.status === 'incomplete' ? (
                  <p className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-text">
                    {engagementStatus.note ?? 'Engagement is available but incomplete.'}
                  </p>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatTile label="Post likes" icon={Heart} count={engagement.totals.postLikes} />
                  <StatTile label="Comment likes" icon={MessageCircle} count={engagement.totals.commentLikes} />
                  <StatTile label="Story likes" icon={Sparkles} count={engagement.totals.storyLikes} />
                  <StatTile label="Story views" icon={Eye} count={engagement.totals.storyViews} />
                </div>

                <Panel
                  title="Monthly likes"
                  description="Hover a bar for the exact breakdown."
                  aside={<ChartLegend series={ENGAGEMENT_SERIES} />}
                >
                  <StackedChart
                    rows={monthlyEngagementRows}
                    series={ENGAGEMENT_SERIES}
                    heightClass="h-56"
                    summary="Monthly post, comment and story likes"
                  />
                  <details className="group mt-6 border-t border-line pt-4">
                    <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-text-muted transition hover:text-text">
                      <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden="true" />
                      View as table
                    </summary>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <caption className="sr-only">Monthly post, comment and story likes</caption>
                        <thead>
                          <tr className="border-b border-line text-xs uppercase tracking-wider text-text-muted">
                            <th scope="col" className="py-2 pr-4 font-medium">Month</th>
                            <th scope="col" className="py-2 pr-4 text-right font-medium">Post likes</th>
                            <th scope="col" className="py-2 pr-4 text-right font-medium">Comment likes</th>
                            <th scope="col" className="py-2 text-right font-medium">Story likes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {engagement.monthly.map((m) => (
                            <tr key={m.month} className="border-b border-line/70 transition hover:bg-surface/60">
                              <td className="py-2.5 pr-4 font-medium">{monthYearLabel(m.month)}</td>
                              <td className="py-2.5 pr-4 text-right tabular-nums">{formatNumber(m.postLikes)}</td>
                              <td className="py-2.5 pr-4 text-right tabular-nums">{formatNumber(m.commentLikes)}</td>
                              <td className="py-2.5 text-right tabular-nums">{formatNumber(m.storyLikes)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </Panel>

                <div className="grid gap-6 lg:grid-cols-2">
                  <Panel title="Weekday activity" description={`${weekdayLabel(weekdayPeak)} is your most active day.`}>
                    <BarChart
                      data={weekdayData}
                      summary="Engagement by weekday, Sunday through Saturday"
                      heightClass="h-36"
                      showGrid
                    />
                  </Panel>
                  <Panel title="Hourly activity" description={`You're most active around ${hourLabel(hourPeak)}.`}>
                    <BarChart
                      data={hourlyData}
                      summary="Engagement by hour of day"
                      heightClass="h-36"
                      showGrid
                    />
                  </Panel>
                </div>

                <Panel title="Top accounts" description="The accounts you interact with most.">
                  <ol className="space-y-3">
                    {engagement.topAccounts.map((account, i) => (
                      <li key={account.username} className="flex items-center gap-3">
                        <span
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold',
                            i === 0 ? 'bg-accent text-accent-ink' : 'bg-surface text-text-muted',
                          )}
                        >
                          {i + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="truncate font-medium">@{account.username}</span>
                            <span className="shrink-0 font-mono tabular-nums text-text-muted">
                              {formatNumber(account.interactions)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface">
                            <div
                              className={cn('grow-x h-full rounded-full', i === 0 ? 'bg-accent' : 'bg-text/60')}
                              style={{ width: `${(account.interactions / topAccountMax) * 100}%` }}
                            />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </Panel>
              </>
            ) : (
              <EmptyState
                icon={Heart}
                title="Engagement unavailable"
                description="Analysis for this section is not available yet."
              />
            )}
          </section>

          {/* Conversations */}
          <section id="conversations" hidden={active !== 'conversations'} className="space-y-6 pt-8 lg:pt-10">
            <SectionHeading
              icon={MessageCircle}
              title="Conversations"
              description="Message counts and timing only. Message text is never read or shown."
            />
            {conversations ? (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <StatTile label="Sent" icon={Send} count={conversations.messagesSent} />
                  <StatTile label="Received" icon={Inbox} count={conversations.messagesReceived} />
                  <StatTile label="Conversations" icon={MessagesSquare} count={conversations.totalConversations} />
                </div>

                <Panel
                  title="Monthly sent versus received"
                  description={`You send about ${Math.round(sentShare)}% of the messages in your chats.`}
                  aside={<ChartLegend series={MESSAGE_SERIES} />}
                >
                  <StackedChart
                    rows={messageRows}
                    series={MESSAGE_SERIES}
                    mode="grouped"
                    heightClass="h-56"
                    summary="Monthly messages sent and received"
                  />
                </Panel>

                <Panel title="Top conversations" description="Ranked by total messages.">
                  <ConversationsTable conversations={conversations.top} />
                </Panel>
              </>
            ) : (
              <EmptyState
                icon={MessageCircle}
                title="Conversations unavailable"
                description="Analysis for this section is not available yet."
              />
            )}
          </section>

          {/* Content */}
          <section id="content" hidden={active !== 'content'} className="space-y-6 pt-8 lg:pt-10">
            <SectionHeading
              icon={Bookmark}
              title="Content"
              description="Saved posts, what you watched, and the stories you posted."
            />
            {content ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatTile label="Saved posts" icon={Bookmark} count={content.savedPosts} />
                  <StatTile label="Collections" icon={Layers} count={content.savedCollections} />
                  <StatTile label="Posts viewed" icon={Eye} count={content.postsViewed} />
                  <StatTile label="Videos watched" icon={Film} count={content.videosWatched} />
                </div>
                <Panel title="What you view" description="Posts versus videos.">
                  <SegmentedBar
                    segments={[
                      { label: 'Posts viewed', value: content.postsViewed, className: 'bg-chart-2' },
                      { label: 'Videos watched', value: content.videosWatched, className: 'bg-chart-1' },
                    ]}
                  />
                </Panel>
              </>
            ) : (
              <EmptyState
                icon={Bookmark}
                title="Content unavailable"
                description="Analysis for this section is not available yet."
              />
            )}
            <Panel
              title="Your stories"
              description="Photos from stories you posted, read from your export's media folder on this device. Not stories you watched."
            >
              <StoryGallery media={media} isSample={isSample} />
            </Panel>
          </section>

          {/* About */}
          <section id="about" hidden={active !== 'about'} className="space-y-6 pt-8 lg:pt-10">
            <SectionHeading
              icon={Info}
              title="About the data"
              description="Where this report came from and what it covers."
            />
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Report metadata">
                <dl className="divide-y divide-line text-sm">
                  {[
                    ['Date range', range],
                    ['Report source', isSample ? 'Sample data' : 'Instagram export'],
                    ['Generated', formatDate(meta.generatedAt)],
                    ['Owner', meta.ownerHandle ? `@${meta.ownerHandle}` : 'Unknown'],
                    ['Full year', meta.isFullYear ? 'Yes' : 'No — this is a partial period'],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4 py-3">
                      <dt className="text-text-muted">{label}</dt>
                      <dd className="text-right font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </Panel>

              <Panel title="Section coverage" description="What was found in the export.">
                <ul className="divide-y divide-line text-sm">
                  {(Object.keys(report.availability) as SectionId[]).map((id) => {
                    const { status } = report.availability[id]
                    return (
                      <li key={id} className="flex items-start justify-between gap-4 py-3">
                        <span className="flex items-center gap-2.5 font-medium">
                          <span className={cn('size-2 shrink-0 rounded-full', statusDot(status))} aria-hidden="true" />
                          {SECTION_LABELS[id]}
                        </span>
                        <span className="text-right text-text-muted">{describeStatus(status)}</span>
                      </li>
                    )
                  })}
                </ul>
              </Panel>
            </div>

            <Panel title="Completeness and notes">
              <div className="space-y-4 text-sm">
                <p className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-text">
                  {isSample
                    ? 'This is sample data. Your file has not been analyzed yet.'
                    : 'This report was built from your export.'}
                </p>
                {notes.length > 0 ? (
                  <ul className="list-disc space-y-1.5 pl-5 text-text-muted">
                    {notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-text-muted">No additional data-quality notes.</p>
                )}
                {milestones.length === 0 ? (
                  <p className="text-text-muted">No milestones were found in this export.</p>
                ) : null}
              </div>
            </Panel>
          </section>
        </main>
      </div>
    </>
  )
}
