import type { ReactNode } from 'react'
import type { InsightReport } from '@/lib/insights/types'
import {
  formatDateRange,
  formatNumber,
  hourLabel,
  monthName,
  shortMonthLabel,
  weekdayLabel,
} from '@/lib/insights/format'
import { BarChart, type BarDatum } from './bar-chart'

export interface StoryCardDef {
  id: string
  eyebrow: string
  title: string
  body: ReactNode
  action?: { label: string; href: string }
}

function BigNumber({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-mono text-4xl font-semibold tabular-nums sm:text-5xl">{value}</p>
      <p className="mt-1 text-sm text-text-muted">{label}</p>
    </div>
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

  cards.push({
    id: 'intro',
    eyebrow: isSample ? 'Sample data' : 'Your Instagram',
    title: meta.ownerHandle ?? 'Your year',
    body: (
      <div className="space-y-1 text-text-muted">
        <p>{range}</p>
        {isSample ? (
          <p>Invented numbers. Your file hasn&apos;t been analyzed yet.</p>
        ) : null}
        {!meta.isFullYear ? <p>This is not a full-year report.</p> : null}
      </div>
    ),
  })

  const socialComplete =
    social !== null && social.followersListComplete && social.followingListComplete

  if (social) {
    cards.push({
      id: 'followers-following',
      eyebrow: 'Social circle',
      title: 'Your people',
      body: socialComplete ? (
        <div className="flex items-start justify-around gap-6">
          <BigNumber value={formatNumber(social.followers)} label="Followers" />
          <BigNumber value={formatNumber(social.following)} label="Following" />
        </div>
      ) : (
        <p className="text-text-muted">
          Follower or following data is incomplete, so we can&apos;t show definitive counts here.
        </p>
      ),
    })

    if (socialComplete) {
      cards.push({
        id: 'mutuals',
        eyebrow: 'Mutuals',
        title: formatNumber(social.mutuals.length),
        body: (
          <p className="text-text-muted">
            People you follow who also follow you back.
          </p>
        ),
      })

      cards.push({
        id: 'not-following-back',
        eyebrow: 'One-way follows',
        title: `${formatNumber(social.notFollowingBack.length)} don&apos;t follow back`,
        body: (
          <p className="text-text-muted">
            Based on your current follower and following lists, not historical unfollows.
          </p>
        ),
      })
    }
  }

  if (engagement) {
    const engagementTotal =
      engagement.totals.postLikes + engagement.totals.commentLikes + engagement.totals.storyLikes

    cards.push({
      id: 'engagement-totals',
      eyebrow: 'Engagement',
      title: formatNumber(engagementTotal),
      body: (
        <div className="flex flex-wrap items-start justify-around gap-6">
          <BigNumber value={formatNumber(engagement.totals.postLikes)} label="Post likes" />
          <BigNumber value={formatNumber(engagement.totals.commentLikes)} label="Comment likes" />
          <BigNumber value={formatNumber(engagement.totals.storyLikes)} label="Story likes" />
        </div>
      ),
    })

    if (engagement.peakMonth) {
      const monthlyData: BarDatum[] = engagement.monthly.map((m) => ({
        label: shortMonthLabel(m.month),
        value: m.postLikes + m.commentLikes + m.storyLikes,
        highlight: m.month === engagement.peakMonth?.month,
      }))
      const summary = monthlyData
        .map((d) => `${d.label}: ${formatNumber(d.value)} post, comment and story likes`)
        .join(', ')

      cards.push({
        id: 'busiest-month',
        eyebrow: 'Busiest month',
        title: monthName(engagement.peakMonth.month),
        body: (
          <div>
            <BarChart
              data={monthlyData}
              summary={summary}
              heightClass="h-32"
              className="mx-auto max-w-md"
            />
            <p className="mt-4 text-text-muted">
              {formatNumber(engagement.peakMonth.total)} post, comment and story likes.
            </p>
          </div>
        ),
      })
    }

    const peakWeekday = argMax(engagement.byWeekday)
    const peakHour = argMax(engagement.byHour)
    cards.push({
      id: 'busiest-weekday-hour',
      eyebrow: 'Your rhythm',
      title: `${weekdayLabel(peakWeekday)}, ${hourLabel(peakHour)}`,
      body: (
        <div className="flex items-start justify-around gap-6">
          <BigNumber value={weekdayLabel(peakWeekday)} label="Busiest weekday" />
          <BigNumber value={hourLabel(peakHour)} label="Busiest hour" />
        </div>
      ),
    })

    if (engagement.topAccounts.length > 0) {
      cards.push({
        id: 'top-accounts',
        eyebrow: 'Top accounts',
        title: 'Your most-liked',
        body: (
          <ol className="mx-auto max-w-sm divide-y divide-line text-left">
            {engagement.topAccounts.slice(0, 3).map((account, index) => (
              <li key={account.username} className="flex items-center justify-between gap-4 py-3">
                <span className="font-medium">@{account.username}</span>
                <span className="font-mono text-sm text-text-muted">
                  {formatNumber(account.interactions)} interactions
                </span>
              </li>
            ))}
          </ol>
        ),
      })
    }

    cards.push({
      id: 'story-views',
      eyebrow: 'Stories',
      title: formatNumber(engagement.totals.storyViews),
      body: <p className="text-text-muted">Story views recorded during this period.</p>,
    })
  }

  if (conversations) {
    const topConversation = conversations.top[0] ?? null
    cards.push({
      id: 'messages',
      eyebrow: 'Messages',
      title: formatNumber(conversations.messagesSent + conversations.messagesReceived),
      body: (
        <div>
          <div className="flex items-start justify-around gap-6">
            <BigNumber value={formatNumber(conversations.messagesSent)} label="Sent" />
            <BigNumber value={formatNumber(conversations.messagesReceived)} label="Received" />
          </div>
          {topConversation ? (
            <p className="mt-5 text-text-muted">
              Top conversation: <span className="font-medium text-text">{topConversation.title}</span>
            </p>
          ) : null}
        </div>
      ),
    })
  }

  if (milestones.length > 0) {
    cards.push({
      id: 'milestones',
      eyebrow: 'Milestones',
      title: 'Moments worth keeping',
      body: (
        <ul className="mx-auto max-w-sm space-y-4 text-left">
          {milestones.map((milestone) => (
            <li key={milestone.id}>
              <p className="font-display text-xl font-semibold">{milestone.title}</p>
              <p className="mt-1 text-sm text-text-muted">{milestone.detail}</p>
            </li>
          ))}
        </ul>
      ),
    })
  }

  cards.push({
    id: 'summary',
    eyebrow: 'That&apos;s a wrap',
    title: 'See the full picture',
    body: (
      <p className="text-text-muted">
        Every section, every list, every number from {range.toLowerCase()}.
      </p>
    ),
    action: { label: 'Open dashboard', href: '/dashboard' },
  })

  return cards
}
