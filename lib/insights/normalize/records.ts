// Readers for the record shapes observed in audited exports. Each takes `unknown` and returns
// only the fields the app needs, as fresh primitives, so no reference to the parsed file survives.
//
// Two record families exist:
// - string-list: `{ title?, string_list_data: [{ href?, value?, timestamp? }] }`
//   (followers, following, liked_comments)
// - label-values: `{ fbid, timestamp, media: [], label_values: [{ label, value, href? } | { title, dict }] }`
//   (follow requests, liked_posts, story interactions, posts_viewed, videos_watched, saved_posts)

import type { Epoch } from '../types'
import type { InteractionDatasetId, RelationshipDatasetId } from './paths'
import type { NormalizedInteraction, NormalizedRelationship } from './types'
import { isRecord, text, toEpoch, type JsonRecord } from './values'

// ---------- file roots ----------

/** `array`: a bare list; `single`: one label-values record as the whole file; otherwise a named wrapper key. */
type RootForm = 'array' | 'single' | { readonly wrapper: string }

// Only forms seen in the audit. A single label-values object appears where a file holds one record
// (recent_follow_requests.json in one export, close_friends.json, saved_collections.json).
const LABEL_VALUE_ROOTS: readonly RootForm[] = ['array', 'single']

const ROOT_FORMS: Readonly<Record<RelationshipDatasetId | InteractionDatasetId, readonly RootForm[]>> = {
  followers: ['array'],
  following: [{ wrapper: 'relationships_following' }],
  pendingFollowRequests: LABEL_VALUE_ROOTS,
  recentFollowRequests: LABEL_VALUE_ROOTS,
  likedPosts: LABEL_VALUE_ROOTS,
  likedComments: [{ wrapper: 'likes_comment_likes' }],
  storyLikes: LABEL_VALUE_ROOTS,
  storiesViewed: LABEL_VALUE_ROOTS,
  storyReactions: LABEL_VALUE_ROOTS,
  storyPolls: LABEL_VALUE_ROOTS,
  savedPosts: LABEL_VALUE_ROOTS,
  postsViewed: LABEL_VALUE_ROOTS,
  videosWatched: LABEL_VALUE_ROOTS,
}

export type RootResult =
  | { readonly ok: true; readonly items: readonly unknown[] }
  | { readonly ok: false; readonly reason: string }

function describeShape(value: unknown): string {
  if (Array.isArray(value)) return 'a list'
  if (isRecord(value)) {
    const keys = Object.keys(value)
    if (keys.length === 0) return 'an empty object'
    const shown = keys.slice(0, 5).map((key) => `"${key.slice(0, 40)}"`)
    return `an object with keys ${shown.join(', ')}${keys.length > 5 ? ', …' : ''}`
  }
  return value === null ? 'null' : `a ${typeof value}`
}

/**
 * Finds the record list using only the dataset's known root forms. An unrecognized structure is
 * an error, never an empty list, and no "first array property" is ever picked.
 */
export function readRoot(dataset: RelationshipDatasetId | InteractionDatasetId, json: unknown): RootResult {
  const forms = ROOT_FORMS[dataset]
  for (const form of forms) {
    if (form === 'array') {
      if (Array.isArray(json)) return { ok: true, items: json }
    } else if (form === 'single') {
      if (isRecord(json) && Array.isArray(json.label_values)) return { ok: true, items: [json] }
    } else if (isRecord(json) && form.wrapper in json) {
      const list = json[form.wrapper]
      if (Array.isArray(list)) return { ok: true, items: list }
      return { ok: false, reason: `"${form.wrapper}" is not a list.` }
    }
  }
  return { ok: false, reason: `Unrecognized structure: the file contains ${describeShape(json)}.` }
}

// ---------- shared record fields ----------

type RecordFields = {
  /** string-list `value` (a username in relationship files, something else in liked_comments). */
  readonly value: string | null
  readonly title: string | null
  readonly usernameLabel: string | null
  readonly ownerUsername: string | null
  readonly url: string | null
  readonly timestamp: unknown
  readonly form: 'string-list' | 'label-values'
}

// Owner is a group: { title: "Owner", dict: [{ title: "", dict: [{ label: "Username", value }] }] }
function ownerUsername(group: JsonRecord): string | null {
  if (!Array.isArray(group.dict)) return null
  for (const inner of group.dict) {
    if (!isRecord(inner) || !Array.isArray(inner.dict)) continue
    for (const entry of inner.dict) {
      if (isRecord(entry) && entry.label === 'Username') {
        const username = text(entry.value)
        if (username) return username
      }
    }
  }
  return null
}

function readRecordFields(item: unknown): RecordFields | null {
  if (!isRecord(item)) return null
  if (Array.isArray(item.label_values)) {
    let usernameLabel: string | null = null
    let owner: string | null = null
    let url: string | null = null
    for (const entry of item.label_values) {
      if (!isRecord(entry)) continue
      if (entry.label === 'Username') usernameLabel ??= text(entry.value)
      else if (entry.label === 'URL') url ??= text(entry.href) ?? text(entry.value)
      else if (entry.title === 'Owner') owner ??= ownerUsername(entry)
    }
    return { form: 'label-values', value: null, title: null, usernameLabel, ownerUsername: owner, url, timestamp: item.timestamp }
  }
  if (Array.isArray(item.string_list_data)) {
    const first = item.string_list_data.find(isRecord)
    return {
      form: 'string-list',
      value: text(first?.value),
      title: text(item.title),
      usernameLabel: null,
      ownerUsername: null,
      url: text(first?.href),
      timestamp: first?.timestamp,
    }
  }
  return null
}

// ---------- relationship and interaction records ----------

export type RecordReadResult<T> = {
  readonly records: T[]
  readonly invalid: number
  readonly missingTimestamp: number
  readonly missingOwner: number
}

/** Username: string-list `value`, falling back to `title` (following.json has only `title`); label-values `Username`. */
export function readRelationships(items: readonly unknown[], now: Epoch): RecordReadResult<NormalizedRelationship> {
  const records: NormalizedRelationship[] = []
  let invalid = 0
  let missingTimestamp = 0
  for (const item of items) {
    const fields = readRecordFields(item)
    const username = fields && (fields.form === 'label-values' ? fields.usernameLabel : (fields.value ?? fields.title))
    // A relationship without a username can't be matched to anything; it is dropped, never filled in
    if (!fields || !username) {
      invalid++
      continue
    }
    const timestamp = toEpoch(fields.timestamp, 'seconds', now)
    if (timestamp === null) missingTimestamp++
    records.push({ username, href: fields.url, timestamp })
  }
  return { records, invalid, missingTimestamp, missingOwner: 0 }
}

/**
 * Owner: label-values `Owner` group, or string-list `title`. In liked_comments.json the
 * string-list `value` is not a username (audited: never username-shaped, never equal to `title`)
 * and is deliberately not read.
 */
export function readInteractions(items: readonly unknown[], now: Epoch): RecordReadResult<NormalizedInteraction> {
  const records: NormalizedInteraction[] = []
  let invalid = 0
  let missingTimestamp = 0
  let missingOwner = 0
  for (const item of items) {
    const fields = readRecordFields(item)
    if (!fields) {
      invalid++
      continue
    }
    const owner = fields.form === 'label-values' ? fields.ownerUsername : fields.title
    const timestamp = toEpoch(fields.timestamp, 'seconds', now)
    if (timestamp === null) missingTimestamp++
    if (owner === null) missingOwner++
    records.push({ owner, mediaUrl: fields.url, timestamp })
  }
  return { records, invalid, missingTimestamp, missingOwner }
}

// ---------- messages ----------

// Keys whose presence marks a message as carrying media (spec list; `share` is a shared post or link)
const MEDIA_KEYS = ['photos', 'videos', 'audio_files', 'share', 'sticker'] as const

export type ConversationPart = {
  readonly participantCount: number
  /** Distinct sender names in this part; only used to resolve roles at finalize, then dropped. */
  readonly senderNames: readonly string[]
  readonly messages: ReadonlyArray<{ readonly timestamp: Epoch | null; readonly senderIndex: number; readonly hasMedia: boolean }>
  readonly invalid: number
  readonly missingTimestamp: number
}

function hasMedia(message: JsonRecord): boolean {
  return MEDIA_KEYS.some((key) => {
    const value = message[key]
    return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null
  })
}

/** message_N.json: `{ participants: [{ name }], messages: [...] , ... }`. `content` is never read. */
export function readConversationPart(json: unknown, now: Epoch): { ok: true; part: ConversationPart } | { ok: false; reason: string } {
  if (!isRecord(json) || !Array.isArray(json.messages) || !Array.isArray(json.participants)) {
    return { ok: false, reason: `Unrecognized structure: the file contains ${describeShape(json)}.` }
  }
  const senderNames: string[] = []
  const senderIndexes = new Map<string, number>()
  const messages: Array<ConversationPart['messages'][number]> = []
  let invalid = 0
  let missingTimestamp = 0
  for (const message of json.messages) {
    if (!isRecord(message)) {
      invalid++
      continue
    }
    const sender = text(message.sender_name)
    let senderIndex = -1
    if (sender !== null) {
      senderIndex = senderIndexes.get(sender) ?? senderNames.length
      if (senderIndex === senderNames.length) {
        senderIndexes.set(sender, senderIndex)
        senderNames.push(sender)
      }
    }
    const timestamp = toEpoch(message.timestamp_ms, 'milliseconds', now)
    if (timestamp === null) missingTimestamp++
    messages.push({ timestamp, senderIndex, hasMedia: hasMedia(message) })
  }
  return {
    ok: true,
    part: { participantCount: json.participants.length, senderNames, messages, invalid, missingTimestamp },
  }
}

// ---------- account owner ----------

export type OwnerIdentity = { readonly username: string | null; readonly displayName: string | null }

/**
 * personal_information.json: `profile_user[0].string_map_data.{Username,Name}.value`.
 * Message `sender_name` holds the display name (audited: matched `Name`, never `Username`).
 */
export function readOwnerIdentity(json: unknown): OwnerIdentity | null {
  if (!isRecord(json) || !Array.isArray(json.profile_user)) return null
  const profile = json.profile_user[0]
  if (!isRecord(profile) || !isRecord(profile.string_map_data)) return null
  const map = profile.string_map_data
  const field = (key: string) => {
    const entry = map[key]
    return isRecord(entry) ? text(entry.value) : null
  }
  return { username: field('Username'), displayName: field('Name') }
}
