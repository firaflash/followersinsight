// Invented Instagram export files that follow the structures recorded in the schema audit and
// checked against a real export: same wrapper keys, nesting, extra labels and unit conventions.
// Every username, name, URL and text below is made up.

export const NOW = Date.UTC(2026, 10, 7)
export const ROOT = 'instagram-dana.owner-2026-11-07-AbCdEf12'

/** 2026-03-01T12:00:00Z in seconds, the unit used by `timestamp` fields. */
export const T = 1_772_366_400
export const T_MS = T * 1000

export const PATHS = {
  followers1: `${ROOT}/connections/followers_and_following/followers_1.json`,
  followers2: `${ROOT}/connections/followers_and_following/followers_2.json`,
  followers3: `${ROOT}/connections/followers_and_following/followers_3.json`,
  following: `${ROOT}/connections/followers_and_following/following.json`,
  pendingRequests: `${ROOT}/connections/followers_and_following/pending_follow_requests.json`,
  recentRequests: `${ROOT}/connections/followers_and_following/recent_follow_requests.json`,
  closeFriends: `${ROOT}/connections/followers_and_following/close_friends.json`,
  likedPosts: `${ROOT}/your_instagram_activity/likes/liked_posts.json`,
  likedComments: `${ROOT}/your_instagram_activity/likes/liked_comments.json`,
  storyLikes: `${ROOT}/your_instagram_activity/story_interactions/story_likes.json`,
  storiesViewed: `${ROOT}/your_instagram_activity/story_interactions/stories_viewed.json`,
  storyReactions: `${ROOT}/your_instagram_activity/story_interactions/emoji_story_reactions.json`,
  storyPolls: `${ROOT}/your_instagram_activity/story_interactions/polls.json`,
  savedPosts: `${ROOT}/your_instagram_activity/saved/saved_posts.json`,
  postsViewed: `${ROOT}/ads_information/ads_and_topics/posts_viewed.json`,
  videosWatched: `${ROOT}/ads_information/ads_and_topics/videos_watched.json`,
  profile: `${ROOT}/personal_information/personal_information/personal_information.json`,
  threadsFollowers: `${ROOT}/your_instagram_activity/threads/followers.json`,
  dm: (folder: string, part = 1) => `${ROOT}/your_instagram_activity/messages/inbox/${folder}/message_${part}.json`,
} as const

// ---------- string-list records ----------

export function follower(username: string, timestamp: number = T) {
  return {
    title: '',
    media_list_data: [],
    string_list_data: [{ href: `https://www.instagram.com/${username}`, value: username, timestamp }],
  }
}

/** following.json records carry the username in `title` only. */
export function followed(username: string, timestamp: number = T) {
  return { title: username, string_list_data: [{ href: `https://www.instagram.com/_u/${username}`, timestamp }] }
}

export const followersFile = () => [follower('amber_fox'), follower('quiet.tide'), follower('nova_lens')]
export const followingFile = () => ({
  relationships_following: [followed('amber_fox'), followed('quiet.tide'), followed('solar.cafe'), followed('wild_bird')],
})

/** liked_comments.json: `title` is the comment author; `value` is the comment itself. */
export const likedCommentsFile = () => ({
  likes_comment_likes: [
    {
      title: 'velvet.tide',
      string_list_data: [{ href: 'https://www.instagram.com/p/FAKEpost01/', value: 'SECRET-COMMENT-TEXT so good', timestamp: T }],
    },
    {
      title: 'amber_fox',
      string_list_data: [{ href: 'https://www.instagram.com/reel/FAKEreel02/', value: 'SECRET-COMMENT-TEXT haha', timestamp: T + 60 }],
    },
  ],
})

// ---------- label-values records ----------

/** Follow-request style record (pending/recent requests, close friends). */
export function labelAccount(username: string, timestamp: number = T) {
  return {
    timestamp,
    media: [],
    label_values: [
      { label: 'URL', value: '' },
      { label: 'Name', value: 'Invented Person' },
      { label: 'Username', value: username },
    ],
    fbid: '17841400000000001',
  }
}

function ownerGroup(username: string) {
  return {
    dict: [
      {
        dict: [
          { label: 'URL', value: `https://www.instagram.com/${username}` },
          { label: 'Name', value: 'Invented Owner Name' },
          { label: 'Username', value: username },
        ],
        title: '',
      },
    ],
    title: 'Owner',
  }
}

/** liked_posts / story_likes / stories_viewed / saved_posts record. */
export function mediaRecord(owner: string | null, url: string, timestamp: number = T) {
  return {
    timestamp,
    media: [],
    label_values: [
      { label: 'URL', value: url, href: url },
      { label: 'Caption', value: 'SECRET-CAPTION-TEXT' },
      { label: 'Title', value: '' },
      { dict: [{ dict: [{ label: 'Name', value: '#fakehashtag' }], title: '' }], title: 'Hashtags' },
      ...(owner === null ? [] : [ownerGroup(owner)]),
      { dict: [], title: 'Brand partner' },
    ],
    fbid: '17841400000000002',
  }
}

export function pollRecord(owner: string, timestamp: number = T) {
  return {
    timestamp,
    media: [],
    label_values: [
      { label: 'Option 1', value: 'Yes' },
      { label: 'Option 2', value: 'No' },
      { label: 'Option 3', value: '' },
      { label: 'Option 4', value: '' },
      { label: 'Option 1 font size', value: '12' },
      { label: 'Option 2 font size', value: '12' },
      { label: 'Option 3 font size', value: '12' },
      { label: 'Option 4 font size', value: '12' },
      { label: 'Colour', value: '#FFFFFF' },
      { label: 'Question', value: 'SECRET-POLL-QUESTION' },
      { label: 'Anonymous poll', value: 'false' },
      { label: 'Type', value: 'poll' },
      // Expiry time is a separate 0-valued timestamp; it must not become the record's date
      { label: 'Expiry time', timestamp_value: 0 },
      { label: 'URL', value: 'https://www.instagram.com/stories/fake/1/', href: 'https://www.instagram.com/stories/fake/1/' },
      ownerGroup(owner),
      { dict: [], title: 'Hashtags' },
      { dict: [], title: 'Brand partner' },
    ],
    fbid: '17841400000000003',
  }
}

/** posts_viewed / videos_watched record, with the ad-library labels. */
export function viewedRecord(owner: string, url: string, timestamp: number = T) {
  return {
    timestamp,
    media: [],
    label_values: [
      { label: 'Ad library public URL' },
      { label: 'Brand partner', vec: [] },
      { label: "Brand partner's profile", vec: [] },
      { label: 'URL', value: url, href: url },
      { label: 'Caption', value: 'SECRET-CAPTION-TEXT' },
      { label: 'Title', value: '' },
      ownerGroup(owner),
      { dict: [], title: 'Brand partner' },
    ],
    fbid: '17841400000000004',
  }
}

// ---------- messages and profile ----------

export const OWNER_NAME = 'Dana Owner'
export const OWNER_USERNAME = 'dana.owner'

export function profileFile() {
  return {
    profile_user: [
      {
        title: '',
        media_map_data: { 'Profile Photo': { uri: 'media/profile/fake.jpg', creation_timestamp: T, title: '' } },
        string_map_data: {
          Username: { href: '', value: OWNER_USERNAME, timestamp: 0 },
          Name: { href: '', value: OWNER_NAME, timestamp: 0 },
          Bio: { href: '', value: 'SECRET-BIO', timestamp: 0 },
        },
      },
    ],
  }
}

const base = { is_geoblocked_for_viewer: false, is_unsent_image_by_messenger_kid_parent: false }

/** A 1:1 conversation, newest message first, covering the observed message key sets. */
export function directMessageFile() {
  return {
    participants: [{ name: 'Sam Invented' }, { name: OWNER_NAME }],
    messages: [
      { sender_name: OWNER_NAME, timestamp_ms: T_MS + 5000, content: 'SECRET-MESSAGE-1', ...base },
      {
        sender_name: 'Sam Invented',
        timestamp_ms: T_MS + 4000,
        content: 'SECRET-MESSAGE-2',
        share: { link: 'https://www.instagram.com/p/FAKEshare/', share_text: 'SECRET-SHARE-TEXT' },
        reactions: [{ reaction: 'â\u009d¤', actor: OWNER_NAME, timestamp: T }],
        ...base,
      },
      { sender_name: 'Sam Invented', timestamp_ms: T_MS + 3000, photos: [{ uri: 'fake/photo.jpg', creation_timestamp: T }], ...base },
      { sender_name: OWNER_NAME, timestamp_ms: T_MS + 2000, audio_files: [{ uri: 'fake/audio.mp4', creation_timestamp: T }], ...base },
      { sender_name: OWNER_NAME, timestamp_ms: T_MS + 1000, call_duration: 120, content: 'SECRET-CALL-TEXT', ...base },
    ],
    title: 'SECRET-THREAD-TITLE',
    is_still_participant: true,
    thread_path: 'inbox/saminvented_17840000000000001',
    magic_words: [],
  }
}

export function groupMessageFile() {
  return {
    participants: [{ name: 'Sam Invented' }, { name: 'Lee Invented' }, { name: 'Kai Invented' }, { name: OWNER_NAME }],
    messages: [
      { sender_name: 'Lee Invented', timestamp_ms: T_MS + 9000, content: 'SECRET-GROUP-1', ...base },
      { sender_name: OWNER_NAME, timestamp_ms: T_MS + 8000, content: 'SECRET-GROUP-2', ...base },
    ],
    title: 'SECRET-GROUP-NAME',
    is_still_participant: true,
    thread_path: 'inbox/weekendcrew_17840000000000002',
    magic_words: [],
    joinable_mode: { mode: 1, link: '' },
  }
}

/** Every supported file of a complete export, in a plausible archive order. */
export function completeExport(): Array<readonly [string, unknown]> {
  return [
    [PATHS.storyPolls, [pollRecord('nova_lens')]],
    [PATHS.followers1, followersFile()],
    [PATHS.following, followingFile()],
    [PATHS.pendingRequests, [labelAccount('solar.cafe')]],
    [PATHS.recentRequests, labelAccount('wild_bird')],
    [PATHS.likedPosts, [mediaRecord('amber_fox', 'https://www.instagram.com/p/FAKE1/'), mediaRecord('nova_lens', 'https://www.instagram.com/p/FAKE2/', T + 3600)]],
    [PATHS.likedComments, likedCommentsFile()],
    [PATHS.storyLikes, [mediaRecord('quiet.tide', 'https://www.instagram.com/stories/quiet.tide/1/')]],
    [PATHS.storiesViewed, [mediaRecord('quiet.tide', 'https://www.instagram.com/stories/quiet.tide/1/'), mediaRecord('amber_fox', 'https://www.instagram.com/stories/amber_fox/2/')]],
    [PATHS.storyReactions, [mediaRecord('amber_fox', 'https://www.instagram.com/stories/amber_fox/2/')]],
    [PATHS.savedPosts, [mediaRecord('solar.cafe', 'https://www.instagram.com/p/FAKE3/')]],
    [PATHS.postsViewed, [viewedRecord('brand.invented', 'https://www.instagram.com/p/FAKE4/')]],
    [PATHS.videosWatched, [viewedRecord('brand.invented', 'https://www.instagram.com/reel/FAKE5/')]],
    [PATHS.dm('saminvented_17840000000000001'), directMessageFile()],
    [PATHS.dm('weekendcrew_17840000000000002'), groupMessageFile()],
    [PATHS.profile, profileFile()],
  ]
}

/** Strings that must never appear anywhere in normalized output or warnings. */
export const PRIVATE_STRINGS = [
  'SECRET-MESSAGE',
  'SECRET-SHARE-TEXT',
  'SECRET-CALL-TEXT',
  'SECRET-GROUP',
  'SECRET-THREAD-TITLE',
  'SECRET-COMMENT-TEXT',
  'SECRET-CAPTION-TEXT',
  'SECRET-POLL-QUESTION',
  'SECRET-BIO',
  'Sam Invented',
  'Lee Invented',
  OWNER_NAME,
  'Invented Owner Name',
  'Invented Person',
]
