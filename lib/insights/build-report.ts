// Builds the app's InsightReport from a NormalizedExport. Pure and deterministic given `now`.
//
// Every number in a report section is a plain `number`, so a section is only built when every
// dataset it needs is readable (available, partial or empty). Otherwise the section is null and its
// availability explains why; missing data never turns into a zero.
//
// Dates: all calendar grouping (months, weekdays, hours) uses UTC, the same zone format.ts uses to
// display dates. Records without a usable timestamp count toward totals but not toward any
// date-based figure.

import { formatDate, formatNumber, monthName } from './format'
import type { Dataset, DataSectionId, NormalizedConversation, NormalizedExport, NormalizedInteraction, NormalizedRelationship } from './normalize'
import { deriveRelationships, toSocialSection } from './relationships'
import type {
  Account,
  ConversationSummary,
  ConversationsSection,
  EngagementSection,
  Epoch,
  InsightReport,
  MessagePoint,
  Milestone,
  MonthPoint,
  RankedAccount,
  SectionAvailability,
  SocialSection,
} from './types'

export type BuildReportOptions = {
  /** Report generation time (UTC ms). Defaults to the current time. */
  readonly now?: Epoch
}

const TOP_ACCOUNTS = 10
const TOP_CONVERSATIONS = 10
const MAX_WARNING_NOTES = 20

type Readable<T> = Extract<Dataset<T>, { readonly records: readonly T[] }>

function readable<T>(dataset: Dataset<T>): dataset is Readable<T> {
  return dataset.status === 'empty' || dataset.status === 'partial' || dataset.status === 'available'
}

// ---------- UTC calendar helpers ----------

/** "YYYY-MM" of a UTC timestamp. */
export function utcMonth(timestamp: Epoch): string {
  const date = new Date(timestamp)
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

/** Every month from `first` to `last` inclusive ("YYYY-MM"). */
function monthsBetween(first: string, last: string): string[] {
  const months: string[] = []
  let year = Number(first.slice(0, 4))
  let month = Number(first.slice(5, 7))
  const end = Number(last.slice(0, 4)) * 12 + Number(last.slice(5, 7))
  while (year * 12 + month <= end) {
    months.push(`${year}-${String(month).padStart(2, '0')}`)
    month++
    if (month > 12) {
      month = 1
      year++
    }
  }
  return months
}

function monthLabel(month: string): string {
  return `${monthName(month)} ${month.slice(0, 4)}`
}

function firstAndLastMonth(months: Iterable<string>): { first: string; last: string } | null {
  let first: string | null = null
  let last: string | null = null
  for (const month of months) {
    if (first === null || month < first) first = month
    if (last === null || month > last) last = month
  }
  return first === null || last === null ? null : { first, last }
}

/** True when [start, end] contains at least one whole UTC calendar year. */
export function coversFullCalendarYear(start: Epoch, end: Epoch): boolean {
  const firstYear = new Date(start).getUTCFullYear()
  const lastYear = new Date(end).getUTCFullYear()
  for (let year = firstYear; year <= lastYear; year++) {
    if (start <= Date.UTC(year, 0, 1) && end >= Date.UTC(year + 1, 0, 1) - 1) return true
  }
  return false
}

class DateRange {
  start: Epoch | null = null
  end: Epoch | null = null
  add(timestamp: Epoch | null): void {
    if (timestamp === null) return
    if (this.start === null || timestamp < this.start) this.start = timestamp
    if (this.end === null || timestamp > this.end) this.end = timestamp
  }
}

// ---------- social ----------

/** One account per username (first occurrence wins), so split or repeated records count once. */
function uniqueAccounts(records: readonly NormalizedRelationship[]): Account[] {
  const seen = new Set<string>()
  const accounts: Account[] = []
  for (const { username, timestamp } of records) {
    if (seen.has(username)) continue
    seen.add(username)
    accounts.push({ username, followedAt: timestamp })
  }
  return accounts
}

function buildSocial(normalized: NormalizedExport): { section: SocialSection } | { reason: string } {
  const { followers, following } = normalized.datasets
  if (!readable(followers) || !readable(following)) {
    return { reason: 'Followers and following lists are both needed to compare who follows whom.' }
  }
  // An `empty` list is a complete list with no accounts; a `partial` one is not complete
  const relationships = deriveRelationships(
    uniqueAccounts(followers.records),
    uniqueAccounts(following.records),
    followers.status !== 'partial',
    following.status !== 'partial',
  )
  return { section: toSocialSection(relationships) }
}

// ---------- engagement ----------

type MutableMonth = { postLikes: number; commentLikes: number; storyLikes: number; storyViews: number }

const ENGAGEMENT_SOURCES = [
  ['postLikes', 'likedPosts', 'liked posts'],
  ['commentLikes', 'likedComments', 'liked comments'],
  ['storyLikes', 'storyLikes', 'story likes'],
  ['storyViews', 'storiesViewed', 'stories viewed'],
] as const

function buildEngagement(
  normalized: NormalizedExport,
  range: DateRange,
): { section: EngagementSection; notes: string[] } | { reason: string } {
  const sources = ENGAGEMENT_SOURCES.map(([key, dataset, label]) => ({ key, label, data: normalized.datasets[dataset] }))
  const unreadable = sources.filter(({ data }) => !readable(data)).map(({ label }) => label)
  if (unreadable.length > 0) {
    return { reason: `Engagement needs liked posts, liked comments, story likes and stories viewed; not readable: ${unreadable.join(', ')}.` }
  }

  const byMonth = new Map<string, MutableMonth>()
  const byWeekday = Array<number>(7).fill(0)
  const byHour = Array<number>(24).fill(0)
  const interactionsByAccount = new Map<string, number>()
  const totals: MutableMonth = { postLikes: 0, commentLikes: 0, storyLikes: 0, storyViews: 0 }
  const firstMonths: string[] = []
  const notes: string[] = []

  for (const { key, label, data } of sources) {
    const records: readonly NormalizedInteraction[] = readable(data) ? data.records : []
    totals[key] = records.length
    let undated = 0
    let first: string | null = null
    for (const { owner, timestamp } of records) {
      // Likes are interactions with an account; views are not
      if (key !== 'storyViews' && owner !== null && owner !== normalized.ownerUsername) {
        interactionsByAccount.set(owner, (interactionsByAccount.get(owner) ?? 0) + 1)
      }
      if (timestamp === null) {
        undated++
        continue
      }
      range.add(timestamp)
      const month = utcMonth(timestamp)
      if (first === null || month < first) first = month
      const point = byMonth.get(month) ?? { postLikes: 0, commentLikes: 0, storyLikes: 0, storyViews: 0 }
      point[key]++
      byMonth.set(month, point)
      if (key !== 'storyViews') {
        const date = new Date(timestamp)
        byWeekday[date.getUTCDay()]++
        byHour[date.getUTCHours()]++
      }
    }
    if (undated > 0) notes.push(`${formatNumber(undated)} ${label} have no usable date and are left out of the monthly, weekday and hour charts.`)
    if (first !== null) firstMonths.push(`${label} from ${monthLabel(first)}`)
  }
  if (new Set(firstMonths.map((entry) => entry.slice(entry.indexOf(' from ')))).size > 1) {
    // Instagram files cover different periods; earlier months can only show the files that reach back that far
    notes.push(`Engagement files start at different times (${firstMonths.join('; ')}), so early months do not include every kind of activity.`)
  }

  // Months between the first and last dated record are shown, including months with no activity;
  // nothing is shown before or after the data
  const bounds = firstAndLastMonth(byMonth.keys())
  const monthly: MonthPoint[] = bounds
    ? monthsBetween(bounds.first, bounds.last).map((month) => ({
        month,
        ...(byMonth.get(month) ?? { postLikes: 0, commentLikes: 0, storyLikes: 0, storyViews: 0 }),
      }))
    : []

  let peakMonth: EngagementSection['peakMonth'] = null
  for (const point of monthly) {
    const total = point.postLikes + point.commentLikes + point.storyLikes
    if (total > 0 && (peakMonth === null || total > peakMonth.total)) peakMonth = { month: point.month, total }
  }

  const topAccounts: RankedAccount[] = [...interactionsByAccount]
    .map(([username, interactions]) => ({ username, interactions }))
    .sort((a, b) => b.interactions - a.interactions || (a.username < b.username ? -1 : a.username > b.username ? 1 : 0))
    .slice(0, TOP_ACCOUNTS)

  return { section: { totals, monthly, byWeekday, byHour, topAccounts, peakMonth }, notes }
}

// ---------- conversations ----------

/** Folder names are "<slug>_<id>"; the slug is the readable part. Falls back to the full name. */
function conversationTitle(id: string): string {
  const slug = id.replace(/_\d+$/, '')
  return slug.length > 0 && slug !== id && !/^\d+$/.test(slug) ? slug : id
}

function buildConversations(
  normalized: NormalizedExport,
  range: DateRange,
): { section: ConversationsSection; notes: string[]; unknownSenders: boolean } | { reason: string } {
  const dataset: Dataset<NormalizedConversation> = normalized.datasets.conversations
  if (!readable(dataset)) return { reason: 'No readable message files were found.' }

  let sent = 0
  let received = 0
  let unknown = 0
  let undated = 0
  const byMonth = new Map<string, { sent: number; received: number }>()
  const summaries: Array<ConversationSummary & { readonly id: string; readonly total: number }> = []

  for (const conversation of dataset.records) {
    let conversationSent = 0
    let conversationReceived = 0
    let lastMessageAt: Epoch | null = null
    for (const { sender, timestamp } of conversation.messages) {
      if (sender === 'owner') conversationSent++
      else if (sender === 'other') conversationReceived++
      else unknown++
      if (timestamp === null) {
        undated++
        continue
      }
      if (lastMessageAt === null || timestamp > lastMessageAt) lastMessageAt = timestamp
      if (sender === 'unknown') continue
      range.add(timestamp)
      const month = utcMonth(timestamp)
      const point = byMonth.get(month) ?? { sent: 0, received: 0 }
      if (sender === 'owner') point.sent++
      else point.received++
      byMonth.set(month, point)
    }
    sent += conversationSent
    received += conversationReceived
    summaries.push({
      id: conversation.id,
      title: conversationTitle(conversation.id),
      isGroup: conversation.isGroup,
      sent: conversationSent,
      received: conversationReceived,
      lastMessageAt,
      total: conversation.messages.length,
    })
  }

  if (unknown > 0 && sent + received === 0) {
    return { reason: 'The account owner could not be identified, so sent and received messages cannot be counted.' }
  }

  const notes: string[] = []
  if (unknown > 0) notes.push(`${formatNumber(unknown)} messages have no identifiable sender and are not counted as sent or received.`)
  if (undated > 0) notes.push(`${formatNumber(undated)} messages have no usable date and are left out of the monthly chart.`)

  const bounds = firstAndLastMonth(byMonth.keys())
  const monthly: MessagePoint[] = bounds
    ? monthsBetween(bounds.first, bounds.last).map((month) => ({ month, ...(byMonth.get(month) ?? { sent: 0, received: 0 }) }))
    : []

  const ranked = summaries
    .filter(({ total }) => total > 0)
    .sort((a, b) => b.total - a.total || (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0) || (a.id < b.id ? -1 : 1))
    .slice(0, TOP_CONVERSATIONS)
  // Titles identify rows; two folders with the same slug keep their full names instead
  const titleCounts = new Map<string, number>()
  for (const { title } of ranked) titleCounts.set(title, (titleCounts.get(title) ?? 0) + 1)
  const top: ConversationSummary[] = ranked.map(({ id, title, isGroup, sent: s, received: r, lastMessageAt }) => ({
    title: (titleCounts.get(title) ?? 0) > 1 ? id : title,
    isGroup,
    sent: s,
    received: r,
    lastMessageAt,
  }))

  return {
    section: { totalConversations: dataset.records.length, messagesSent: sent, messagesReceived: received, top, monthly },
    notes,
    unknownSenders: unknown > 0,
  }
}

// ---------- availability, milestones, notes ----------

function joinNotes(...notes: Array<string | null | undefined>): string | null {
  const parts = notes.filter((note): note is string => typeof note === 'string' && note.length > 0)
  return parts.length > 0 ? parts.join(' ') : null
}

/**
 * A built section keeps the normalized status (downgraded to incomplete when the builder had to
 * leave data out). A section that could not be built is never available/incomplete/empty.
 */
function sectionAvailability(
  normalized: SectionAvailability,
  built: boolean,
  options: { reason?: string; downgrade?: boolean },
): SectionAvailability {
  if (built) {
    const status = options.downgrade && normalized.status === 'available' ? 'incomplete' : normalized.status
    return { status, note: joinNotes(normalized.note, options.reason) }
  }
  if (normalized.status === 'absent' || normalized.status === 'unsupported') {
    return { status: normalized.status, note: joinNotes(normalized.note) ?? joinNotes(options.reason) }
  }
  return { status: 'unsupported', note: joinNotes(options.reason, normalized.note) }
}

function buildMilestones(engagement: EngagementSection | null): Milestone[] {
  if (!engagement) return []
  const milestones: Milestone[] = []
  if (engagement.peakMonth) {
    milestones.push({
      id: 'peak',
      title: 'Your busiest month',
      detail: `${monthLabel(engagement.peakMonth.month)}, with ${formatNumber(engagement.peakMonth.total)} likes across posts, comments and stories.`,
    })
  }
  if (engagement.totals.storyViews > 0) {
    milestones.push({ id: 'stories', title: 'Story watcher', detail: `You viewed ${formatNumber(engagement.totals.storyViews)} stories.` })
  }
  return milestones
}

function warningNotes(warnings: readonly string[]): string[] {
  const unique = [...new Set(warnings)]
  if (unique.length <= MAX_WARNING_NOTES) return unique
  return [...unique.slice(0, MAX_WARNING_NOTES), `${formatNumber(unique.length - MAX_WARNING_NOTES)} more processing warnings are not listed.`]
}

const CONTENT_REASON =
  'Saved collections are not read from the export yet, and the content section needs every content count, so it is not shown.'

/** Transforms a NormalizedExport into the report the result pages render. */
export function buildInsightReport(normalized: NormalizedExport, options?: BuildReportOptions): InsightReport {
  const now = options?.now ?? Date.now()
  const range = new DateRange()

  const social = buildSocial(normalized)
  const engagement = buildEngagement(normalized, range)
  const conversations = buildConversations(normalized, range)

  const socialSection = 'section' in social ? social.section : null
  const engagementSection = 'section' in engagement ? engagement.section : null
  const conversationsSection = 'section' in conversations ? conversations.section : null
  const milestones = buildMilestones(engagementSection)

  const sections: Readonly<Record<DataSectionId, SectionAvailability>> = normalized.sections
  const rangeStart = range.start
  const rangeEnd = range.end
  const isFullYear = rangeStart !== null && rangeEnd !== null && coversFullCalendarYear(rangeStart, rangeEnd)

  const notes: string[] = []
  if (socialSection) {
    notes.push('Follower and following lists describe the accounts in the export when it was created, not past follows or unfollows.')
  }
  if (rangeStart !== null && rangeEnd !== null) {
    if (!isFullYear) notes.push(`The activity covers ${formatDate(rangeStart)} – ${formatDate(rangeEnd)}, which is not a full calendar year.`)
    const firstMonth = utcMonth(rangeStart)
    const lastMonth = utcMonth(rangeEnd)
    const startsMidMonth = rangeStart > Date.UTC(Number(firstMonth.slice(0, 4)), Number(firstMonth.slice(5, 7)) - 1, 1)
    const endsMidMonth = rangeEnd < Date.UTC(Number(lastMonth.slice(0, 4)), Number(lastMonth.slice(5, 7)), 1) - 1
    if (startsMidMonth || endsMidMonth) {
      const partial = [startsMidMonth ? monthLabel(firstMonth) : null, endsMidMonth && lastMonth !== firstMonth ? monthLabel(lastMonth) : null]
        .filter((month): month is string => month !== null)
      if (partial.length > 0) notes.push(`Only part of ${partial.join(' and ')} is covered, so those months look lower than a full month would.`)
    }
  }
  if ('notes' in engagement) notes.push(...engagement.notes)
  if ('notes' in conversations) notes.push(...conversations.notes)
  notes.push(...warningNotes(normalized.warnings))

  return {
    meta: {
      source: 'export',
      ownerHandle: normalized.ownerUsername,
      generatedAt: now,
      rangeStart,
      rangeEnd,
      isFullYear,
    },
    availability: {
      social: sectionAvailability(sections.social, socialSection !== null, { reason: 'reason' in social ? social.reason : undefined }),
      engagement: sectionAvailability(sections.engagement, engagementSection !== null, {
        reason: 'reason' in engagement ? engagement.reason : undefined,
      }),
      conversations: sectionAvailability(sections.conversations, conversationsSection !== null, {
        reason: 'reason' in conversations ? conversations.reason : undefined,
        downgrade: 'unknownSenders' in conversations && conversations.unknownSenders,
      }),
      content: sectionAvailability(sections.content, false, { reason: CONTENT_REASON }),
      milestones:
        milestones.length > 0
          ? { status: 'available', note: null }
          : engagementSection
            ? { status: 'empty', note: 'No milestones could be derived from the engagement data.' }
            : { status: 'unsupported', note: 'Milestones are derived from engagement data, which is not available.' },
    },
    social: socialSection,
    engagement: engagementSection,
    conversations: conversationsSection,
    content: null,
    milestones,
    notes,
  }
}
