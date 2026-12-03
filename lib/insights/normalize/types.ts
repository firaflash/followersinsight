import type { Epoch, SectionAvailability, SectionId } from '../types'
import type { DatasetId, InteractionDatasetId, RelationshipDatasetId } from './paths'

export type { DatasetId, InteractionDatasetId, RelationshipDatasetId }

/** An account in a relationship list (followers, following, follow requests). */
export interface NormalizedRelationship {
  readonly username: string
  readonly href: string | null
  /** When the relationship was recorded (UTC ms), or null if the export has no usable value. */
  readonly timestamp: Epoch | null
}

/** One like, view, reaction, poll or save. Which one is given by the dataset it belongs to. */
export interface NormalizedInteraction {
  /** Username of the account whose content this is, when the export says. */
  readonly owner: string | null
  readonly mediaUrl: string | null
  readonly timestamp: Epoch | null
}

export type SenderRole = 'owner' | 'other' | 'unknown'

/** Message metadata only. Text, shared links, media and names are never kept. */
export interface NormalizedMessage {
  readonly timestamp: Epoch | null
  readonly sender: SenderRole
  readonly hasMedia: boolean
}

export interface NormalizedConversation {
  /** The conversation's folder name in the export. */
  readonly id: string
  readonly participantCount: number
  /** More than two participants (participant count, never the folder name, decides). */
  readonly isGroup: boolean
  /** In export order (newest first in audited exports), parts concatenated by part number. */
  readonly messages: readonly NormalizedMessage[]
}

/**
 * - `missing`: no file for this dataset was found. Not the same as zero.
 * - `invalid`: files were found but none could be read (malformed JSON, unknown schema, size limit).
 * - `empty`: readable files with zero records.
 * - `partial`: some records are usable, but files or records had to be dropped.
 * - `available`: every file and record was usable.
 */
export type DatasetStatus = 'missing' | 'invalid' | 'empty' | 'partial' | 'available'

export type Dataset<T> =
  | { readonly status: 'missing' }
  | { readonly status: 'invalid'; readonly files: readonly string[]; readonly warnings: readonly string[] }
  | {
      readonly status: 'empty' | 'partial' | 'available'
      readonly files: readonly string[]
      readonly records: readonly T[]
      /** Records that were present but structurally unusable and left out of `records`. */
      readonly invalidRecords: number
      readonly warnings: readonly string[]
    }

export type NormalizedDatasets = { readonly [K in RelationshipDatasetId]: Dataset<NormalizedRelationship> } & {
  readonly [K in InteractionDatasetId]: Dataset<NormalizedInteraction>
} & { readonly conversations: Dataset<NormalizedConversation> }

/** Report sections whose availability follows from the data files (milestones are derived later). */
export type DataSectionId = Exclude<SectionId, 'milestones'>

export interface NormalizedExport {
  /** The account owner's username from personal_information.json, if readable. */
  readonly ownerUsername: string | null
  readonly datasets: NormalizedDatasets
  readonly sections: Readonly<Record<DataSectionId, SectionAvailability>>
  /** Extraction warnings first, then normalization warnings. Never contains record values. */
  readonly warnings: readonly string[]
}

/** The part of an extraction result the normalizer needs (structurally a ZipExtractionSummary). */
export interface ExtractionReport {
  readonly files: ReadonlyArray<{ readonly path: string; readonly status: string; readonly reason?: string }>
  readonly warnings: readonly string[]
}

export type NormalizeFileOutcome =
  | { readonly status: 'ignored' }
  | { readonly status: 'duplicate' }
  | { readonly status: 'profile'; readonly valid: boolean }
  | { readonly status: 'normalized'; readonly dataset: DatasetId; readonly records: number; readonly invalidRecords: number }
  | { readonly status: 'invalid'; readonly dataset: DatasetId; readonly reason: string }
