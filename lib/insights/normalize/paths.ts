// Maps archive paths to the export files the normalizer understands. Only paths observed in the
// schema audit (and the real export it was checked against) are recognized; everything else is
// ignored, never guessed at. A path may sit under any wrapper folder, e.g.
// `instagram-name-2026-11-07/connections/followers_and_following/followers_1.json`.

export type RelationshipDatasetId = 'followers' | 'following' | 'pendingFollowRequests' | 'recentFollowRequests'

export type InteractionDatasetId =
  | 'likedPosts'
  | 'likedComments'
  | 'storyLikes'
  | 'storiesViewed'
  | 'storyReactions'
  | 'storyPolls'
  | 'savedPosts'
  | 'postsViewed'
  | 'videosWatched'

export type DatasetId = RelationshipDatasetId | InteractionDatasetId | 'conversations'

export type ExportFile =
  | { readonly kind: 'relationship'; readonly dataset: RelationshipDatasetId; readonly part: number }
  | { readonly kind: 'interaction'; readonly dataset: InteractionDatasetId }
  | { readonly kind: 'conversation'; readonly conversationId: string; readonly part: number }
  | { readonly kind: 'profile' }

const FIXED_FILES: ReadonlyArray<readonly [string, ExportFile]> = [
  ['connections/followers_and_following/following.json', { kind: 'relationship', dataset: 'following', part: 1 }],
  [
    'connections/followers_and_following/pending_follow_requests.json',
    { kind: 'relationship', dataset: 'pendingFollowRequests', part: 1 },
  ],
  [
    'connections/followers_and_following/recent_follow_requests.json',
    { kind: 'relationship', dataset: 'recentFollowRequests', part: 1 },
  ],
  ['your_instagram_activity/likes/liked_posts.json', { kind: 'interaction', dataset: 'likedPosts' }],
  ['your_instagram_activity/likes/liked_comments.json', { kind: 'interaction', dataset: 'likedComments' }],
  ['your_instagram_activity/story_interactions/story_likes.json', { kind: 'interaction', dataset: 'storyLikes' }],
  ['your_instagram_activity/story_interactions/stories_viewed.json', { kind: 'interaction', dataset: 'storiesViewed' }],
  [
    'your_instagram_activity/story_interactions/emoji_story_reactions.json',
    { kind: 'interaction', dataset: 'storyReactions' },
  ],
  ['your_instagram_activity/story_interactions/polls.json', { kind: 'interaction', dataset: 'storyPolls' }],
  ['your_instagram_activity/saved/saved_posts.json', { kind: 'interaction', dataset: 'savedPosts' }],
  ['ads_information/ads_and_topics/posts_viewed.json', { kind: 'interaction', dataset: 'postsViewed' }],
  ['ads_information/ads_and_topics/videos_watched.json', { kind: 'interaction', dataset: 'videosWatched' }],
  ['personal_information/personal_information/personal_information.json', { kind: 'profile' }],
]

const FOLLOWERS_PART = /(?:^|\/)connections\/followers_and_following\/followers_([1-9]\d{0,5})\.json$/
// The spec allows conversations at any depth (current exports nest them under your_instagram_activity/)
const MESSAGE_PART = /(?:^|\/)messages\/inbox\/([^/]+)\/message_([1-9]\d{0,5})\.json$/

function endsWithSegments(path: string, suffix: string): boolean {
  return path === suffix || path.endsWith(`/${suffix}`)
}

/** Returns what an archive path holds, or null for files the normalizer does not use. */
export function classifyExportPath(path: string): ExportFile | null {
  const followers = FOLLOWERS_PART.exec(path)
  if (followers) return { kind: 'relationship', dataset: 'followers', part: Number(followers[1]) }
  const message = MESSAGE_PART.exec(path)
  if (message) return { kind: 'conversation', conversationId: message[1], part: Number(message[2]) }
  for (const [suffix, file] of FIXED_FILES) if (endsWithSegments(path, suffix)) return file
  return null
}
