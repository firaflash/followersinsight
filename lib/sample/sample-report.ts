import type { Account, ConversationSummary, InsightReport, MessagePoint, MonthPoint, RankedAccount } from '@/lib/insights/types'
import { deriveRelationships, toSocialSection } from '@/lib/insights/relationships'

// Everything below is invented. Usernames are fake and generated.
const A = ['moon', 'pixel', 'velvet', 'echo', 'amber', 'nova', 'dusty', 'lunar', 'wild', 'quiet', 'rapid', 'solar']
const B = ['fox', 'cafe', 'studio', 'tide', 'garden', 'lens', 'notes', 'bird', 'loop', 'trail', 'bloom', 'wave']
const handle = (i: number) => `${A[i % 12]}_${B[(i * 5 + 3) % 12]}${100 + i}`

const DAY = 86_400_000
const account = (index: number): Account => ({
  username: handle(index),
  followedAt: index % 9 === 0 ? null : Date.UTC(2023, 0, 1) + index * 6 * DAY,
})

// Splits `total` across weights so the parts add up exactly.
function distribute(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  const raw = weights.map((w) => (w / sum) * total)
  const out = raw.map(Math.floor)
  const left = total - out.reduce((a, b) => a + b, 0)
  const order = [...raw.keys()].sort((x, y) => raw[y] - out[y] - (raw[x] - out[x]))
  for (let i = 0; i < left; i++) out[order[i]]++
  return out
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

export function buildSampleReport(): InsightReport {
  // Social: 406 following = 241 mutual + 165 not following back; 318 followers = 241 + 77 not followed back.
  const following = Array.from({ length: 406 }, (_, index) => account(index))
  const followers = [
    ...following.slice(0, 241),
    ...Array.from({ length: 77 }, (_, index) => account(406 + index)),
  ]
  const social = toSocialSection(deriveRelationships(followers, following, true, true))

  // Engagement: Jan 1 to Nov 3 2026 (November is a partial month).
  const months = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'].map((m) => `2026-${m}`)
  const post = [41, 55, 38, 62, 70, 58, 95, 74, 66, 52, 9]
  const comment = [18, 22, 15, 30, 26, 24, 41, 33, 29, 20, 3]
  const storyL = [6, 9, 5, 12, 10, 8, 17, 11, 9, 7, 1]
  const storyV = [260, 310, 240, 400, 380, 350, 520, 450, 420, 330, 40]
  const monthly: MonthPoint[] = months.map((month, i) => ({
    month,
    postLikes: post[i],
    commentLikes: comment[i],
    storyLikes: storyL[i],
    storyViews: storyV[i],
  }))
  const totals = {
    postLikes: sum(post),
    commentLikes: sum(comment),
    storyLikes: sum(storyL),
    storyViews: sum(storyV),
  }
  const interactions = totals.postLikes + totals.commentLikes + totals.storyLikes
  const peak = monthly
    .map((m) => ({ month: m.month, total: m.postLikes + m.commentLikes + m.storyLikes }))
    .reduce((a, b) => (b.total > a.total ? b : a))

  const topAccounts: RankedAccount[] = distribute(Math.round(interactions * 0.18), [30, 22, 18, 15, 12, 10, 8, 6])
    .map((n, i) => ({ username: handle(i * 7), interactions: n }))

  // Conversations: 8 named threads plus the rest. Totals are derived so everything adds up.
  const top: ConversationSummary[] = (
    [
      ['Group: study crew', true, 612, 1480],
      ['amber_lens103', false, 540, 566],
      ['velvet_cafe107', false, 301, 322],
      ['nova_trail111', false, 188, 170],
      ['Group: weekend plans', true, 140, 390],
      ['echo_notes115', false, 96, 120],
      ['wild_bird119', false, 74, 61],
      ['solar_wave123', false, 55, 49],
    ] as const
  ).map(([title, isGroup, sent, received], index) => ({
    title,
    isGroup,
    sent,
    received,
    lastMessageAt: Date.UTC(2026, 9, 28 - index * 3),
  }))

  const restSent = 420
  const restReceived = 380
  const messagesSent = sum(top.map((t) => t.sent)) + restSent
  const messagesReceived = sum(top.map((t) => t.received)) + restReceived
  const weights = [5, 6, 5, 8, 9, 7, 12, 10, 9, 8, 1]
  const sentMonthly = distribute(messagesSent, weights)
  const receivedMonthly = distribute(messagesReceived, weights)
  const messageMonthly: MessagePoint[] = months.map((month, i) => ({
    month,
    sent: sentMonthly[i],
    received: receivedMonthly[i],
  }))

  return {
    meta: {
      source: 'sample',
      ownerHandle: 'sample.user',
      generatedAt: Date.UTC(2026, 10, 3),
      rangeStart: Date.UTC(2026, 0, 1),
      rangeEnd: Date.UTC(2026, 10, 3),
      isFullYear: false,
    },
    availability: {
      social: { status: 'available', note: null },
      engagement: { status: 'incomplete', note: 'November is a partial month in this sample.' },
      conversations: { status: 'available', note: null },
      content: { status: 'available', note: null },
      milestones: { status: 'available', note: null },
    },
    social,
    engagement: {
      totals,
      monthly,
      byWeekday: distribute(interactions, [14, 12, 12, 13, 14, 17, 18]),
      byHour: distribute(interactions, [1, 1, 1, 1, 1, 1, 2, 3, 4, 4, 4, 5, 6, 6, 5, 5, 6, 7, 9, 11, 12, 10, 6, 3]),
      topAccounts,
      peakMonth: peak,
    },
    conversations: {
      totalConversations: 34,
      messagesSent,
      messagesReceived,
      top,
      monthly: messageMonthly,
    },
    content: { savedPosts: 24, savedCollections: 3, postsViewed: 1260, videosWatched: 940 },
    milestones: [
      { id: 'peak', title: 'Your busiest month', detail: `July, with ${peak.total.toLocaleString('en-US')} likes across posts, comments and stories.` },
      { id: 'stories', title: 'Story watcher', detail: `You viewed ${totals.storyViews.toLocaleString('en-US')} stories.` },
    ],
    notes: [
      'This is sample data. Every username and number is invented.',
      'The range ends on Nov 3, 2026, so this is not a full year.',
      'Relationship lists describe the current state of the export, not historical unfollows.',
    ],
  }
}

export const SAMPLE_REPORT: InsightReport = buildSampleReport()
