'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Bookmark,
  Eye,
  Heart,
  Inbox,
  Info,
  MessageCircle,
  RotateCcw,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { ThemeToggle } from '@/components/home/theme-toggle'
import { useReport } from './report-provider'
import { SampleDataBanner } from './sample-data-banner'
import { DASHBOARD_SECTIONS, DashboardNavigation } from './dashboard-navigation'
import { StatTile } from './stat-tile'
import { BarChart, type BarDatum } from './bar-chart'
import { EmptyState } from './empty-state'
import { SocialList } from './social-list'
import { ConversationsTable } from './conversations-table'
import { ShareStats } from './share-stats'
import {
  describeStatus,
  isSampleReport,
  SECTION_LABELS,
  sectionStatus,
} from '@/lib/insights/availability'
import {
  WEEKDAY_ABBR,
  formatDate,
  formatDateRange,
  formatNumber,
  hourLabel,
  monthName,
  shortMonthLabel,
} from '@/lib/insights/format'
import type { MessagePoint, SectionId } from '@/lib/insights/types'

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
    <div className="flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div>
        <h2 className="text-2xl font-semibold sm:text-3xl">{title}</h2>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-text-muted">{description}</p>
        ) : null}
      </div>
    </div>
  )
}

function MessageMonthlyChart({ monthly }: { monthly: MessagePoint[] }) {
  const max = Math.max(1, ...monthly.flatMap((m) => [m.sent, m.received]))
  const summary = monthly
    .map((m) => `${monthName(m.month)}: ${formatNumber(m.sent)} sent, ${formatNumber(m.received)} received`)
    .join('; ')

  return (
    <figure>
      <div className="mb-2 flex items-center gap-4 text-xs text-text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-text/70" aria-hidden="true" /> Sent
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-accent" aria-hidden="true" /> Received
        </span>
      </div>
      <div className="flex h-40 items-end gap-1" aria-hidden="true">
        {monthly.map((m) => (
          <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-0.5">
            <div
              className="w-full rounded-t-[3px] bg-text/70"
              style={{ height: `${(m.sent / max) * 100}%` }}
            />
            <div
              className="w-full rounded-t-[3px] bg-accent"
              style={{ height: `${(m.received / max) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1" aria-hidden="true">
        {monthly.map((m) => (
          <span
            key={m.month}
            className="min-w-0 flex-1 truncate text-center font-mono text-[10px] text-text-muted"
          >
            {shortMonthLabel(m.month)}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">Monthly messages sent and received: {summary}</figcaption>
    </figure>
  )
}

export function Dashboard() {
  const router = useRouter()
  const { report, clearReport } = useReport()
  const [active, setActive] = useState('overview')

  useEffect(() => {
    if (!report) {
      router.replace('/')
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

  const monthlyEngagementData: BarDatum[] =
    engagement?.monthly.map((m) => ({
      label: shortMonthLabel(m.month),
      value: m.postLikes + m.commentLikes + m.storyLikes,
      highlight: engagement.peakMonth?.month === m.month,
    })) ?? []

  const weekdayData: BarDatum[] =
    engagement?.byWeekday.map((value, i) => ({
      label: WEEKDAY_ABBR[i] ?? String(i),
      value,
    })) ?? []

  const hourlyData: BarDatum[] =
    engagement?.byHour.map((value, i) => ({ label: hourLabel(i), value })) ?? []

  const startOver = () => {
    clearReport()
    router.push('/')
  }

  return (
    <>
      <SampleDataBanner report={report} />

      <header className="border-b border-line bg-paper">
        <div className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">
                {isSample ? 'Sample report' : 'Instagram export'}
              </p>
              <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Your Instagram, in numbers</h1>
              <p className="mt-2 text-text-muted">
                <span className="font-medium text-text">@{meta.ownerHandle ?? 'unknown'}</span>
                <span aria-hidden="true"> · </span>
                {range}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <button
                type="button"
                onClick={startOver}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-medium transition hover:bg-surface"
              >
                <RotateCcw className="size-4" aria-hidden="true" /> Start over
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="border-b border-line bg-bg/95">
        <div className="mx-auto w-full max-w-[1180px] px-4 py-3 sm:px-6 lg:px-8">
          <DashboardNavigation active={active} />
        </div>
      </div>

      <main className="mx-auto w-full max-w-[1180px] px-4 pb-24 sm:px-6 lg:px-8">
        <section id="overview" hidden={active !== 'overview'} className="scroll-mt-24 pt-12">
          <SectionHeading
            icon={Eye}
            title="Overview"
            description="The headline numbers from your export."
          />
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/10 px-5 py-4">
            <p className="max-w-md text-sm text-text">
              Save a snapshot of these stats as an image, or grab a ready-to-post Instagram story.
            </p>
            <ShareStats report={report} />
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label="Followers"
              value={social ? formatNumber(social.followers) : '—'}
              hint={social ? undefined : 'Analysis for this section is not available yet.'}
            />
            <StatTile
              label="Following"
              value={social ? formatNumber(social.following) : '—'}
              hint={social ? undefined : 'Analysis for this section is not available yet.'}
            />
            <StatTile
              label="Mutuals"
              value={social ? formatNumber(social.mutuals.length) : '—'}
              hint={social ? 'Accounts you follow who follow back.' : 'Analysis for this section is not available yet.'}
            />
            <StatTile
              label="Total engagement"
              value={engagement ? formatNumber(engagementTotal) : '—'}
              hint={engagement ? 'Post, comment and story likes.' : 'Analysis for this section is not available yet.'}
            />
          </div>

          <div className="mt-8 rounded-2xl border border-line bg-paper p-5 sm:p-6">
            <h3 className="text-lg font-semibold">Monthly engagement</h3>
            <p className="mt-1 text-sm text-text-muted">Post, comment and story likes per month.</p>
            {engagement ? (
              <BarChart
                className="mt-5"
                data={monthlyEngagementData}
                summary="Monthly engagement as post, comment and story likes"
              />
            ) : (
              <EmptyState
                className="mt-5"
                icon={Heart}
                title="Engagement unavailable"
                description="Analysis for this section is not available yet."
              />
            )}
          </div>
        </section>

        <section id="social-circle" hidden={active !== 'social-circle'} className="scroll-mt-24 pt-16">
          <SectionHeading
            icon={Users}
            title="Social circle"
            description="Mutuals, one-way follows and accounts that don't follow back."
          />
          <div className="mt-6 space-y-4">
            {social ? (
              <>
                <SocialList
                  title="Accounts that don't follow back"
                  description="You follow them, but they don't follow you."
                  accounts={social.notFollowingBack}
                  incomplete={!social.followersListComplete || !social.followingListComplete}
                />
                <SocialList
                  title="Fans you don't follow"
                  description="They follow you, but you don't follow them."
                  accounts={social.notFollowedBack}
                  incomplete={!social.followersListComplete || !social.followingListComplete}
                />
                <SocialList
                  title="Mutual followers"
                  description="Accounts you follow who also follow you back."
                  accounts={social.mutuals}
                  incomplete={!social.followersListComplete || !social.followingListComplete}
                />
              </>
            ) : (
              <EmptyState
                icon={Users}
                title="Social circle unavailable"
                description="Analysis for this section is not available yet."
              />
            )}
          </div>
        </section>

        <section id="engagement" hidden={active !== 'engagement'} className="scroll-mt-24 pt-16">
          <SectionHeading
            icon={Heart}
            title="Engagement"
            description="Likes across posts, comments and stories, by month, weekday and hour."
          />
          {engagement ? (
            <div className="mt-6 space-y-6">
              {sectionStatus(report, 'engagement')?.status === 'incomplete' ? (
                <p className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-text">
                  Engagement is available but incomplete. November is a partial month in this sample.
                </p>
              ) : null}

              <div className="overflow-x-auto rounded-2xl border border-line bg-paper p-5 sm:p-6">
                <h3 className="text-lg font-semibold">Monthly likes</h3>
                <table className="mt-4 w-full border-collapse text-left text-sm">
                  <caption className="sr-only">Monthly post, comment and story likes</caption>
                  <thead>
                    <tr className="border-b border-line text-text-muted">
                      <th scope="col" className="py-2 pr-4 font-medium">Month</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Post likes</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Comment likes</th>
                      <th scope="col" className="py-2 text-right font-medium">Story likes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {engagement.monthly.map((m) => (
                      <tr key={m.month} className="border-b border-line/70">
                        <td className="py-2.5 pr-4 font-medium">{monthName(m.month)}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">{formatNumber(m.postLikes)}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">{formatNumber(m.commentLikes)}</td>
                        <td className="py-2.5 text-right tabular-nums">{formatNumber(m.storyLikes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
                  <h3 className="text-lg font-semibold">Weekday activity</h3>
                  <BarChart
                    className="mt-5"
                    data={weekdayData}
                    summary="Engagement by weekday, Sunday through Saturday"
                    heightClass="h-32"
                  />
                </div>
                <div className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
                  <h3 className="text-lg font-semibold">Hourly activity</h3>
                  <BarChart
                    className="mt-5"
                    data={hourlyData}
                    summary="Engagement by hour of day"
                    heightClass="h-32"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
                <h3 className="text-lg font-semibold">Top accounts</h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <caption className="sr-only">Top accounts by interactions</caption>
                    <thead>
                      <tr className="border-b border-line text-text-muted">
                        <th scope="col" className="py-2 pr-4 font-medium">#</th>
                        <th scope="col" className="py-2 pr-4 font-medium">Username</th>
                        <th scope="col" className="py-2 text-right font-medium">Interactions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {engagement.topAccounts.map((account, i) => (
                        <tr key={account.username} className="border-b border-line/70">
                          <td className="py-2.5 pr-4 text-text-muted">{i + 1}</td>
                          <td className="py-2.5 pr-4 font-medium">@{account.username}</td>
                          <td className="py-2.5 text-right tabular-nums">{formatNumber(account.interactions)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <EmptyState
              className="mt-6"
              icon={Heart}
              title="Engagement unavailable"
              description="Analysis for this section is not available yet."
            />
          )}
        </section>

        <section id="conversations" hidden={active !== 'conversations'} className="scroll-mt-24 pt-16">
          <SectionHeading
            icon={MessageCircle}
            title="Conversations"
            description="Message counts and timing only. Message text is never read or shown."
          />
          {conversations ? (
            <div className="mt-6 space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <StatTile label="Sent" value={formatNumber(conversations.messagesSent)} />
                <StatTile label="Received" value={formatNumber(conversations.messagesReceived)} />
                <StatTile label="Conversations" value={formatNumber(conversations.totalConversations)} />
              </div>
              <div className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
                <h3 className="text-lg font-semibold">Monthly sent versus received</h3>
                <div className="mt-5">
                  <MessageMonthlyChart monthly={conversations.monthly} />
                </div>
              </div>
              <div className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
                <h3 className="text-lg font-semibold">Top conversations</h3>
                <div className="mt-4">
                  <ConversationsTable conversations={conversations.top} />
                </div>
              </div>
            </div>
          ) : (
            <EmptyState
              className="mt-6"
              icon={MessageCircle}
              title="Conversations unavailable"
              description="Analysis for this section is not available yet."
            />
          )}
        </section>

        <section id="content" hidden={active !== 'content'} className="scroll-mt-24 pt-16">
          <SectionHeading
            icon={Bookmark}
            title="Content"
            description="Saved posts, collections and what you watched."
          />
          {content ? (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile label="Saved posts" value={formatNumber(content.savedPosts)} />
              <StatTile label="Collections" value={formatNumber(content.savedCollections)} />
              <StatTile label="Posts viewed" value={formatNumber(content.postsViewed)} />
              <StatTile label="Videos watched" value={formatNumber(content.videosWatched)} />
            </div>
          ) : (
            <EmptyState
              className="mt-6"
              icon={Bookmark}
              title="Content unavailable"
              description="Analysis for this section is not available yet."
            />
          )}
        </section>

        <section id="about" hidden={active !== 'about'} className="scroll-mt-24 pt-16">
          <SectionHeading
            icon={Info}
            title="About the data"
            description="Where this report came from and what it covers."
          />
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
              <h3 className="text-lg font-semibold">Report metadata</h3>
              <dl className="mt-4 divide-y divide-line text-sm">
                {[
                  ['Date range', range],
                  ['Report source', isSample ? 'Sample data' : 'Instagram export'],
                  ['Generated', formatDate(meta.generatedAt)],
                  ['Owner', meta.ownerHandle ? `@${meta.ownerHandle}` : 'Unknown'],
                  ['Full year', meta.isFullYear ? 'Yes' : 'No — this is a partial period'],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-text-muted">{label}</dt>
                    <dd className="text-right font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="space-y-6">
              <div className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
                <h3 className="text-lg font-semibold">Available sections</h3>
                <ul className="mt-4 space-y-2 text-sm">
                  {(Object.keys(report.availability) as SectionId[])
                    .filter((id) => ['available', 'incomplete'].includes(report.availability[id].status))
                    .map((id) => (
                      <li key={id} className="flex items-start justify-between gap-4">
                        <span className="font-medium">{SECTION_LABELS[id]}</span>
                        <span className="text-right text-text-muted">
                          {describeStatus(report.availability[id].status)}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
                <h3 className="text-lg font-semibold">Unavailable sections</h3>
                <div className="mt-4">
                  {(Object.keys(report.availability) as SectionId[]).filter((id) =>
                    ['absent', 'empty', 'unsupported'].includes(report.availability[id].status),
                  ).length === 0 ? (
                    <EmptyState
                      icon={Inbox}
                      title="No unavailable sections"
                      description="All supported sections are available in this report."
                    />
                  ) : (
                    <ul className="space-y-2 text-sm">
                      {(Object.keys(report.availability) as SectionId[])
                        .filter((id) => ['absent', 'empty', 'unsupported'].includes(report.availability[id].status))
                        .map((id) => (
                          <li key={id} className="flex items-start justify-between gap-4">
                            <span className="font-medium">{SECTION_LABELS[id]}</span>
                            <span className="text-right text-text-muted">
                              {describeStatus(report.availability[id].status)}
                            </span>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-line bg-paper p-5 sm:p-6">
            <h3 className="text-lg font-semibold">Completeness and notes</h3>
            <div className="mt-4 space-y-4 text-sm">
              <p className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-text">
                {isSample
                  ? 'This is sample data. Your file has not been analyzed yet.'
                  : 'This report was built from your export.'}
              </p>
              {notes.length > 0 ? (
                <ul className="list-disc space-y-1 pl-5 text-text-muted">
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
          </div>
        </section>
      </main>
    </>
  )
}
