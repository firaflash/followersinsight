// Expected values below are worked out by hand from the fixtures (dates, weekdays, counts), not
// computed with the builder's own helpers.
import { describe, expect, it } from 'vitest'
import { buildInsightReport, coversFullCalendarYear } from '../build-report'
import { createNormalizationState, finalizeNormalization, normalizeFile, type ExtractionReport, type NormalizedExport } from '../normalize'
import type { InsightReport } from '../types'
import {
  NOW,
  PATHS,
  PRIVATE_STRINGS,
  T,
  T_MS,
  completeExport,
  directMessageFile,
  followed,
  follower,
  groupMessageFile,
  likedCommentsFile,
  mediaRecord,
  profileFile,
} from './export-fixtures'

function normalizeAll(files: ReadonlyArray<readonly [string, unknown]>, extraction?: ExtractionReport): NormalizedExport {
  const state = createNormalizationState({ now: NOW })
  for (const [path, json] of files) normalizeFile(state, path, json)
  return finalizeNormalization(state, extraction)
}

const report = (files: ReadonlyArray<readonly [string, unknown]>, extraction?: ExtractionReport): InsightReport =>
  buildInsightReport(normalizeAll(files, extraction), { now: NOW })

/** UTC date as seconds, the unit of export `timestamp` fields. */
const sec = (y: number, m: number, d: number, h = 12, min = 0, s = 0) => Date.UTC(y, m - 1, d, h, min, s) / 1000

const commentLike = (owner: string, timestamp: number) => ({
  title: owner,
  string_list_data: [{ href: 'https://www.instagram.com/p/FAKE/', value: 'SECRET-COMMENT-TEXT', timestamp }],
})

/** The four engagement files, with the given records. */
function engagementFiles(options: {
  posts?: unknown[]
  comments?: unknown[]
  storyLikes?: unknown[]
  views?: unknown[]
}): Array<readonly [string, unknown]> {
  return [
    [PATHS.likedPosts, options.posts ?? []],
    [PATHS.likedComments, { likes_comment_likes: options.comments ?? [] }],
    [PATHS.storyLikes, options.storyLikes ?? []],
    [PATHS.storiesViewed, options.views ?? []],
  ]
}

describe('complete export', () => {
  const full = report(completeExport())

  it('fills meta from the owner, the injected time and the dated activity', () => {
    expect(full.meta).toEqual({
      source: 'export',
      ownerHandle: 'dana.owner',
      generatedAt: NOW,
      rangeStart: T_MS, // earliest like, 2026-03-01 12:00:00 UTC
      rangeEnd: T_MS + 3_600_000, // the second liked post, one hour later
      isFullYear: false,
    })
  })

  it('builds the social section with unique accounts and relationship lists', () => {
    expect(full.social).toEqual({
      followers: 3,
      following: 4,
      mutuals: [
        { username: 'amber_fox', followedAt: T_MS },
        { username: 'quiet.tide', followedAt: T_MS },
      ],
      notFollowingBack: [
        { username: 'solar.cafe', followedAt: T_MS },
        { username: 'wild_bird', followedAt: T_MS },
      ],
      notFollowedBack: [{ username: 'nova_lens', followedAt: T_MS }],
      followersListComplete: true,
      followingListComplete: true,
    })
  })

  it('builds the engagement section', () => {
    // 2026-03-01 is a Sunday. Likes: 2 posts (12:00, 13:00), 2 comments (12:00, 12:01), 1 story (12:00)
    expect(full.engagement).toEqual({
      totals: { postLikes: 2, commentLikes: 2, storyLikes: 1, storyViews: 2 },
      monthly: [{ month: '2026-03', postLikes: 2, commentLikes: 2, storyLikes: 1, storyViews: 2 }],
      byWeekday: [5, 0, 0, 0, 0, 0, 0],
      byHour: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      topAccounts: [
        { username: 'amber_fox', interactions: 2 },
        { username: 'nova_lens', interactions: 1 },
        { username: 'quiet.tide', interactions: 1 },
        { username: 'velvet.tide', interactions: 1 },
      ],
      peakMonth: { month: '2026-03', total: 5 },
    })
  })

  it('builds the conversations section from sender roles', () => {
    expect(full.conversations).toEqual({
      totalConversations: 2,
      messagesSent: 4,
      messagesReceived: 3,
      top: [
        { title: 'saminvented', isGroup: false, sent: 3, received: 2, lastMessageAt: T_MS + 5000 },
        { title: 'weekendcrew', isGroup: true, sent: 1, received: 1, lastMessageAt: T_MS + 9000 },
      ],
      monthly: [{ month: '2026-03', sent: 4, received: 3 }],
    })
  })

  it('leaves content out instead of inventing saved collections', () => {
    expect(full.content).toBeNull()
    expect(full.availability.content).toEqual({
      status: 'unsupported',
      note: 'Saved collections are not read from the export yet, and the content section needs every content count, so it is not shown.',
    })
  })

  it('derives milestones only from computed figures', () => {
    expect(full.milestones).toEqual([
      { id: 'peak', title: 'Your busiest month', detail: 'March 2026, with 5 likes across posts, comments and stories.' },
      { id: 'stories', title: 'Story watcher', detail: 'You viewed 2 stories.' },
    ])
  })

  it('reports availability and notes', () => {
    expect(full.availability).toEqual({
      social: { status: 'available', note: null },
      engagement: { status: 'available', note: null },
      conversations: { status: 'available', note: null },
      content: expect.objectContaining({ status: 'unsupported' }),
      milestones: { status: 'available', note: null },
    })
    expect(full.notes).toEqual([
      'Follower and following lists describe the accounts in the export when it was created, not past follows or unfollows.',
      'The activity covers Mar 1, 2026 – Mar 1, 2026, which is not a full calendar year.',
      'Only part of March 2026 is covered, so those months look lower than a full month would.',
    ])
  })

  it('contains no message text, names or other private values', () => {
    const json = JSON.stringify(full)
    for (const value of PRIVATE_STRINGS) expect(json).not.toContain(value)
  })
})

describe('social', () => {
  it('counts an account once when it repeats across numbered parts', () => {
    const { social } = report([
      [PATHS.followers1, [follower('amber_fox'), follower('quiet.tide')]],
      [PATHS.followers2, [follower('amber_fox', T + 50), follower('nova_lens')]],
      [PATHS.following, { relationships_following: [followed('amber_fox')] }],
    ])
    expect(social).toMatchObject({ followers: 3, following: 1, followersListComplete: true })
    // First occurrence wins, so the timestamp comes from followers_1.json
    expect(social?.mutuals).toEqual([{ username: 'amber_fox', followedAt: T_MS }])
  })

  it('marks a list with a missing numbered part as incomplete', () => {
    const result = report([
      [PATHS.followers1, [follower('amber_fox')]],
      [PATHS.followers3, [follower('quiet.tide')]],
      [PATHS.following, { relationships_following: [followed('amber_fox')] }],
    ])
    expect(result.social).toMatchObject({ followers: 2, followersListComplete: false, followingListComplete: true })
    expect(result.availability.social).toEqual({ status: 'incomplete', note: 'Only partly readable: followers.' })
  })

  it('marks a list with dropped records as incomplete', () => {
    const result = report([
      [PATHS.followers1, [follower('amber_fox'), { title: '', string_list_data: [] }]],
      [PATHS.following, { relationships_following: [] }],
    ])
    expect(result.social).toMatchObject({ followers: 1, following: 0, followersListComplete: false })
  })

  it('does not build the section when the following list is missing', () => {
    const result = report([[PATHS.followers1, [follower('amber_fox')]]])
    expect(result.social).toBeNull()
    expect(result.availability.social).toEqual({
      status: 'unsupported',
      note: 'Followers and following lists are both needed to compare who follows whom. Missing: following.',
    })
  })

  it('does not build the section when the following list is unreadable', () => {
    const result = report([
      [PATHS.followers1, [follower('amber_fox')]],
      [PATHS.following, { not_the_wrapper: [] }],
    ])
    expect(result.social).toBeNull()
    expect(result.availability.social.status).toBe('unsupported')
  })

  it('reports an absent section when neither list exists', () => {
    const result = report([[PATHS.profile, profileFile()]])
    expect(result.social).toBeNull()
    expect(result.availability.social).toEqual({ status: 'absent', note: 'No followers, following data was found in the export.' })
  })

  it('builds a zero section from valid empty lists', () => {
    const result = report([
      [PATHS.followers1, []],
      [PATHS.following, { relationships_following: [] }],
    ])
    expect(result.social).toEqual({
      followers: 0,
      following: 0,
      mutuals: [],
      notFollowingBack: [],
      notFollowedBack: [],
      followersListComplete: true,
      followingListComplete: true,
    })
    expect(result.availability.social).toEqual({ status: 'empty', note: null })
  })
})

describe('engagement', () => {
  it('groups by UTC calendar month across a year boundary and around midnight', () => {
    const lastSecondOf2025 = sec(2025, 12, 31, 23, 59, 59) // Wednesday 23:59:59 UTC
    const firstSecondOf2026 = sec(2026, 1, 1, 0, 0, 0) // Thursday 00:00:00 UTC
    const { engagement } = report(
      engagementFiles({
        posts: [mediaRecord('amber_fox', 'https://x/1', lastSecondOf2025)],
        comments: [commentLike('quiet.tide', firstSecondOf2026)],
        views: [mediaRecord('amber_fox', 'https://x/2', firstSecondOf2026)],
      }),
    )
    expect(engagement?.monthly).toEqual([
      { month: '2025-12', postLikes: 1, commentLikes: 0, storyLikes: 0, storyViews: 0 },
      { month: '2026-01', postLikes: 0, commentLikes: 1, storyLikes: 0, storyViews: 1 },
    ])
    expect(engagement?.byWeekday).toEqual([0, 0, 0, 1, 1, 0, 0])
    expect(engagement?.byHour[23]).toBe(1)
    expect(engagement?.byHour[0]).toBe(1)
  })

  it('shows months without activity between the first and last month, and none outside them', () => {
    const { engagement } = report(
      engagementFiles({
        posts: [mediaRecord('amber_fox', 'https://x/1', sec(2025, 11, 15)), mediaRecord('amber_fox', 'https://x/2', sec(2026, 2, 3))],
      }),
    )
    expect(engagement?.monthly.map((m) => [m.month, m.postLikes])).toEqual([
      ['2025-11', 1],
      ['2025-12', 0],
      ['2026-01', 0],
      ['2026-02', 1],
    ])
  })

  it('counts undated records in totals only, and says so', () => {
    const result = report(
      engagementFiles({
        posts: [mediaRecord('amber_fox', 'https://x/1', T), mediaRecord('amber_fox', 'https://x/2', 0), mediaRecord('amber_fox', 'https://x/3', -1)],
      }),
    )
    expect(result.engagement?.totals.postLikes).toBe(3)
    expect(result.engagement?.monthly).toEqual([{ month: '2026-03', postLikes: 1, commentLikes: 0, storyLikes: 0, storyViews: 0 }])
    expect(result.engagement?.byWeekday.reduce((a, b) => a + b, 0)).toBe(1)
    expect(result.notes).toContain('2 liked posts have no usable date and are left out of the monthly, weekday and hour charts.')
  })

  it('ranks accounts by likes given, excluding the owner and unnamed accounts', () => {
    const { engagement } = report([
      [PATHS.profile, profileFile()],
      ...engagementFiles({
        posts: [
          mediaRecord('dana.owner', 'https://x/self', T),
          mediaRecord(null, 'https://x/anon', T),
          mediaRecord('zed', 'https://x/1', T),
          mediaRecord('amy', 'https://x/2', T),
          mediaRecord('zed', 'https://x/3', T),
        ],
        comments: [commentLike('amy', T)],
        views: [mediaRecord('viewed_only', 'https://x/4', T)],
      }),
    ])
    // Ties are ordered by username; views are not interactions
    expect(engagement?.topAccounts).toEqual([
      { username: 'amy', interactions: 2 },
      { username: 'zed', interactions: 2 },
    ])
  })

  it('keeps at most ten top accounts', () => {
    const posts = Array.from({ length: 12 }, (_, i) => mediaRecord(`user_${String(i).padStart(2, '0')}`, `https://x/${i}`, T))
    const { engagement } = report(engagementFiles({ posts }))
    expect(engagement?.topAccounts).toHaveLength(10)
    expect(engagement?.topAccounts[0]).toEqual({ username: 'user_00', interactions: 1 })
  })

  it('picks the earliest month when two months tie for the peak', () => {
    const { engagement } = report(
      engagementFiles({
        posts: [mediaRecord('a', 'https://x/1', sec(2026, 1, 10)), mediaRecord('a', 'https://x/2', sec(2026, 3, 10))],
        views: [mediaRecord('a', 'https://x/3', sec(2026, 3, 11))],
      }),
    )
    expect(engagement?.peakMonth).toEqual({ month: '2026-01', total: 1 })
  })

  it('notes when engagement files start in different months', () => {
    const result = report(
      engagementFiles({
        posts: [mediaRecord('a', 'https://x/1', sec(2025, 6, 1))],
        views: [mediaRecord('a', 'https://x/2', sec(2026, 1, 1))],
      }),
    )
    expect(result.notes).toContain(
      'Engagement files start at different times (liked posts from June 2025; stories viewed from January 2026), so early months do not include every kind of activity.',
    )
  })

  it('does not build the section when a source file is missing', () => {
    const result = report(engagementFiles({ posts: [mediaRecord('a', 'https://x', T)] }).filter(([path]) => path !== PATHS.likedComments))
    expect(result.engagement).toBeNull()
    expect(result.availability.engagement).toEqual({
      status: 'unsupported',
      note: 'Engagement needs liked posts, liked comments, story likes and stories viewed; not readable: liked comments. Missing: liked comments.',
    })
    expect(result.milestones).toEqual([])
    expect(result.availability.milestones.status).toBe('unsupported')
  })

  it('does not build the section when a source file is unreadable', () => {
    const files = engagementFiles({}).map(([path, json]) => [path, path === PATHS.storiesViewed ? { surprise: [] } : json] as const)
    const result = report(files)
    expect(result.engagement).toBeNull()
    expect(result.availability.engagement.status).toBe('unsupported')
  })

  it('builds zeros from valid empty files', () => {
    const result = report(engagementFiles({}))
    expect(result.engagement).toEqual({
      totals: { postLikes: 0, commentLikes: 0, storyLikes: 0, storyViews: 0 },
      monthly: [],
      byWeekday: [0, 0, 0, 0, 0, 0, 0],
      byHour: Array(24).fill(0),
      topAccounts: [],
      peakMonth: null,
    })
    expect(result.availability.engagement).toEqual({ status: 'empty', note: null })
    expect(result.availability.milestones).toEqual({ status: 'empty', note: 'No milestones could be derived from the engagement data.' })
  })

  it('keeps the valid records of a partial file and reports the section incomplete', () => {
    const result = report(engagementFiles({ posts: [mediaRecord('a', 'https://x', T), 'garbage'] }))
    expect(result.engagement?.totals.postLikes).toBe(1)
    expect(result.availability.engagement).toEqual({ status: 'incomplete', note: 'Only partly readable: liked posts.' })
  })
})

describe('conversations', () => {
  const withProfile = (...files: Array<readonly [string, unknown]>) => report([[PATHS.profile, profileFile()], ...files])

  it('does not count sent and received messages when the owner is unknown', () => {
    const result = report([[PATHS.dm('saminvented_1'), directMessageFile()]])
    expect(result.conversations).toBeNull()
    expect(result.availability.conversations).toEqual({
      status: 'unsupported',
      note: 'The account owner could not be identified, so sent and received messages cannot be counted. Sent and received messages cannot be told apart without the account owner.',
    })
  })

  it('leaves messages without a sender out of sent and received and marks the section incomplete', () => {
    const file = directMessageFile()
    const result = withProfile([PATHS.dm('saminvented_1'), { ...file, messages: [...file.messages, { timestamp_ms: T_MS }] }])
    expect(result.conversations).toMatchObject({ messagesSent: 3, messagesReceived: 2 })
    expect(result.availability.conversations).toEqual({ status: 'incomplete', note: null })
    expect(result.notes).toContain('1 messages have no identifiable sender and are not counted as sent or received.')
  })

  it('groups messages by UTC month across a year boundary', () => {
    const file = directMessageFile()
    const messages = [
      { ...file.messages[0], timestamp_ms: Date.UTC(2026, 0, 1, 0, 0, 0) },
      { ...file.messages[1], timestamp_ms: Date.UTC(2025, 11, 31, 23, 59, 59, 999) },
      { ...file.messages[2], timestamp_ms: Date.UTC(2025, 10, 30, 23, 0) },
    ]
    const { conversations } = withProfile([PATHS.dm('saminvented_1'), { ...file, messages }])
    expect(conversations?.monthly).toEqual([
      { month: '2025-11', sent: 0, received: 1 },
      { month: '2025-12', sent: 0, received: 1 },
      { month: '2026-01', sent: 1, received: 0 },
    ])
  })

  it('ranks conversations by message count and keeps empty conversations in the total only', () => {
    const { conversations } = withProfile(
      [PATHS.dm('weekendcrew_2'), groupMessageFile()],
      [PATHS.dm('saminvented_1'), directMessageFile()],
      [PATHS.dm('quiet_3'), { ...directMessageFile(), messages: [] }],
    )
    expect(conversations?.totalConversations).toBe(3)
    expect(conversations?.top.map((c) => c.title)).toEqual(['saminvented', 'weekendcrew'])
  })

  it('keeps the full folder name when titles would collide or have no readable part', () => {
    const { conversations } = withProfile(
      [PATHS.dm('sam_111'), directMessageFile()],
      [PATHS.dm('sam_222'), groupMessageFile()],
      [PATHS.dm('9056630691110767'), groupMessageFile()],
    )
    expect(conversations?.top.map((c) => c.title)).toEqual(['sam_111', '9056630691110767', 'sam_222'])
  })

  it('keeps readable conversations when another part could not be extracted', () => {
    const result = buildInsightReport(
      normalizeAll([[PATHS.profile, profileFile()], [PATHS.dm('saminvented_1'), directMessageFile()]], {
        files: [{ path: PATHS.dm('saminvented_1', 2), status: 'failed', reason: 'invalid-json' }],
        warnings: ['1 file(s) could not be processed.'],
      }),
      { now: NOW },
    )
    expect(result.conversations).toMatchObject({ messagesSent: 3, messagesReceived: 2 })
    expect(result.availability.conversations).toEqual({ status: 'incomplete', note: 'Only partly readable: messages.' })
    expect(result.notes).toContain('1 file(s) could not be processed.')
  })

  it('reports undated messages', () => {
    const file = directMessageFile()
    const result = withProfile([PATHS.dm('saminvented_1'), { ...file, messages: [{ ...file.messages[0], timestamp_ms: 0 }] }])
    expect(result.conversations).toMatchObject({ messagesSent: 1, monthly: [], top: [{ lastMessageAt: null }] })
    expect(result.notes).toContain('1 messages have no usable date and are left out of the monthly chart.')
  })
})

describe('content', () => {
  it('never shows zero saved posts for a missing or an empty saved-posts file', () => {
    for (const savedPosts of [undefined, []]) {
      const files = completeExport().filter(([path]) => path !== PATHS.savedPosts)
      const result = report(savedPosts === undefined ? files : [...files, [PATHS.savedPosts, savedPosts]])
      expect(result.content).toBeNull()
      expect(result.availability.content.status).toBe('unsupported')
    }
  })

  it('reports content as absent when none of its files exist', () => {
    expect(report([]).availability.content).toEqual({
      status: 'absent',
      note: 'No saved posts, posts viewed, videos watched data was found in the export.',
    })
  })
})

describe('report-wide behavior', () => {
  it('is deterministic for an injected time and independent of file order', () => {
    const files = completeExport()
    const first = report(files)
    expect(report([...files].reverse())).toEqual(first)
    const later = buildInsightReport(normalizeAll(files), { now: NOW + 1000 })
    expect({ ...later, meta: { ...later.meta, generatedAt: NOW } }).toEqual(first)
  })

  it('produces a report with every section null and nothing invented for an export without data', () => {
    const empty = report([])
    expect(empty).toMatchObject({
      meta: { source: 'export', ownerHandle: null, generatedAt: NOW, rangeStart: null, rangeEnd: null, isFullYear: false },
      social: null,
      engagement: null,
      conversations: null,
      content: null,
      milestones: [],
      notes: [],
    })
  })

  it('passes warnings through once and caps long lists', () => {
    const normalized = normalizeAll(completeExport())
    const warnings = [...Array.from({ length: 25 }, (_, i) => `warning ${i}`), 'warning 0']
    const result = buildInsightReport({ ...normalized, warnings }, { now: NOW })
    const passed = result.notes.filter((note) => note.startsWith('warning '))
    expect(passed).toHaveLength(20)
    expect(result.notes).toContain('5 more processing warnings are not listed.')
  })

  it('treats a range as a full year only when it contains a whole calendar year', () => {
    expect(coversFullCalendarYear(Date.UTC(2025, 0, 1), Date.UTC(2025, 11, 31, 23, 59, 59, 999))).toBe(true)
    expect(coversFullCalendarYear(Date.UTC(2024, 11, 31), Date.UTC(2026, 0, 1))).toBe(true)
    expect(coversFullCalendarYear(Date.UTC(2025, 0, 1, 0, 0, 1), Date.UTC(2026, 0, 1))).toBe(false)
    expect(coversFullCalendarYear(Date.UTC(2025, 0, 1), Date.UTC(2025, 11, 31))).toBe(false)
  })

  it('flags a full-year range in meta', () => {
    const { meta, notes } = report(
      engagementFiles({ posts: [mediaRecord('a', 'https://x/1', sec(2025, 1, 1, 0)), mediaRecord('a', 'https://x/2', sec(2026, 1, 2))] }),
    )
    expect(meta.isFullYear).toBe(true)
    expect(notes.some((note) => note.includes('not a full calendar year'))).toBe(false)
  })

  it('does not read liked comment values', () => {
    const result = report(engagementFiles({ comments: likedCommentsFile().likes_comment_likes }))
    expect(result.engagement?.totals.commentLikes).toBe(2)
    const json = JSON.stringify(result)
    expect(json).not.toContain('SECRET-COMMENT-TEXT')
  })
})
