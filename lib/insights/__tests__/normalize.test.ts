import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { extractZipJson } from '../../export/zip-processing'
import {
  createNormalizationState,
  finalizeNormalization,
  normalizeFile,
  type Dataset,
  type ExtractionReport,
  type NormalizedExport,
} from '../normalize'
import {
  NOW,
  OWNER_USERNAME,
  PATHS,
  PRIVATE_STRINGS,
  ROOT,
  T,
  T_MS,
  completeExport,
  directMessageFile,
  followed,
  follower,
  followersFile,
  followingFile,
  groupMessageFile,
  labelAccount,
  likedCommentsFile,
  mediaRecord,
  pollRecord,
  profileFile,
  viewedRecord,
} from './export-fixtures'

function normalizeAll(files: ReadonlyArray<readonly [string, unknown]>, extraction?: ExtractionReport): NormalizedExport {
  const state = createNormalizationState({ now: NOW })
  for (const [path, json] of files) normalizeFile(state, path, json)
  return finalizeNormalization(state, extraction)
}

function records<T>(dataset: Dataset<T>): readonly T[] {
  if (dataset.status === 'missing' || dataset.status === 'invalid') throw new Error(`dataset is ${dataset.status}`)
  return dataset.records
}

const usernames = (dataset: Dataset<{ username: string }>) => records(dataset).map((r) => r.username)

describe('relationships', () => {
  it('normalizes a bare followers array (value, href, seconds timestamp)', () => {
    const { datasets } = normalizeAll([[PATHS.followers1, [follower('amber_fox', T)]]])
    expect(datasets.followers).toEqual({
      status: 'available',
      files: [PATHS.followers1],
      records: [{ username: 'amber_fox', href: 'https://www.instagram.com/amber_fox', timestamp: T_MS }],
      invalidRecords: 0,
      warnings: [],
    })
  })

  it('reads following.json usernames from `title` inside the relationships_following wrapper', () => {
    const { datasets } = normalizeAll([[PATHS.following, followingFile()]])
    expect(usernames(datasets.following)).toEqual(['amber_fox', 'quiet.tide', 'solar.cafe', 'wild_bird'])
    expect(records(datasets.following)[0]).toEqual({
      username: 'amber_fox',
      href: 'https://www.instagram.com/_u/amber_fox',
      timestamp: T_MS,
    })
  })

  it('reads follow requests from label-values records, as an array or a single object', () => {
    const { datasets } = normalizeAll([
      [PATHS.pendingRequests, [labelAccount('solar.cafe'), labelAccount('wild_bird', T + 10)]],
      [PATHS.recentRequests, labelAccount('nova_lens')],
    ])
    expect(records(datasets.pendingFollowRequests)).toEqual([
      { username: 'solar.cafe', href: null, timestamp: T_MS },
      { username: 'wild_bird', href: null, timestamp: (T + 10) * 1000 },
    ])
    // The single-object form holds one record; it must not be read as `media: []` (zero records)
    expect(usernames(datasets.recentFollowRequests)).toEqual(['nova_lens'])
  })

  it('distinguishes missing, empty and malformed files', () => {
    const { datasets } = normalizeAll([
      [PATHS.followers1, []],
      [PATHS.following, {}],
      [PATHS.pendingRequests, { relationships_following: [] }],
    ])
    expect(datasets.recentFollowRequests).toEqual({ status: 'missing' })
    expect(datasets.followers).toMatchObject({ status: 'empty', records: [] })
    expect(datasets.following).toMatchObject({ status: 'invalid', warnings: [expect.stringContaining('an empty object')] })
    expect(datasets.pendingFollowRequests).toMatchObject({ status: 'invalid' })
  })

  it.each([
    ['a different wrapper key', { relationships_followers: [followed('amber_fox')] }],
    ['a wrapper that is not a list', { relationships_following: { amber_fox: true } }],
    ['a bare array (not observed for following.json)', [followed('amber_fox')]],
    ['null', null],
    ['a string', 'following'],
  ])('rejects following.json with %s instead of treating it as empty', (_, json) => {
    const { datasets } = normalizeAll([[PATHS.following, json]])
    expect(datasets.following.status).toBe('invalid')
  })

  it('keeps valid records of a partially valid file and reports the rest', () => {
    const { datasets, warnings } = normalizeAll([
      [
        PATHS.followers1,
        [
          follower('amber_fox'),
          'not a record',
          { title: '', media_list_data: [] },
          { title: '', string_list_data: [] },
          { title: '', string_list_data: [{ href: 'https://www.instagram.com/x', value: '', timestamp: T }] },
          follower('quiet.tide', 0),
        ],
      ],
    ])
    expect(datasets.followers).toMatchObject({ status: 'partial', invalidRecords: 4 })
    expect(records(datasets.followers)).toEqual([
      { username: 'amber_fox', href: 'https://www.instagram.com/amber_fox', timestamp: T_MS },
      { username: 'quiet.tide', href: 'https://www.instagram.com/quiet.tide', timestamp: null },
    ])
    expect(warnings).toEqual([
      `${PATHS.followers1}: 4 of 6 record(s) had no username and were left out.`,
      `${PATHS.followers1}: 1 record(s) have no usable timestamp.`,
    ])
  })

  it('merges split followers files by part number regardless of arrival order', () => {
    const { datasets } = normalizeAll([
      [PATHS.followers2, [follower('quiet.tide')]],
      [PATHS.followers1, [follower('amber_fox')]],
    ])
    expect(datasets.followers.status).toBe('available')
    expect(usernames(datasets.followers)).toEqual(['amber_fox', 'quiet.tide'])
  })

  it('marks followers partial when a numbered part is missing', () => {
    const { datasets } = normalizeAll([
      [PATHS.followers1, [follower('amber_fox')]],
      [PATHS.followers3, [follower('quiet.tide')]],
    ])
    expect(datasets.followers).toMatchObject({
      status: 'partial',
      warnings: ['followers_2.json is missing, so the list is incomplete.'],
    })
  })

  it('keeps duplicate usernames as raw records and warns about them', () => {
    const { datasets } = normalizeAll([
      [PATHS.followers1, [follower('amber_fox'), follower('quiet.tide')]],
      [PATHS.followers2, [follower('amber_fox', T + 99)]],
    ])
    expect(usernames(datasets.followers)).toEqual(['amber_fox', 'quiet.tide', 'amber_fox'])
    expect(datasets.followers).toMatchObject({
      status: 'available',
      warnings: ['1 followers record(s) repeat a username that appears earlier in the list.'],
    })
  })

  it('never reads Threads followers as Instagram followers', () => {
    const state = createNormalizationState({ now: NOW })
    const outcome = normalizeFile(state, PATHS.threadsFollowers, {
      text_post_app_text_post_app_followers: [follower('amber_fox')],
    })
    expect(outcome).toEqual({ status: 'ignored' })
    expect(finalizeNormalization(state).datasets.followers).toEqual({ status: 'missing' })
  })
})

describe('interactions', () => {
  it('reads liked posts from label-values records: Owner username, URL href and seconds timestamp', () => {
    const { datasets } = normalizeAll([[PATHS.likedPosts, [mediaRecord('amber_fox', 'https://www.instagram.com/p/FAKE1/')]]])
    expect(records(datasets.likedPosts)).toEqual([
      { owner: 'amber_fox', mediaUrl: 'https://www.instagram.com/p/FAKE1/', timestamp: T_MS },
    ])
  })

  it('reads liked comments from the likes_comment_likes wrapper without keeping the comment value', () => {
    const result = normalizeAll([[PATHS.likedComments, likedCommentsFile()]])
    expect(records(result.datasets.likedComments)).toEqual([
      { owner: 'velvet.tide', mediaUrl: 'https://www.instagram.com/p/FAKEpost01/', timestamp: T_MS },
      { owner: 'amber_fox', mediaUrl: 'https://www.instagram.com/reel/FAKEreel02/', timestamp: (T + 60) * 1000 },
    ])
    expect(JSON.stringify(result)).not.toContain('SECRET-COMMENT-TEXT')
  })

  it('normalizes every story interaction file with the same mapping', () => {
    const url = 'https://www.instagram.com/stories/quiet.tide/1/'
    const { datasets } = normalizeAll([
      [PATHS.storyLikes, [mediaRecord('quiet.tide', url)]],
      [PATHS.storiesViewed, [mediaRecord('quiet.tide', url), mediaRecord('amber_fox', url, T + 1)]],
      [PATHS.storyReactions, [mediaRecord('nova_lens', url)]],
      [PATHS.storyPolls, [pollRecord('nova_lens')]],
    ])
    expect(records(datasets.storyLikes)).toEqual([{ owner: 'quiet.tide', mediaUrl: url, timestamp: T_MS }])
    expect(records(datasets.storiesViewed)).toHaveLength(2)
    expect(records(datasets.storyReactions)).toEqual([{ owner: 'nova_lens', mediaUrl: url, timestamp: T_MS }])
    // The poll's 0-valued "Expiry time" is ignored; the record timestamp is used
    expect(records(datasets.storyPolls)).toEqual([
      { owner: 'nova_lens', mediaUrl: 'https://www.instagram.com/stories/fake/1/', timestamp: T_MS },
    ])
  })

  it('normalizes saved posts, posts viewed and videos watched', () => {
    const { datasets } = normalizeAll([
      [PATHS.savedPosts, [mediaRecord('solar.cafe', 'https://www.instagram.com/p/FAKE3/')]],
      [PATHS.postsViewed, [viewedRecord('brand.invented', 'https://www.instagram.com/p/FAKE4/')]],
      [PATHS.videosWatched, viewedRecord('brand.invented', 'https://www.instagram.com/reel/FAKE5/')],
    ])
    expect(records(datasets.savedPosts)).toEqual([{ owner: 'solar.cafe', mediaUrl: 'https://www.instagram.com/p/FAKE3/', timestamp: T_MS }])
    expect(records(datasets.postsViewed)).toEqual([{ owner: 'brand.invented', mediaUrl: 'https://www.instagram.com/p/FAKE4/', timestamp: T_MS }])
    expect(records(datasets.videosWatched)).toHaveLength(1)
  })

  it('keeps an interaction whose owner or timestamp is missing, with null fields and warnings', () => {
    const { datasets } = normalizeAll([
      [PATHS.likedPosts, [mediaRecord(null, 'https://www.instagram.com/p/FAKE1/'), mediaRecord('amber_fox', 'https://x', 0)]],
    ])
    expect(datasets.likedPosts).toMatchObject({
      status: 'available',
      records: [
        { owner: null, mediaUrl: 'https://www.instagram.com/p/FAKE1/', timestamp: T_MS },
        { owner: 'amber_fox', mediaUrl: 'https://x', timestamp: null },
      ],
      warnings: [
        `${PATHS.likedPosts}: 1 record(s) have no usable timestamp.`,
        `${PATHS.likedPosts}: 1 record(s) do not name the account they belong to.`,
      ],
    })
  })

  it('drops records that are neither label-values nor string-list records', () => {
    const { datasets } = normalizeAll([
      [PATHS.storiesViewed, [mediaRecord('amber_fox', 'https://x'), { timestamp: T, media: [] }, 42, null]],
    ])
    expect(datasets.storiesViewed).toMatchObject({ status: 'partial', invalidRecords: 3, records: [{ owner: 'amber_fox' }] })
  })

  it('treats an empty list as empty and an unknown object as invalid', () => {
    const { datasets } = normalizeAll([
      [PATHS.storyLikes, []],
      [PATHS.storiesViewed, { media: [], other: [mediaRecord('amber_fox', 'https://x')] }],
    ])
    expect(datasets.storyLikes.status).toBe('empty')
    // No "first array property" fallback: neither `media` nor `other` is taken as the record list
    expect(datasets.storiesViewed.status).toBe('invalid')
  })
})

describe('messages', () => {
  it('keeps message metadata only and resolves senders by the owner display name', () => {
    const result = normalizeAll([
      [PATHS.dm('saminvented_17840000000000001'), directMessageFile()],
      [PATHS.profile, profileFile()],
    ])
    expect(result.ownerUsername).toBe(OWNER_USERNAME)
    expect(records(result.datasets.conversations)).toEqual([
      {
        id: 'saminvented_17840000000000001',
        participantCount: 2,
        isGroup: false,
        messages: [
          { timestamp: T_MS + 5000, sender: 'owner', hasMedia: false },
          { timestamp: T_MS + 4000, sender: 'other', hasMedia: true },
          { timestamp: T_MS + 3000, sender: 'other', hasMedia: true },
          { timestamp: T_MS + 2000, sender: 'owner', hasMedia: true },
          { timestamp: T_MS + 1000, sender: 'owner', hasMedia: false },
        ],
      },
    ])
  })

  it('decides group conversations by participant count', () => {
    const { datasets } = normalizeAll([[PATHS.dm('weekendcrew_17840000000000002'), groupMessageFile()]])
    expect(records(datasets.conversations)[0]).toMatchObject({ participantCount: 4, isGroup: true })
  })

  it('never returns message text, shared content, thread titles or names', () => {
    const output = JSON.stringify(normalizeAll(completeExport()))
    for (const value of PRIVATE_STRINGS) expect(output).not.toContain(value)
  })

  it('resolves senders the same way when personal_information.json arrives after the messages', () => {
    const first = normalizeAll([[PATHS.profile, profileFile()], [PATHS.dm('a_1'), directMessageFile()]])
    const last = normalizeAll([[PATHS.dm('a_1'), directMessageFile()], [PATHS.profile, profileFile()]])
    expect(last).toEqual(first)
  })

  it('marks senders unknown and the section incomplete when the owner cannot be identified', () => {
    const result = normalizeAll([[PATHS.dm('a_1'), directMessageFile()]])
    expect(records(result.datasets.conversations)[0].messages.every((m) => m.sender === 'unknown')).toBe(true)
    expect(result.datasets.conversations.status).toBe('available')
    expect(result.sections.conversations).toEqual({
      status: 'incomplete',
      note: 'Sent and received messages cannot be told apart without the account owner.',
    })
    expect(result.warnings.join(' ')).toContain('account owner could not be identified')
  })

  it('merges message_N parts by part number', () => {
    const newer = { ...directMessageFile(), messages: directMessageFile().messages.slice(0, 2) }
    const older = { ...directMessageFile(), messages: directMessageFile().messages.slice(2) }
    const { datasets } = normalizeAll([
      [PATHS.dm('a_1', 2), older],
      [PATHS.profile, profileFile()],
      [PATHS.dm('a_1', 1), newer],
    ])
    expect(records(datasets.conversations)[0].messages.map((m) => m.timestamp)).toEqual([
      T_MS + 5000,
      T_MS + 4000,
      T_MS + 3000,
      T_MS + 2000,
      T_MS + 1000,
    ])
  })

  it('reports unusable messages and timestamps without dropping the conversation', () => {
    const file = directMessageFile()
    const { datasets } = normalizeAll([
      [PATHS.dm('a_1'), { ...file, messages: [...file.messages, 'garbage', { sender_name: 'Sam Invented', timestamp_ms: T }] }],
      [PATHS.profile, profileFile()],
    ])
    expect(datasets.conversations).toMatchObject({
      status: 'partial',
      invalidRecords: 1,
      warnings: [
        `${PATHS.dm('a_1')}: 1 of 7 message(s) were unusable and left out.`,
        // timestamp_ms holding seconds is not reinterpreted
        `${PATHS.dm('a_1')}: 1 message(s) have no usable timestamp.`,
      ],
    })
    expect(records(datasets.conversations)[0].messages).toHaveLength(6)
  })

  it('rejects message files without the participants/messages wrapper', () => {
    const { datasets } = normalizeAll([
      [PATHS.dm('a_1'), directMessageFile().messages], // bare array: no participants to count
      [PATHS.dm('b_2'), { messages: [] }],
    ])
    expect(datasets.conversations.status).toBe('invalid')
  })

  it('keeps readable conversations when another conversation file is unreadable', () => {
    const { datasets } = normalizeAll([
      [PATHS.dm('a_1'), directMessageFile()],
      [PATHS.dm('b_2'), { participants: 'nope' }],
    ])
    expect(datasets.conversations.status).toBe('partial')
    expect(records(datasets.conversations).map((c) => c.id)).toEqual(['a_1'])
  })

  it('accepts a valid conversation with no messages', () => {
    const { datasets } = normalizeAll([[PATHS.dm('a_1'), { ...directMessageFile(), messages: [] }]])
    expect(datasets.conversations).toMatchObject({ status: 'available', records: [{ id: 'a_1', messages: [] }] })
  })
})

describe('extraction results', () => {
  const extraction = (files: ExtractionReport['files'], warnings: string[] = []): ExtractionReport => ({ files, warnings })

  it('reports a file the extractor could not read as invalid, not missing, and keeps its warnings', () => {
    const result = normalizeAll(
      [[PATHS.following, followingFile()]],
      extraction(
        [
          { path: PATHS.followers1, status: 'failed', reason: 'invalid-json' },
          { path: PATHS.following, status: 'extracted' },
          { path: PATHS.storiesViewed, status: 'skipped', reason: 'too-large' },
          { path: PATHS.likedPosts, status: 'skipped', reason: 'empty' },
          { path: `${ROOT}/media/posts/1.jpg`, status: 'skipped', reason: 'not-json' },
        ],
        ['1 file(s) could not be processed.'],
      ),
    )
    expect(result.datasets.followers).toEqual({
      status: 'invalid',
      files: [PATHS.followers1],
      warnings: [`${PATHS.followers1}: The file could not be extracted (invalid-json).`],
    })
    expect(result.datasets.storiesViewed).toMatchObject({ status: 'invalid' })
    expect(result.datasets.likedPosts).toMatchObject({ status: 'invalid' })
    expect(result.datasets.following.status).toBe('available')
    expect(result.warnings[0]).toBe('1 file(s) could not be processed.')
    expect(result.sections.social).toEqual({ status: 'incomplete', note: 'Could not be read: followers.' })
  })

  it('marks a conversation partial when one of its message files failed extraction', () => {
    const result = normalizeAll(
      [[PATHS.dm('a_1', 1), directMessageFile()], [PATHS.profile, profileFile()]],
      extraction([{ path: PATHS.dm('a_1', 2), status: 'failed', reason: 'invalid-json' }]),
    )
    expect(result.datasets.conversations.status).toBe('partial')
    expect(records(result.datasets.conversations)[0].messages).toHaveLength(5)
  })

  it('does not let a failed duplicate copy override a file that was normalized', () => {
    const result = normalizeAll(
      [[PATHS.following, followingFile()]],
      extraction([{ path: PATHS.following, status: 'failed', reason: 'duplicate-path' }]),
    )
    expect(result.datasets.following.status).toBe('available')
  })

  it('runs end to end on an archive through extractZipJson', async () => {
    const encode = (value: unknown) => strToU8(JSON.stringify(value))
    const archive = zipSync({
      [PATHS.followers1]: encode(followersFile()),
      [PATHS.following]: encode(followingFile()),
      [PATHS.profile]: encode(profileFile()),
      [PATHS.dm('a_1')]: encode(directMessageFile()),
      // The audit found a message file with a raw control character inside a string
      [PATHS.dm('b_2')]: strToU8('{"participants":[],"messages":[{"content":"bad\u0001text"}]}'),
      [`${ROOT}/media/posts/202603/1.jpg`]: new Uint8Array([0xff, 0xd8]),
      [PATHS.threadsFollowers]: encode({ text_post_app_text_post_app_followers: [] }),
    })
    const state = createNormalizationState({ now: NOW })
    const summary = await extractZipJson(new Blob([archive]), {
      onFile: ({ path, json }) => void normalizeFile(state, path, json),
    })
    const result = finalizeNormalization(state, summary)

    expect(usernames(result.datasets.followers)).toEqual(['amber_fox', 'quiet.tide', 'nova_lens'])
    expect(result.datasets.conversations.status).toBe('partial')
    expect(records(result.datasets.conversations).map((c) => c.id)).toEqual(['a_1'])
    expect(result.sections.social.status).toBe('available')
    expect(result.warnings).toContain('1 file(s) could not be processed.')
  })
})

describe('report availability and determinism', () => {
  it('reports every data section available for a complete export', () => {
    const result = normalizeAll(completeExport())
    expect(result.sections).toEqual({
      social: { status: 'available', note: null },
      engagement: { status: 'available', note: null },
      conversations: { status: 'available', note: null },
      content: { status: 'available', note: null },
    })
    expect(result.warnings).toEqual([])
  })

  it('reports absent sections for an export without supported files', () => {
    const result = normalizeAll([[`${ROOT}/personal_information/personal_information/account_supervision.json`, {}]])
    expect(result.sections).toEqual({
      social: { status: 'absent', note: 'No followers, following data was found in the export.' },
      engagement: { status: 'absent', note: 'No liked posts, liked comments, story likes, stories viewed data was found in the export.' },
      conversations: { status: 'absent', note: 'No messages data was found in the export.' },
      content: { status: 'absent', note: 'No saved posts, posts viewed, videos watched data was found in the export.' },
    })
  })

  it('reports incomplete sections when some of their files are missing (e.g. no saved posts)', () => {
    const result = normalizeAll(completeExport().filter(([path]) => path !== PATHS.savedPosts))
    expect(result.datasets.savedPosts).toEqual({ status: 'missing' })
    expect(result.sections.content).toEqual({ status: 'incomplete', note: 'Missing: saved posts.' })
  })

  it('reports empty and unreadable sections distinctly', () => {
    const result = normalizeAll([
      [PATHS.followers1, []],
      [PATHS.following, { relationships_following: [] }],
      [PATHS.likedPosts, { unexpected: true }],
    ])
    expect(result.sections.social).toEqual({ status: 'empty', note: null })
    expect(result.sections.engagement).toEqual({
      status: 'unsupported',
      note: 'The liked posts data could not be read.',
    })
  })

  it('produces the same result whatever order files arrive in', () => {
    const files = completeExport()
    const expected = normalizeAll(files)
    expect(normalizeAll([...files].reverse())).toEqual(expected)
    const shuffled = [...files].sort((a, b) => (a[0] < b[0] ? 1 : -1))
    expect(normalizeAll(shuffled)).toEqual(expected)
  })

  it('keeps no reference to the parsed input', () => {
    const followers = followersFile()
    const state = createNormalizationState({ now: NOW })
    normalizeFile(state, PATHS.followers1, followers)
    followers[0].string_list_data[0].value = 'changed_after_the_fact'
    followers.length = 0
    expect(usernames(finalizeNormalization(state).datasets.followers)).toEqual(['amber_fox', 'quiet.tide', 'nova_lens'])
  })

  it('does not change the state when finalizing', () => {
    const state = createNormalizationState({ now: NOW })
    for (const [path, json] of completeExport()) normalizeFile(state, path, json)
    const withFailure = finalizeNormalization(state, {
      files: [{ path: PATHS.savedPosts, status: 'failed', reason: 'corrupt' }],
      warnings: [],
    })
    expect(withFailure.datasets.savedPosts.status).toBe('available') // already normalized, so not overridden
    const again = finalizeNormalization(state, {
      files: [{ path: PATHS.followers2, status: 'failed', reason: 'corrupt' }],
      warnings: [],
    })
    expect(again.datasets.followers.status).toBe('partial')
    expect(finalizeNormalization(state)).toEqual(normalizeAll(completeExport()))
  })

  it('ignores a second copy of the same dataset file and says so', () => {
    const state = createNormalizationState({ now: NOW })
    normalizeFile(state, PATHS.following, followingFile())
    const outcome = normalizeFile(state, `other-export/connections/followers_and_following/following.json`, {
      relationships_following: [followed('someone_else')],
    })
    expect(outcome).toEqual({ status: 'duplicate' })
    const result = finalizeNormalization(state)
    expect(usernames(result.datasets.following)).toHaveLength(4)
    expect(result.warnings).toEqual([
      'other-export/connections/followers_and_following/following.json: another file already provided this data, so this one was ignored.',
    ])
  })

  it('reports per-file outcomes from normalizeFile', () => {
    const state = createNormalizationState({ now: NOW })
    expect(normalizeFile(state, PATHS.followers1, [follower('a_b'), 'x'])).toEqual({
      status: 'normalized',
      dataset: 'followers',
      records: 1,
      invalidRecords: 1,
    })
    expect(normalizeFile(state, PATHS.following, {})).toEqual({
      status: 'invalid',
      dataset: 'following',
      reason: 'Unrecognized structure: the file contains an empty object.',
    })
    expect(normalizeFile(state, PATHS.profile, { profile_user: 'x' })).toEqual({ status: 'profile', valid: false })
    expect(normalizeFile(state, `${ROOT}/preferences/your_topics/your_topics.json`, [])).toEqual({ status: 'ignored' })
  })

  it('keeps record values out of warnings', () => {
    const result = normalizeAll([
      [PATHS.followers1, [follower('amber_fox'), { title: 'x', string_list_data: 'bad' }, follower('quiet.tide', -5)]],
      [PATHS.likedPosts, [mediaRecord(null, 'https://www.instagram.com/p/SECRETURL/')]],
    ])
    const warnings = result.warnings.join('\n')
    for (const value of ['amber_fox', 'quiet.tide', 'SECRETURL', 'SECRET-CAPTION-TEXT']) expect(warnings).not.toContain(value)
  })
})
