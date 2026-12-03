import { describe, expect, it } from 'vitest'
import { classifyExportPath, toEpoch } from '../normalize'
import { NOW, PATHS, ROOT } from './export-fixtures'

describe('classifyExportPath', () => {
  it.each([
    [PATHS.followers1, { kind: 'relationship', dataset: 'followers', part: 1 }],
    [PATHS.followers2, { kind: 'relationship', dataset: 'followers', part: 2 }],
    [PATHS.following, { kind: 'relationship', dataset: 'following', part: 1 }],
    [PATHS.pendingRequests, { kind: 'relationship', dataset: 'pendingFollowRequests', part: 1 }],
    [PATHS.recentRequests, { kind: 'relationship', dataset: 'recentFollowRequests', part: 1 }],
    [PATHS.likedPosts, { kind: 'interaction', dataset: 'likedPosts' }],
    [PATHS.likedComments, { kind: 'interaction', dataset: 'likedComments' }],
    [PATHS.storyLikes, { kind: 'interaction', dataset: 'storyLikes' }],
    [PATHS.storiesViewed, { kind: 'interaction', dataset: 'storiesViewed' }],
    [PATHS.storyReactions, { kind: 'interaction', dataset: 'storyReactions' }],
    [PATHS.storyPolls, { kind: 'interaction', dataset: 'storyPolls' }],
    [PATHS.savedPosts, { kind: 'interaction', dataset: 'savedPosts' }],
    [PATHS.postsViewed, { kind: 'interaction', dataset: 'postsViewed' }],
    [PATHS.videosWatched, { kind: 'interaction', dataset: 'videosWatched' }],
    [PATHS.profile, { kind: 'profile' }],
    [PATHS.dm('saminvented_17840000000000001', 3), { kind: 'conversation', conversationId: 'saminvented_17840000000000001', part: 3 }],
  ])('recognizes %s', (path, expected) => {
    expect(classifyExportPath(path)).toEqual(expected)
  })

  it('recognizes files at the archive root and under a wrapper folder alike', () => {
    expect(classifyExportPath('connections/followers_and_following/following.json')).toEqual(
      classifyExportPath(`${ROOT}/connections/followers_and_following/following.json`),
    )
    expect(classifyExportPath('messages/inbox/friend_1/message_1.json')).toEqual({
      kind: 'conversation',
      conversationId: 'friend_1',
      part: 1,
    })
  })

  it.each([
    PATHS.threadsFollowers, // Threads followers, not Instagram followers
    `${ROOT}/your_instagram_activity/threads/following.json`,
    PATHS.closeFriends,
    `${ROOT}/connections/followers_and_following/removed_suggestions.json`,
    `${ROOT}/your_instagram_activity/saved/saved_collections.json`,
    `${ROOT}/connections/followers_and_following/followers.json`,
    `${ROOT}/connections/followers_and_following/followers_0.json`,
    `${ROOT}/your_instagram_activity/messages/message_requests/friend_1/message_1.json`,
    `${ROOT}/your_instagram_activity/messages/inbox/friend_1/photos/meta.json`,
    `${ROOT}/your_instagram_activity/likes/liked_posts.html`,
    `${ROOT}/connections/followers_and_following/following.json.bak`,
    `${ROOT}/notconnections/followers_and_following/following.json`,
  ])('ignores %s', (path) => {
    expect(classifyExportPath(path)).toBeNull()
  })
})

describe('toEpoch', () => {
  it('converts `timestamp` seconds and keeps `timestamp_ms` milliseconds', () => {
    expect(toEpoch(1_772_366_400, 'seconds', NOW)).toBe(1_772_366_400_000)
    expect(toEpoch(1_772_366_400_123, 'milliseconds', NOW)).toBe(1_772_366_400_123)
  })

  it.each([
    ['missing', undefined],
    ['null', null],
    ['zero', 0],
    ['negative', -1_772_366_400],
    ['fractional', 1_772_366_400.5],
    ['numeric string', '1772366400'],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['unsafe integer', Number.MAX_SAFE_INTEGER + 2],
    ['1970 placeholder', 12],
    ['before Instagram existed', Date.UTC(2005, 0, 1) / 1000],
    ['in the future', NOW / 1000 + 7 * 86_400],
  ])('rejects a %s seconds value', (_, value) => {
    expect(toEpoch(value, 'seconds', NOW)).toBeNull()
  })

  it('does not reinterpret a millisecond value found in a seconds field', () => {
    expect(toEpoch(1_772_366_400_000, 'seconds', NOW)).toBeNull()
  })

  it('does not reinterpret a seconds value found in a milliseconds field', () => {
    expect(toEpoch(1_772_366_400, 'milliseconds', NOW)).toBeNull()
  })

  it('accepts a timestamp slightly ahead of `now` (clock skew) but not days ahead', () => {
    expect(toEpoch(NOW + 60_000, 'milliseconds', NOW)).toBe(NOW + 60_000)
    expect(toEpoch(NOW + 2 * 86_400_000, 'milliseconds', NOW)).toBeNull()
  })
})
