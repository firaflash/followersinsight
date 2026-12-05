// Upload state machine behind useUploadFlow, kept free of React so it can be tested directly.
//
//   idle → selected → inspecting → inspected → processing → complete
//                         ↘ error        ↘ error
// cancel() returns to the last stable state (selected / inspected); reset() returns to idle.
// Every run (inspection or processing) owns an AbortController. Starting a run, selecting a file,
// cancelling, resetting or disposing aborts the previous run, and a run that is no longer current
// can neither change the snapshot nor publish a report.
//
// Imports are relative so this module can be tested in Vitest, which has no `@/` alias.

import { isAbortError, type ZipInspection } from '../../lib/export/inspect-zip'
import type { InsightReport } from '../../lib/insights/types'
import { toExportError, type ProcessProgress } from '../../lib/process-export'

export type UploadState = 'idle' | 'selected' | 'inspecting' | 'inspected' | 'processing' | 'complete' | 'error'

export type ProcessingProgress = {
  readonly stage: 'extracting' | 'building' | 'complete'
  /** Archive entries checked so far, out of `total`. */
  readonly done: number
  readonly total: number
  /** 0–100, never decreasing within a run. Extraction fills 0–90, building is 95, complete is 100. */
  readonly percent: number
}

export interface UploadSnapshot {
  readonly state: UploadState
  readonly file: File | null
  readonly error: string
  /** Index into INSPECT_STEPS while inspecting. */
  readonly step: number
  readonly result: ZipInspection | null
  readonly progress: ProcessingProgress | null
}

/** `R` is what processing produces: an InsightReport, or a report plus its media. */
export interface UploadDependencies<R = InsightReport> {
  inspect(file: File, signal: AbortSignal): Promise<ZipInspection>
  process(file: File, options: { signal: AbortSignal; onProgress: (progress: ProcessProgress) => void }): Promise<R>
  /** Pacing for the inspection steps; tests pass an instant wait. */
  wait(ms: number): Promise<void>
  /** Releases a result that finished after its run was cancelled or replaced (e.g. its media). */
  discard?(result: R): void
}

const MAX_FILE_BYTES = 500 * 1024 * 1024 * 1024
const EXTRACTION_SHARE = 90
const BUILDING_PERCENT = 95

const INITIAL: UploadSnapshot = { state: 'idle', file: null, error: '', step: 0, result: null, progress: null }

type Run = { readonly signal: AbortSignal; alive(): boolean }

export class UploadController<R = InsightReport> {
  private snapshot: UploadSnapshot = INITIAL
  private readonly listeners = new Set<() => void>()
  private runId = 0
  private abortController: AbortController | null = null

  constructor(private readonly deps: UploadDependencies<R>) {}

  getSnapshot = (): UploadSnapshot => this.snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(next: Partial<UploadSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...next }
    for (const listener of this.listeners) listener()
  }

  /** Aborts the current run (if any) and makes every older run stale. */
  private endRun(): void {
    this.runId++
    this.abortController?.abort()
    this.abortController = null
  }

  private beginRun(): Run {
    this.endRun()
    const id = this.runId
    const controller = new AbortController()
    this.abortController = controller
    return { signal: controller.signal, alive: () => this.runId === id && !controller.signal.aborted }
  }

  selectFile = (file: File | undefined): void => {
    if (!file) return
    this.endRun()
    const valid = file.name.toLowerCase().endsWith('.zip')
    if (!valid || file.size > MAX_FILE_BYTES) {
      this.set({
        ...INITIAL,
        state: 'error',
        error: !valid ? "That doesn't look like a ZIP file." : 'That file is too large to open in the browser.',
      })
      return
    }
    this.set({ ...INITIAL, state: 'selected', file })
  }

  /** Reads the archive index and shows what the export contains. */
  start = async (): Promise<void> => {
    const { file } = this.snapshot
    if (!file || this.snapshot.state !== 'selected') return
    const run = this.beginRun()
    this.set({ state: 'inspecting', step: 0, error: '', result: null, progress: null })
    try {
      await this.deps.wait(450)
      if (!run.alive()) return
      this.set({ step: 1 })
      const result = await this.deps.inspect(file, run.signal)
      await this.deps.wait(450)
      if (!run.alive()) return
      this.set({ step: 2 })
      await this.deps.wait(650)
      if (!run.alive()) return
      this.set({ state: 'inspected', result })
    } catch (error) {
      if (!run.alive()) return
      if (isAbortError(error)) this.set({ state: 'selected', step: 0 })
      else this.set({ state: 'error', error: toExportError(error).message, result: null })
    }
  }

  /** Extracts, normalizes and builds the report, then hands it to `onReport` (current run only). */
  analyze = async (onReport: (result: R) => void): Promise<void> => {
    const { file } = this.snapshot
    if (!file || this.snapshot.state !== 'inspected') return
    const run = this.beginRun()
    this.set({ state: 'processing', error: '', progress: { stage: 'extracting', done: 0, total: 0, percent: 0 } })
    try {
      const report = await this.deps.process(file, {
        signal: run.signal,
        onProgress: (progress) => this.updateProgress(run, progress),
      })
      if (!run.alive()) {
        this.deps.discard?.(report)
        return
      }
      onReport(report)
      const total = this.snapshot.progress?.total ?? 0
      this.set({ state: 'complete', progress: { stage: 'complete', done: total, total, percent: 100 } })
      this.abortController = null
    } catch (error) {
      if (!run.alive()) return
      if (isAbortError(error)) this.set({ state: 'inspected', progress: null })
      else this.set({ state: 'error', error: toExportError(error).message, progress: null })
    }
  }

  /** Publishes progress only when the whole-number percentage grows (at most ~100 updates per run). */
  private updateProgress(run: Run, progress: ProcessProgress): void {
    if (!run.alive()) return
    const previous = this.snapshot.progress
    const total = progress.stage === 'extracting' ? progress.total : (previous?.total ?? 0)
    const done = progress.stage === 'extracting' ? progress.done : total
    const percent =
      progress.stage === 'building'
        ? BUILDING_PERCENT
        : total > 0
          ? Math.floor((Math.min(done, total) / total) * EXTRACTION_SHARE)
          : 0
    if (previous && percent <= previous.percent && progress.stage === previous.stage) return
    this.set({ progress: { stage: progress.stage, done, total, percent: Math.max(percent, previous?.percent ?? 0) } })
  }

  /** Stops the current inspection or processing run and returns to the last stable screen. */
  cancel = (): void => {
    const { state, result } = this.snapshot
    if (state !== 'inspecting' && state !== 'processing') return
    this.endRun()
    if (state === 'processing' && result) this.set({ state: 'inspected', progress: null })
    else this.set({ state: 'selected', step: 0, result: null, progress: null })
  }

  reset = (): void => {
    this.endRun()
    this.set(INITIAL)
  }

  /** Called on unmount: stops work without touching state. */
  dispose = (): void => {
    this.endRun()
  }
}
