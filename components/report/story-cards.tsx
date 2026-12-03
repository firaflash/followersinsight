import type { ReactNode } from 'react'
import { CalendarDays, Eye, Heart, MessageCircle, Sparkles, Users } from 'lucide-react'
import type { InsightReport } from '@/lib/insights/types'
import {
  WEEKDAY_ABBR,
  formatDateRange,
  formatNumber,
  hourLabel,
  monthYearLabel,
  shortMonthLabel,
  weekdayLabel,
} from '@/lib/insights/format'
import { BarChart, type BarDatum } from './bar-chart'
import { RingGauge } from './ring-gauge'
import { SegmentedBar } from './segmented-bar'
import { Sparkline } from './sparkline'

export type StoryTone = 'ember' | 'ink' | 'sand'

export interface StoryCardDef {
  id: string
  eyebrow: string
  /** Headline shown when there is no numeric hero value. */
  title?: string
  /** Numeric hero value, rendered as an animated count-up. */
  figure?: number
  /** One-line description directly underneath the hero. */
  caption?: string
  body: ReactNode
  action?: { label: string; href: string }
  tone?: StoryTone
  emphasis?: 'display' | 'title'
}

const DAY = 86_400_000

function Chip({ children, icon: Icon }: { children: ReactNode; icon?: typeof CalendarDays }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line/80 bg-paper/70 px-3 py-1.5 text-xs text-text-muted backdrop-blur-sm">
      {Icon ? <Icon className="size-3.5" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}

function Stat({ value, label, icon: Icon }: { value: string; label: string; icon?: typeof Users }) {
  return (
    <div className="min-w-0 text-center">
      {Icon ? <Icon className="mx-auto mb-2 size-4 text-accent" aria-hidden="true" /> : null}
      <p className="font-display text-[clamp(1.6rem,5vw,2.6rem)] font-semibold leading-none tabular-nums tracking-tight">
        {value}
      </p>
      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-text-muted">{label}</p>
    </div>
  )
}

function StatRow({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-md grid-cols-3 divide-x divide-line rounded-2xl border border-line/80 bg-paper/55 py-4 backdrop-blur-sm">
      {children}
    </div>
  )
}

function Avatar({ username, rank }: { username: string; rank: number }) {
  const initials = username.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '??'
  return (
    <span
      className={
        rank === 0
          ? 'grid size-10 shrink-0 place-items-center rounded-full bg-accent font-mono text-[11px] font-semibold uppercase text-accent-ink'
          : 'grid size-10 shrink-0 place-items-center rounded-full border border-line bg-paper/70 font-mono text-[11px] font-semibold uppercase text-text-muted'
      }
      aria-hidden="true"
    >
      {initials}
    </span>
  )
}

function RankedList({
  accounts,
  max,
  limit = 5,
}: {
  accounts: { username: string; interactions: number }[]
  max: number
  limit?: number
}) {
  return (
    <ol className="mx-auto w-full max-w-md space-y-3.5 text-left">
      {accounts.slice(0, limit).map((account, i) => (
        <li key={account.username} className="flex items-center gap-3">
          <Avatar username={account.username} rank={i} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium">@{account.username}</span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-text-muted">
                {formatNumber(account.interactions)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-text/10">
              <div
                className={i === 0 ? 'grow-x h-full rounded-full bg-accent' : 'grow-x h-full rounded-full bg-text/45'}
                style={{ width: `${Math.max((account.interactions / max) * 100, 3)}%`, animationDelay: `${i * 60}ms` }}
              />
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

function argMax(values: number[]): number {
  let best = 0
  for (let i = 1; i < values.length; i++) if (values[i] > values[best]) best = i
  return best
}

export function buildStoryCards(report: InsightReport): StoryCardDef[] {
  const cards: StoryCardDef[] = []
  const { meta, social, engagement, conversations, milestones } = report
  const range = formatDateRange(report)
  const isSample = meta.source === 'sample'

  const rangeDays =
    meta.rangeStart !== null && meta.rangeEnd !== null
      ? Math.max(1, Math.round((meta.rangeEnd - meta.rangeStart) / DAY) + 1)
      : null

  const engagementTotal = engagement
    ? engagement.totals.postLikes + engagement.totals.commentLikes + engagement.totals.storyLikes
    : 0

  if (social) {
    const socialComplete = social.followersListComplete && social.followingListComplete
    const followBackRate = social.following > 0 ? (social.mutuals.length / social.following) * 100 : 0

    cards.push({
      id: 'followers-following',
      eyebrow: 'Your people',
      title: 'Your people',
      tone: 'ink',
      body: (
        <div className="w-full space-y-7">
          <div className="mx-auto flex max-w-md items-start justify-center gap-8 sm:gap-16">
            <Stat icon={Users} value={formatNumber(social.followers)} label="Followers" />
            <span aria-hidden="true" className="mt-1 h-16 w-px shrink-0 bg-line" />
            <Stat icon={Users} value={formatNumber(social.following)} label="Following" />
          </div>
          {socialComplete ? (
            <p className="mx-auto max-w-sm text-sm leading-6 text-text-muted">
              <span className="font-medium text-text">{formatNumber(social.notFollowedBack.length)}</span> accounts follow
              you without a follow back ·{' '}
              <span className="font-medium text-text">{formatNumber(social.notFollowingBack.length)}</span> the other way
              around.
            </p>
          ) : (
            <p className="mx-auto max-w-sm text-sm leading-6 text-text-muted">
              Follower or following data is incomplete, so these counts are a snapshot rather than a definitive list.
            </p>
          )}
        </div>
      ),
    })

    if (socialComplete) {
      cards.push({
        id: 'mutuals',
        eyebrow: 'Mutuals',
        figure: social.mutuals.length,
        caption: 'people follow you back',
        tone: 'sand',
        body: (
          <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-6 sm:flex-row sm:justify-center sm:gap-10">
            <RingGauge
              percent={followBackRate}
              label="follow back"
              sublabel={`${formatNumber(social.mutuals.length)} of ${formatNumber(social.following)} accounts`}
              className="size-32 shrink-0"
            />
            <p className="max-w-xs text-center text-sm leading-6 text-text-muted sm:text-left">
              Of the{' '}
              <span className="font-medium text-text">{formatNumber(social.following)}</span> accounts you follow,{' '}
              <span className="font-medium text-text">{formatNumber(social.mutuals.length)}</span> are a two-way street.
            </p>
          </div>
        ),
      })

      cards.push({
        id: 'not-following-back',
        eyebrow: 'One-way follows',
        figure: social.notFollowingBack.length,
        caption: "don't follow you back",
        tone: 'ember',
        body: (
          <div className="w-full space-y-5">
            {social.notFollowingBack.length > 0 ? (
              <ul className="mx-auto flex max-w-md flex-wrap justify-center gap-2">
                {social.notFollowingBack.slice(0, 6).map((account) => (
                  <li
                    key={account.username}
                    className="rounded-full border border-line/80 bg-paper/70 px-3 py-1.5 font-mono text-[11px] text-text-muted"
                  >
                    @{account.username}
                  </li>
                ))}
                {social.notFollowingBack.length > 6 ? (
                  <li className="rounded-full border border-dashed border-line px-3 py-1.5 font-mono text-[11px] text-text-muted">
                    +{formatNumber(social.notFollowingBack.length - 6)} more
                  </li>
                ) : null}
              </ul>
            ) : null}
            <p className="mx-auto max-w-sm text-xs leading-5 text-text-muted">
              Based on your current follower and following lists, not historical unfollows.
            </p>
          </div>
        ),
      })
    }
  }

  if (engagement) {
    const monthly: BarDatum[] = engagement.monthly.map((m) => ({
      label: shortMonthLabel(m.month),
      value: m.postLikes + m.commentLikes + m.storyLikes,
      highlight: m.month === engagement.peakMonth?.month,
    }))

    cards.push({
      id: 'engagement-totals',
      eyebrow: 'Engagement',
      figure: engagementTotal,
      caption: 'likes given across posts, comments and stories',
      tone: 'ink',
      body: (
        <div className="w-full space-y-5">
          <StatRow>
            <div className="px-2">
              <Stat value={formatNumber(engagement.totals.postLikes)} label="Post likes" />
            </div>
            <div className="px-2">
              <Stat value={formatNumber(engagement.totals.commentLikes)} label="Comment likes" />
            </div>
            <div className="px-2">
              <Stat value={formatNumber(engagement.totals.storyLikes)} label="Story likes" />
            </div>
          </StatRow>
          <p className="text-xs text-text-muted">Every like recorded in this export, counted once.</p>
        </div>
      ),
    })

    if (engagement.peakMonth) {
      const peakTotal =
        engagement.peakMonth.total > 0
          ? Math.round((engagement.peakMonth.total / Math.max(1, engagementTotal)) * 100)
          : 0
      cards.push({
        id: 'busiest-month',
        eyebrow: 'Busiest month',
        title: monthYearLabel(engagement.peakMonth.month),
        caption: 'was your loudest month',
        tone: 'ember',
        emphasis: 'title',
        body: (
          <div className="w-full space-y-4">
            <BarChart
              data={monthly}
              summary="Post, comment and story likes by month"
              heightClass="h-28 sm:h-32"
              className="mx-auto max-w-xl"
            />
            <p className="text-sm text-text-muted">
              <span className="font-medium text-text">{formatNumber(engagement.peakMonth.total)}</span> likes ·{' '}
              {peakTotal}% of the year
            </p>
          </div>
        ),
      })
    }

    const peakWeekday = argMax(engagement.byWeekday)
    const peakHour = argMax(engagement.byHour)
    const weekdayTable: BarDatum[] = engagement.byWeekday.map((value, i) => ({
      label: weekdayLabel(i),
      tickLabel: WEEKDAY_ABBR[i] ?? String(i),
      value,
      highlight: i === peakWeekday,
    }))

    cards.push({
      id: 'rhythm',
      eyebrow: 'Your rhythm',
      title: `${weekdayLabel(peakWeekday)}, ${hourLabel(peakHour)}`,
      caption: 'is when you show up most',
      tone: 'sand',
      emphasis: 'title',
      body: (
        <div className="w-full space-y-5">
          <div className="mx-auto max-w-lg">
            <BarChart data={weekdayTable} summary="Likes by weekday" heightClass="h-20" />
          </div>
          <p className="text-sm text-text-muted">
            The hour you like most things: <span className="font-medium text-text">{hourLabel(peakHour)}</span>.
          </p>
        </div>
      ),
    })

    if (engagement.topAccounts.length > 0) {
      const topAccountMax = Math.max(1, ...engagement.topAccounts.map((a) => a.interactions))
      cards.push({
        id: 'top-accounts',
        eyebrow: 'Top accounts',
        title: 'Your most-liked',
        caption: 'people whose posts you keep tapping',
        tone: 'ink',
        emphasis: 'title',
        body: <RankedList accounts={engagement.topAccounts} max={topAccountMax} />,
      })
    }

    cards.push({
      id: 'story-views',
      eyebrow: 'Stories',
      figure: engagement.totals.storyViews,
      caption: 'stories watched',
      tone: 'sand',
      body: (
        <div className="w-full max-w-md">
          <Sparkline values={engagement.monthly.map((m) => m.storyViews)} className="h-10" />
          <p className="mt-4 inline-flex items-center gap-2 text-sm text-text-muted">
            <Eye className="size-4 text-accent" aria-hidden="true" />
            Counted from the story views in this export.
          </p>
        </div>
      ),
    })
  }

  if (conversations) {
    const totalMessages = conversations.messagesSent + conversations.messagesReceived
    const topConversation = conversations.top[0] ?? null

    cards.push({
      id: 'messages',
      eyebrow: 'Messages',
      figure: totalMessages,
      caption: 'messages sent and received',
      tone: 'ember',
      body: (
        <div className="w-full max-w-md space-y-5">
          <SegmentedBar
            segments={[
              { label: 'Sent', value: conversations.messagesSent, className: 'bg-chart-1' },
              { label: 'Received', value: conversations.messagesReceived, className: 'bg-chart-2' },
            ]}
          />
          {topConversation ? (
            <p className="inline-flex items-center gap-2 text-sm text-text-muted">
              <MessageCircle className="size-4 text-accent" aria-hidden="true" />
              Most active: <span className="font-medium text-text">{topConversation.title}</span>
            </p>
          ) : null}
          <p className="text-xs text-text-muted">Counts and timing only. Message text is never read or shown.</p>
        </div>
      ),
    })
  }

  if (milestones.length > 0) {
    cards.push({
      id: 'milestones',
      eyebrow: 'Milestones',
      title: 'Moments worth keeping',
      caption: 'pulled from the numbers in your export',
      tone: 'ink',
      emphasis: 'title',
      body: (
        <ul className="mx-auto w-full max-w-md space-y-3 text-left">
          {milestones.slice(0, 3).map((milestone) => (
            <li key={milestone.id} className="rounded-2xl border border-line/80 bg-paper/60 p-4 backdrop-blur-sm">
              <p className="flex items-center gap-2 font-display text-base font-semibold">
                <Sparkles className="size-4 shrink-0 text-accent" aria-hidden="true" />
                {milestone.title}
              </p>
              <p className="mt-1 text-sm leading-6 text-text-muted">{milestone.detail}</p>
            </li>
          ))}
        </ul>
      ),
    })
  }

  cards.push({
    id: 'summary',
    eyebrow: "That's a wrap",
    title: 'See the full picture',
    caption: 'every list and number, in one dashboard',
    tone: 'ember',
    emphasis: 'title',
    body: (
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-wrap justify-center gap-2">
          <Chip icon={Users}>Social circle</Chip>
          <Chip icon={Heart}>Engagement</Chip>
          <Chip icon={MessageCircle}>Conversations</Chip>
        </div>
        <p className="text-sm leading-6 text-text-muted">
          The dashboard has every section from {range.toLowerCase()}, including the accounts behind the numbers.
        </p>
      </div>
    ),
    action: { label: 'Open dashboard', href: '/dashboard' },
  })

  const intro: StoryCardDef = {
    id: 'intro',
    eyebrow: isSample ? 'Sample report' : 'Your Instagram',
    title: meta.ownerHandle ? `@${meta.ownerHandle}` : 'Your year',
    emphasis: 'display',
    tone: 'ember',
    body: (
      <div className="w-full space-y-6">
        <p className="mx-auto max-w-md text-balance font-display text-xl leading-snug sm:text-2xl">
          Your year in {cards.length + 1} moments.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Chip icon={CalendarDays}>{range}</Chip>
          {rangeDays ? <Chip>{formatNumber(rangeDays)} days</Chip> : null}
          {!meta.isFullYear ? <Chip>Partial period</Chip> : null}
        </div>
        {isSample ? (
          <p className="mx-auto max-w-sm text-xs leading-5 text-text-muted">
            Previewing invented numbers so you can see the experience. Your file was inspected, not analyzed.
          </p>
        ) : null}
      </div>
    ),
  }

  cards.unshift(intro)
  return cards
}
