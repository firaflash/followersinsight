// Runs the whole in-browser pipeline for one Instagram export ZIP:
//   extractZipJson → normalizeFile (per file) → finalizeNormalization → buildInsightReport
// Parsed JSON goes straight from the extractor into the normalizer and is not kept anywhere.
// processExportWithMedia() additionally notes the export's media references during the same pass
// and then extracts the profile photo / indexes the owner's stories (lib/media/report-media.ts).
// Errors leave as ExportError with a short message that never quotes file contents, paths or
// exception text; cancellation leaves as the AbortError from the extractor.
//
// Imports are relative so this module can be tested in Vitest, which has no `@/` alias.

import { isAbortError } from './export/inspect-zip'
import { extractZipJson, type ZipExtractionSummary } from './export/zip-processing'
import { buildInsightReport } from './insights/build-report'
import { classifyExportPath, createNormalizationState, finalizeNormalization, normalizeFile, type NormalizedExport } from './insights/normalize'
import type { Epoch, InsightReport } from './insights/types'
import { collectMediaManifest, createMediaManifest, type MediaManifest } from './media/manifest'
import { extractReportMedia, type ReportMedia } from './media/report-media'

export type ExportErrorCode =
  | 'not-zip'
  | 'multi-part'
  | 'corrupt'
  | 'html-export'
  | 'not-instagram'
  | 'encrypted'
  | 'too-large'
  | 'unreadable'
  | 'no-report'
  | 'unexpected'

const MESSAGES: Readonly<Record<ExportErrorCode, string>> = {
  'not-zip': "This file isn't a readable ZIP archive. Download your Instagram export again and choose the ZIP file.",
  'multi-part': 'Split ZIP archives are not supported. Download your export as a single ZIP file.',
  corrupt: 'This ZIP archive looks damaged or uses a format we can’t read. Try downloading the export again.',
  'html-export': 'This export is in HTML format. Request a new export from Instagram and choose JSON as the format.',
  'not-instagram': "We couldn't find Instagram data in this ZIP. Make sure it's the export Instagram sent you.",
  encrypted: 'The Instagram files in this ZIP are password-protected, so they can’t be read.',
  'too-large': 'The Instagram files in this ZIP are larger than this browser can process.',
  unreadable: 'The Instagram files in this ZIP could not be read. Try downloading the export again.',
  'no-report':
    'We found Instagram files, but not the followers, likes or messages needed for a report. Try requesting a full export.',
  unexpected: 'Something went wrong while reading your export. Please try again.',
}

export class ExportError extends Error {
  constructor(readonly code: ExportErrorCode) {
    super(MESSAGES[code])
    this.name = 'ExportError'
  }
}

/**
 * Maps errors thrown while reading an archive (inspection or extraction) to an ExportError.
 * The archive reader's messages are matched, never shown, so no exception text reaches the UI.
 */
export function toExportError(error: unknown): ExportError {
  if (error instanceof ExportError) return error
  const message = error instanceof Error ? error.message : ''
  if (message.startsWith('Not a readable ZIP archive')) return new ExportError('not-zip')
  if (message.startsWith('Multi-part ZIP')) return new ExportError('multi-part')
  if (message.startsWith('Corrupt ZIP') || message.startsWith('Unsupported ZIP layout') || message.includes('unusually large file index')) {
    return new ExportError('corrupt')
  }
  return new ExportError('unexpected')
}

export type ProcessProgress =
  | { readonly stage: 'extracting'; readonly done: number; readonly total: number }
  | { readonly stage: 'building' }

export type ProcessExportOptions = {
  readonly signal?: AbortSignal
  /** Extraction reports once per archive entry; callers should throttle what they render. */
  readonly onProgress?: (progress: ProcessProgress) => void
  /** Report time (UTC ms); defaults to the current time. */
  readonly now?: Epoch
}

function hasReadableDataset(normalized: NormalizedExport): boolean {
  return Object.values(normalized.datasets).some(
    ({ status }) => status === 'empty' || status === 'partial' || status === 'available',
  )
}

/** Explains why an export yielded no readable Instagram data at all. */
function noDataError(extraction: ZipExtractionSummary): ExportError {
  const known = extraction.files.filter(({ path }) => classifyExportPath(path) !== null)
  if (known.length === 0) {
    const html = extraction.files.some(({ path }) => path.toLowerCase().endsWith('.html'))
    return new ExportError(html ? 'html-export' : 'not-instagram')
  }
  if (known.some((file) => file.status === 'failed' && file.reason === 'encrypted')) return new ExportError('encrypted')
  if (known.some((file) => file.status === 'skipped' && file.reason === 'too-large')) return new ExportError('too-large')
  return new ExportError('unreadable')
}

const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export async function processExport(file: Blob, options?: ProcessExportOptions): Promise<InsightReport> {
  return buildReport(file, options, null)
}

export interface ProcessedExport {
  readonly report: InsightReport
  /** Profile photo and own stories. The caller owns it and must dispose() it when done. */
  readonly media: ReportMedia
}

/**
 * processExport() plus the export's media. Media problems never fail the report (they give a
 * `failed` ReportMedia); cancellation rejects with the AbortError and releases any media.
 */
export async function processExportWithMedia(file: Blob, options?: ProcessExportOptions): Promise<ProcessedExport> {
  const manifest = createMediaManifest()
  const report = await buildReport(file, options, manifest)
  const signal = options?.signal
  const media = await extractReportMedia(file, manifest, signal)
  if (signal?.aborted) {
    media.dispose()
    throw new DOMException('Aborted', 'AbortError')
  }
  return { report, media }
}

async function buildReport(file: Blob, options: ProcessExportOptions | undefined, manifest: MediaManifest | null): Promise<InsightReport> {
  const signal = options?.signal
  const now = options?.now ?? Date.now()
  const state = createNormalizationState({ now })

  let extraction: ZipExtractionSummary
  try {
    extraction = await extractZipJson(file, {
      signal,
      onFile: ({ path, json }) => {
        normalizeFile(state, path, json)
        if (manifest) collectMediaManifest(manifest, path, json, now)
      },
      onProgress: (done, total) => options?.onProgress?.({ stage: 'extracting', done, total }),
    })
  } catch (error) {
    if (isAbortError(error)) throw error
    throw toExportError(error)
  }

  // Finalizing and building run synchronously; let the "building" state paint first
  options?.onProgress?.({ stage: 'building' })
  await yieldToBrowser()
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')

  let report: InsightReport
  try {
    const normalized = finalizeNormalization(state, extraction)
    if (!hasReadableDataset(normalized)) throw noDataError(extraction)
    report = buildInsightReport(normalized, { now })
  } catch (error) {
    throw error instanceof ExportError ? error : new ExportError('unexpected')
  }
  // Valid reports may have missing or incomplete sections; only one with nothing to show is rejected
  if (!report.social && !report.engagement && !report.conversations && !report.content) throw new ExportError('no-report')
  return report
}
