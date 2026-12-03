// Turns individual Instagram export JSON files into compact normalized datasets.
//
//   const state = createNormalizationState()
//   const extraction = await extractZipJson(file, { onFile: ({ path, json }) => void normalizeFile(state, path, json) })
//   const result = finalizeNormalization(state, extraction)
//
// normalizeFile copies out only the fields the app needs, so the parsed file can be garbage
// collected as soon as it returns. Files may arrive in any order: multi-part files are merged by
// part number and message senders are resolved only in finalizeNormalization. Nothing here throws
// for bad input; problems become dataset statuses and warnings that never contain record values.

import type { Epoch, SectionAvailability } from '../types'
import { classifyExportPath, type ExportFile, type InteractionDatasetId, type RelationshipDatasetId } from './paths'
import {
  readConversationPart,
  readInteractions,
  readOwnerIdentity,
  readRelationships,
  readRoot,
  type ConversationPart,
  type OwnerIdentity,
  type RecordReadResult,
} from './records'
import type {
  DataSectionId,
  Dataset,
  DatasetId,
  DatasetStatus,
  ExtractionReport,
  NormalizeFileOutcome,
  NormalizedConversation,
  NormalizedExport,
  NormalizedInteraction,
  NormalizedMessage,
  NormalizedRelationship,
} from './types'

type FileOutcome<T> =
  | { readonly path: string; readonly ok: true; readonly value: T; readonly invalid: number; readonly warnings: readonly string[] }
  | { readonly path: string; readonly ok: false; readonly reason: string }

type PartFile<T> = { readonly part: number; readonly outcome: FileOutcome<T> }

/** Accumulated per-file results. Treat as opaque; it is only read by finalizeNormalization. */
export interface NormalizationState {
  readonly now: Epoch
  readonly relationships: Map<RelationshipDatasetId, Map<number, PartFile<NormalizedRelationship[]>>>
  readonly interactions: Map<InteractionDatasetId, FileOutcome<NormalizedInteraction[]>>
  readonly conversations: Map<string, Map<number, PartFile<ConversationPart>>>
  profile: { readonly path: string; readonly identity: OwnerIdentity | null } | null
  readonly warnings: string[]
}

export type NormalizationOptions = {
  /** Upper bound for plausible timestamps (UTC ms). Defaults to the current time. */
  readonly now?: Epoch
}

export function createNormalizationState(options?: NormalizationOptions): NormalizationState {
  return {
    now: options?.now ?? Date.now(),
    relationships: new Map(),
    interactions: new Map(),
    conversations: new Map(),
    profile: null,
    warnings: [],
  }
}

// ---------- per file ----------

function recordWarnings(path: string, total: number, read: RecordReadResult<unknown>, invalidLabel: string): string[] {
  const warnings: string[] = []
  if (read.invalid > 0) warnings.push(`${path}: ${read.invalid} of ${total} record(s) ${invalidLabel} and were left out.`)
  if (read.missingTimestamp > 0) warnings.push(`${path}: ${read.missingTimestamp} record(s) have no usable timestamp.`)
  if (read.missingOwner > 0) warnings.push(`${path}: ${read.missingOwner} record(s) do not name the account they belong to.`)
  return warnings
}

function hasFile(state: NormalizationState, file: ExportFile): boolean {
  switch (file.kind) {
    case 'relationship':
      return state.relationships.get(file.dataset)?.has(file.part) ?? false
    case 'interaction':
      return state.interactions.has(file.dataset)
    case 'conversation':
      return state.conversations.get(file.conversationId)?.has(file.part) ?? false
    case 'profile':
      return state.profile !== null
  }
}

function getOrCreate<K, V>(map: Map<K, V>, key: K, create: () => V): V {
  let value = map.get(key)
  if (value === undefined) {
    value = create()
    map.set(key, value)
  }
  return value
}

function datasetOf(file: Exclude<ExportFile, { kind: 'profile' }>): DatasetId {
  return file.kind === 'conversation' ? 'conversations' : file.dataset
}

/** Normalizes one parsed export file into `state`. Unrecognized paths are ignored. */
export function normalizeFile(state: NormalizationState, path: string, json: unknown): NormalizeFileOutcome {
  const file = classifyExportPath(path)
  if (!file) return { status: 'ignored' }
  if (hasFile(state, file)) {
    // e.g. two exports zipped together; the first file for a dataset part wins
    state.warnings.push(`${path}: another file already provided this data, so this one was ignored.`)
    return { status: 'duplicate' }
  }

  if (file.kind === 'profile') {
    const identity = readOwnerIdentity(json)
    state.profile = { path, identity }
    if (!identity) state.warnings.push(`${path}: unrecognized structure, so the account owner is unknown.`)
    return { status: 'profile', valid: identity !== null }
  }

  if (file.kind === 'conversation') {
    const read = readConversationPart(json, state.now)
    const parts = getOrCreate(state.conversations, file.conversationId, () => new Map<number, PartFile<ConversationPart>>())
    if (!read.ok) {
      parts.set(file.part, { part: file.part, outcome: { path, ok: false, reason: read.reason } })
      return { status: 'invalid', dataset: 'conversations', reason: read.reason }
    }
    const { part } = read
    const warnings: string[] = []
    if (part.invalid > 0) warnings.push(`${path}: ${part.invalid} of ${part.messages.length + part.invalid} message(s) were unusable and left out.`)
    if (part.missingTimestamp > 0) warnings.push(`${path}: ${part.missingTimestamp} message(s) have no usable timestamp.`)
    parts.set(file.part, { part: file.part, outcome: { path, ok: true, value: part, invalid: part.invalid, warnings } })
    return { status: 'normalized', dataset: 'conversations', records: part.messages.length, invalidRecords: part.invalid }
  }

  const root = readRoot(file.dataset, json)
  if (!root.ok) {
    const outcome = { path, ok: false, reason: root.reason } as const
    if (file.kind === 'relationship') {
      getOrCreate(state.relationships, file.dataset, () => new Map()).set(file.part, { part: file.part, outcome })
    } else {
      state.interactions.set(file.dataset, outcome)
    }
    return { status: 'invalid', dataset: datasetOf(file), reason: root.reason }
  }

  const total = root.items.length
  if (file.kind === 'relationship') {
    const read = readRelationships(root.items, state.now)
    const warnings = recordWarnings(path, total, read, 'had no username')
    getOrCreate(state.relationships, file.dataset, () => new Map()).set(file.part, {
      part: file.part,
      outcome: { path, ok: true, value: read.records, invalid: read.invalid, warnings },
    })
    return { status: 'normalized', dataset: file.dataset, records: read.records.length, invalidRecords: read.invalid }
  }

  const read = readInteractions(root.items, state.now)
  const warnings = recordWarnings(path, total, read, 'had an unrecognized structure')
  state.interactions.set(file.dataset, { path, ok: true, value: read.records, invalid: read.invalid, warnings })
  return { status: 'normalized', dataset: file.dataset, records: read.records.length, invalidRecords: read.invalid }
}

// ---------- finalize ----------

const DATASET_LABELS: Readonly<Record<DatasetId, string>> = {
  followers: 'followers',
  following: 'following',
  pendingFollowRequests: 'pending follow requests',
  recentFollowRequests: 'recent follow requests',
  likedPosts: 'liked posts',
  likedComments: 'liked comments',
  storyLikes: 'story likes',
  storiesViewed: 'stories viewed',
  storyReactions: 'story reactions',
  storyPolls: 'story polls',
  savedPosts: 'saved posts',
  postsViewed: 'posts viewed',
  videosWatched: 'videos watched',
  conversations: 'messages',
}

const RELATIONSHIP_DATASETS: readonly RelationshipDatasetId[] = ['followers', 'following', 'pendingFollowRequests', 'recentFollowRequests']
const INTERACTION_DATASETS: readonly InteractionDatasetId[] = [
  'likedPosts',
  'likedComments',
  'storyLikes',
  'storiesViewed',
  'storyReactions',
  'storyPolls',
  'savedPosts',
  'postsViewed',
  'videosWatched',
]

const SECTION_DATASETS: Readonly<Record<DataSectionId, readonly DatasetId[]>> = {
  social: ['followers', 'following'],
  engagement: ['likedPosts', 'likedComments', 'storyLikes', 'storiesViewed'],
  conversations: ['conversations'],
  content: ['savedPosts', 'postsViewed', 'videosWatched'],
}

function extractionProblem(file: ExtractionReport['files'][number]): string | null {
  if (file.status === 'failed') return `could not be extracted (${file.reason ?? 'unknown reason'}).`
  if (file.status === 'skipped' && file.reason === 'too-large') return 'is larger than the processing limit and was not read.'
  if (file.status === 'skipped' && file.reason === 'empty') return 'is an empty file.'
  return null
}

/**
 * Files the extractor could not deliver (corrupt, invalid JSON, too large, empty) never reach
 * normalizeFile. Recording them keeps "present but unreadable" distinct from "missing".
 */
function withExtractionFailures(state: NormalizationState, extraction: ExtractionReport | undefined): NormalizationState {
  const merged: NormalizationState = {
    ...state,
    relationships: new Map([...state.relationships].map(([key, parts]) => [key, new Map(parts)])),
    interactions: new Map(state.interactions),
    conversations: new Map([...state.conversations].map(([key, parts]) => [key, new Map(parts)])),
    warnings: [...state.warnings],
  }
  for (const entry of extraction?.files ?? []) {
    const problem = extractionProblem(entry)
    const file = problem ? classifyExportPath(entry.path) : null
    if (!problem || !file || hasFile(merged, file)) continue
    const outcome = { path: entry.path, ok: false, reason: `The file ${problem}` } as const
    if (file.kind === 'profile') merged.profile = { path: entry.path, identity: null }
    else if (file.kind === 'interaction') merged.interactions.set(file.dataset, outcome)
    else if (file.kind === 'relationship') {
      getOrCreate(merged.relationships, file.dataset, () => new Map()).set(file.part, { part: file.part, outcome })
    } else {
      getOrCreate(merged.conversations, file.conversationId, () => new Map()).set(file.part, { part: file.part, outcome })
    }
  }
  return merged
}

function missingParts(parts: readonly number[]): number[] {
  const present = new Set(parts)
  const missing: number[] = []
  for (let part = 1; part < Math.max(...parts); part++) if (!present.has(part)) missing.push(part)
  return missing
}

/**
 * Status rules: no files → missing; no readable file → invalid; any unreadable file, dropped
 * record or missing part → partial; otherwise empty or available by record count.
 */
function buildDataset<T>(files: readonly PartFile<T[]>[], gapWarning: (part: number) => string): Dataset<T> {
  if (files.length === 0) return { status: 'missing' }
  const sorted = [...files].sort((a, b) => a.part - b.part)
  const warnings: string[] = []
  const records: T[] = []
  let invalidRecords = 0
  let unreadable = 0
  for (const { outcome } of sorted) {
    if (!outcome.ok) {
      unreadable++
      warnings.push(`${outcome.path}: ${outcome.reason}`)
      continue
    }
    for (const record of outcome.value) records.push(record)
    invalidRecords += outcome.invalid
    warnings.push(...outcome.warnings)
  }
  const paths = sorted.map(({ outcome }) => outcome.path)
  if (unreadable === sorted.length) return { status: 'invalid', files: paths, warnings }

  const gaps = missingParts(sorted.map(({ part }) => part))
  for (const part of gaps) warnings.push(gapWarning(part))
  const status: DatasetStatus =
    unreadable > 0 || invalidRecords > 0 || gaps.length > 0 ? 'partial' : records.length === 0 ? 'empty' : 'available'
  return { status, files: paths, records, invalidRecords, warnings }
}

function relationshipDataset(
  dataset: RelationshipDatasetId,
  parts: ReadonlyMap<number, PartFile<NormalizedRelationship[]>> | undefined,
): Dataset<NormalizedRelationship> {
  const result = buildDataset([...(parts?.values() ?? [])], (part) =>
    `${dataset === 'followers' ? `followers_${part}.json` : `Part ${part} of ${DATASET_LABELS[dataset]}`} is missing, so the list is incomplete.`,
  )
  if (result.status === 'missing' || result.status === 'invalid') return result
  // Duplicates stay as separate records (the spec keeps raw items); consumers decide how to count them
  const seen = new Set<string>()
  let duplicates = 0
  for (const { username } of result.records) {
    if (seen.has(username)) duplicates++
    else seen.add(username)
  }
  if (duplicates === 0) return result
  return {
    ...result,
    warnings: [...result.warnings, `${duplicates} ${DATASET_LABELS[dataset]} record(s) repeat a username that appears earlier in the list.`],
  }
}

function interactionDataset(outcome: FileOutcome<NormalizedInteraction[]> | undefined): Dataset<NormalizedInteraction> {
  return buildDataset(outcome ? [{ part: 1, outcome }] : [], () => '')
}

function conversationsDataset(
  conversations: NormalizationState['conversations'],
  ownerName: string | null,
): Dataset<NormalizedConversation> {
  const perConversation: PartFile<NormalizedConversation[]>[] = []
  // Conversations are ordered by id so the result does not depend on archive order
  for (const id of [...conversations.keys()].sort()) {
    const parts = [...(conversations.get(id)?.values() ?? [])].sort((a, b) => a.part - b.part)
    const readable = parts.flatMap(({ outcome }) => (outcome.ok ? [outcome.value] : []))
    const warnings: string[] = []
    for (const { outcome } of parts) {
      if (outcome.ok) warnings.push(...outcome.warnings)
      else warnings.push(`${outcome.path}: ${outcome.reason}`)
    }
    for (const part of missingParts(parts.map(({ part }) => part))) {
      warnings.push(`Conversation ${id}: message_${part}.json is missing, so its messages are incomplete.`)
    }
    const unreadable = parts.length - readable.length
    const gaps = missingParts(parts.map(({ part }) => part)).length
    const path = parts[0]?.outcome.path ?? id
    if (readable.length === 0) {
      perConversation.push({ part: 0, outcome: { path, ok: false, reason: warnings.join(' ') } })
      continue
    }
    const participantCount = readable[0].participantCount
    if (readable.some((part) => part.participantCount !== participantCount)) {
      warnings.push(`Conversation ${id}: parts disagree on the number of participants; the first part was used.`)
    }
    const messages: NormalizedMessage[] = []
    for (const part of readable) {
      for (const message of part.messages) {
        const name = message.senderIndex >= 0 ? part.senderNames[message.senderIndex] : undefined
        const sender = name === undefined || ownerName === null ? 'unknown' : name === ownerName ? 'owner' : 'other'
        messages.push({ timestamp: message.timestamp, sender, hasMedia: message.hasMedia })
      }
    }
    const invalid = readable.reduce((sum, part) => sum + part.invalid, 0) + unreadable + gaps
    perConversation.push({
      part: 0,
      outcome: { path, ok: true, value: [{ id, participantCount, isGroup: participantCount > 2, messages }], invalid, warnings },
    })
  }
  const dataset = buildDataset(perConversation, () => '')
  if (dataset.status === 'missing' || dataset.status === 'invalid') return dataset
  // `invalid` above also counts unreadable parts; report only unusable messages as invalid records
  let invalidMessages = 0
  for (const conversation of conversations.values()) {
    for (const { outcome } of conversation.values()) if (outcome.ok) invalidMessages += outcome.value.invalid
  }
  return { ...dataset, invalidRecords: invalidMessages }
}

function sectionAvailability(
  datasets: ReadonlyArray<{ readonly id: DatasetId; readonly status: DatasetStatus }>,
): SectionAvailability {
  const label = (ids: ReadonlyArray<{ readonly id: DatasetId }>) => ids.map(({ id }) => DATASET_LABELS[id]).join(', ')
  const missing = datasets.filter(({ status }) => status === 'missing')
  const invalid = datasets.filter(({ status }) => status === 'invalid')
  const partial = datasets.filter(({ status }) => status === 'partial')
  if (missing.length === datasets.length) return { status: 'absent', note: `No ${label(datasets)} data was found in the export.` }
  if (missing.length + invalid.length === datasets.length) {
    // There is no report status for "present but unreadable"; 'unsupported' is the closest
    return { status: 'unsupported', note: `The ${label(invalid)} data could not be read.` }
  }
  if (missing.length + invalid.length + partial.length === 0) {
    return { status: datasets.every(({ status }) => status === 'empty') ? 'empty' : 'available', note: null }
  }
  const notes = [
    missing.length > 0 ? `Missing: ${label(missing)}.` : null,
    invalid.length > 0 ? `Could not be read: ${label(invalid)}.` : null,
    partial.length > 0 ? `Only partly readable: ${label(partial)}.` : null,
  ]
  return { status: 'incomplete', note: notes.filter((note) => note !== null).join(' ') }
}

/**
 * Builds the normalized export. Pass the extractor's result so files it could not read are
 * reported as unreadable instead of missing, and so its warnings are preserved. Does not modify
 * `state`.
 */
export function finalizeNormalization(state: NormalizationState, extraction?: ExtractionReport): NormalizedExport {
  const merged = withExtractionFailures(state, extraction)
  const identity = merged.profile?.identity ?? null
  const ownerName = identity?.displayName ?? null

  const relationshipEntries = RELATIONSHIP_DATASETS.map((id) => [id, relationshipDataset(id, merged.relationships.get(id))] as const)
  const interactionEntries = INTERACTION_DATASETS.map((id) => [id, interactionDataset(merged.interactions.get(id))] as const)
  const conversations = conversationsDataset(merged.conversations, ownerName)
  const datasets = {
    ...(Object.fromEntries(relationshipEntries) as Record<RelationshipDatasetId, Dataset<NormalizedRelationship>>),
    ...(Object.fromEntries(interactionEntries) as Record<InteractionDatasetId, Dataset<NormalizedInteraction>>),
    conversations,
  }

  const warnings = [...(extraction?.warnings ?? []), ...merged.warnings]
  const conversationsUsable = conversations.status !== 'missing' && conversations.status !== 'invalid'
  if (conversationsUsable && ownerName === null) {
    warnings.push(
      'The account owner could not be identified (personal_information.json is missing or unreadable), so sent and received messages cannot be told apart.',
    )
  }
  for (const id of [...RELATIONSHIP_DATASETS, ...INTERACTION_DATASETS, 'conversations'] as const) {
    const dataset = datasets[id]
    if (dataset.status !== 'missing') warnings.push(...dataset.warnings)
  }

  const statusOf = (id: DatasetId) => ({ id, status: datasets[id].status })
  const section = (id: DataSectionId) => sectionAvailability(SECTION_DATASETS[id].map(statusOf))
  let conversationsSection = section('conversations')
  if (conversationsUsable && ownerName === null) {
    conversationsSection = {
      status: 'incomplete',
      note: [conversationsSection.note, 'Sent and received messages cannot be told apart without the account owner.']
        .filter((note) => note !== null)
        .join(' '),
    }
  }

  return {
    ownerUsername: identity?.username ?? null,
    datasets,
    sections: {
      social: section('social'),
      engagement: section('engagement'),
      conversations: conversationsSection,
      content: section('content'),
    },
    warnings,
  }
}
