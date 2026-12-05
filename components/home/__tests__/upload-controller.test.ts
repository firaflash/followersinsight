import { describe, expect, it, vi } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { UploadController, type UploadDependencies, type UploadSnapshot } from '../upload-controller'
import { inspectZip, type ZipInspection } from '../../../lib/export/inspect-zip'
import { processExport, ExportError, type ProcessProgress } from '../../../lib/process-export'
import type { InsightReport } from '../../../lib/insights/types'
import { NOW, completeExport } from '../../../lib/insights/__tests__/export-fixtures'

type Deferred<T> = { promise: Promise<T>; resolve(value: T): void; reject(error: unknown): void }

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

const INSPECTION: ZipInspection = {
  entryCount: 3,
  jsonCount: 3,
  htmlCount: 0,
  format: 'json',
  isInstagram: true,
  found: { followers: true, following: true, likes: true, comments: false, messages: true, saved: false },
}

const REPORT = { meta: { source: 'export' } } as InsightReport
const zipFile = (name = 'export.zip') => new File([new Uint8Array([1, 2, 3])], name)
const abortError = () => new DOMException('Aborted', 'AbortError')

/** A controller whose inspection and processing finish only when the test says so. */
function setup() {
  const inspections: Array<{ file: File; signal: AbortSignal; done: Deferred<ZipInspection> }> = []
  const runs: Array<{ file: File; signal: AbortSignal; onProgress: (p: ProcessProgress) => void; done: Deferred<InsightReport> }> = []
  const published: InsightReport[] = []
  const deps: UploadDependencies = {
    inspect: (file, signal) => {
      const done = deferred<ZipInspection>()
      inspections.push({ file, signal, done })
      return done.promise
    },
    process: (file, { signal, onProgress }) => {
      const done = deferred<InsightReport>()
      runs.push({ file, signal, onProgress, done })
      return done.promise
    },
    wait: () => Promise.resolve(),
  }
  const controller = new UploadController(deps)
  // Tests may swap the handler that receives the published report
  const handlers = { onReport: (report: InsightReport) => void published.push(report) }
  const analyze = () => controller.analyze((report) => handlers.onReport(report))
  const states: UploadSnapshot['state'][] = []
  controller.subscribe(() => {
    const { state } = controller.getSnapshot()
    if (states.at(-1) !== state) states.push(state)
  })
  return { controller, inspections, runs, published, states, deps, handlers, analyze }
}

/** Selects a file and finishes inspection. */
async function toInspected(ctx: ReturnType<typeof setup>, file = zipFile()) {
  ctx.controller.selectFile(file)
  const started = ctx.controller.start()
  await flush()
  ctx.inspections.at(-1)?.done.resolve(INSPECTION)
  await started
}

describe('file selection', () => {
  it('rejects files that are not ZIP archives', () => {
    const { controller } = setup()
    controller.selectFile(new File(['x'], 'photo.jpg'))
    expect(controller.getSnapshot()).toMatchObject({ state: 'error', error: "That doesn't look like a ZIP file.", file: null })
  })

  it('accepts a ZIP and ignores an empty selection', () => {
    const { controller } = setup()
    controller.selectFile(undefined)
    expect(controller.getSnapshot().state).toBe('idle')
    const file = zipFile()
    controller.selectFile(file)
    expect(controller.getSnapshot()).toMatchObject({ state: 'selected', file })
  })
})

describe('inspection', () => {
  it('moves through the inspection steps to the inspected state', async () => {
    const ctx = setup()
    await toInspected(ctx)
    expect(ctx.states).toEqual(['selected', 'inspecting', 'inspected'])
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'inspected', step: 2, result: INSPECTION })
    expect(ctx.inspections[0].signal.aborted).toBe(false)
  })

  it('shows an actionable message for an invalid archive', async () => {
    const ctx = setup()
    ctx.controller.selectFile(zipFile())
    const started = ctx.controller.start()
    await flush()
    ctx.inspections[0].done.reject(new Error('Not a readable ZIP archive.'))
    await started
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'error', error: new ExportError('not-zip').message })
  })

  it('can be cancelled, aborting the read and ignoring its late result', async () => {
    const ctx = setup()
    ctx.controller.selectFile(zipFile())
    const started = ctx.controller.start()
    await flush()
    ctx.controller.cancel()
    expect(ctx.inspections[0].signal.aborted).toBe(true)
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'selected', result: null })
    ctx.inspections[0].done.resolve(INSPECTION)
    await started
    expect(ctx.controller.getSnapshot().state).toBe('selected')
  })

  it('returns to the selected state when the inspection reports an abort on its own', async () => {
    const ctx = setup()
    ctx.controller.selectFile(zipFile())
    const started = ctx.controller.start()
    await flush()
    ctx.inspections[0].done.reject(abortError())
    await started
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'selected', error: '' })
  })
})

describe('processing', () => {
  it('publishes the finished report once, before reporting completion', async () => {
    const ctx = setup()
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'processing', progress: { percent: 0 } })
    expect(ctx.published).toEqual([])

    let stateWhenPublished = ''
    ctx.handlers.onReport = (report) => {
      stateWhenPublished = ctx.controller.getSnapshot().state
      ctx.published.push(report)
    }
    ctx.runs[0].done.resolve(REPORT)
    await analyzing

    expect(ctx.published).toEqual([REPORT])
    expect(stateWhenPublished).toBe('processing')
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'complete', progress: { stage: 'complete', percent: 100 } })
  })

  it('does not publish or navigate when processing fails, and shows the reason', async () => {
    const ctx = setup()
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    ctx.runs[0].done.reject(new ExportError('no-report'))
    await analyzing
    expect(ctx.published).toEqual([])
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'error', error: new ExportError('no-report').message, progress: null })
  })

  it('shows a generic message for unexpected errors', async () => {
    const ctx = setup()
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    ctx.runs[0].done.reject(new TypeError("Cannot read properties of undefined (reading 'secret_username')"))
    await analyzing
    const { error } = ctx.controller.getSnapshot()
    expect(error).toBe(new ExportError('unexpected').message)
    expect(error).not.toContain('secret_username')
  })

  it('reports a failure in storing the report instead of leaving the screen loading', async () => {
    const ctx = setup()
    await toInspected(ctx)
    ctx.handlers.onReport = () => {
      throw new Error('provider exploded')
    }
    const analyzing = ctx.analyze()
    ctx.runs[0].done.resolve(REPORT)
    await analyzing
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'error', error: new ExportError('unexpected').message })
  })

  it('ignores repeated clicks while a run is active', async () => {
    const ctx = setup()
    await toInspected(ctx)
    void ctx.analyze()
    void ctx.analyze()
    void ctx.controller.start()
    expect(ctx.runs).toHaveLength(1)
    expect(ctx.inspections).toHaveLength(1)
  })

  it('can be cancelled: aborts, never publishes, and returns to the inspected summary', async () => {
    const ctx = setup()
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    ctx.controller.cancel()
    expect(ctx.runs[0].signal.aborted).toBe(true)
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'inspected', result: INSPECTION, progress: null })
    ctx.runs[0].done.resolve(REPORT) // a run that finishes anyway must not publish
    await analyzing
    expect(ctx.published).toEqual([])
    expect(ctx.controller.getSnapshot().state).toBe('inspected')
  })

  it('discards (releases) the result of a run that finishes after being cancelled', async () => {
    const ctx = setup()
    const discard = vi.fn()
    ctx.deps.discard = discard
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    ctx.controller.cancel()
    ctx.runs[0].done.resolve(REPORT)
    await analyzing
    expect(discard).toHaveBeenCalledWith(REPORT)
    expect(ctx.published).toEqual([])
  })

  it('does not discard the result it publishes', async () => {
    const ctx = setup()
    const discard = vi.fn()
    ctx.deps.discard = discard
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    ctx.runs[0].done.resolve(REPORT)
    await analyzing
    expect(ctx.published).toEqual([REPORT])
    expect(discard).not.toHaveBeenCalled()
  })

  it('treats an AbortError from processing as a cancellation, not a failure', async () => {
    const ctx = setup()
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    ctx.runs[0].done.reject(abortError())
    await analyzing
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'inspected', error: '' })
  })

  it('stops the active run when a new file is selected', async () => {
    const ctx = setup()
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    const next = zipFile('newer.zip')
    ctx.controller.selectFile(next)
    expect(ctx.runs[0].signal.aborted).toBe(true)
    ctx.runs[0].done.resolve(REPORT)
    await analyzing
    expect(ctx.published).toEqual([])
    expect(ctx.controller.getSnapshot()).toMatchObject({ state: 'selected', file: next, result: null, progress: null })
  })

  it('stops the active run on reset', async () => {
    const ctx = setup()
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    ctx.controller.reset()
    expect(ctx.runs[0].signal.aborted).toBe(true)
    ctx.runs[0].done.reject(abortError())
    await analyzing
    expect(ctx.published).toEqual([])
    expect(ctx.controller.getSnapshot()).toEqual({ state: 'idle', file: null, error: '', step: 0, result: null, progress: null })
  })

  it('stops the active run on dispose (unmount) without publishing', async () => {
    const ctx = setup()
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    ctx.controller.dispose()
    expect(ctx.runs[0].signal.aborted).toBe(true)
    ctx.runs[0].done.resolve(REPORT)
    await analyzing
    expect(ctx.published).toEqual([])
  })

  it('throttles progress to whole-percent increases and keeps it monotonic', async () => {
    const ctx = setup()
    await toInspected(ctx)
    const analyzing = ctx.analyze()
    const percents: number[] = []
    let notifications = 0
    ctx.controller.subscribe(() => {
      notifications++
      const percent = ctx.controller.getSnapshot().progress?.percent
      if (percent !== undefined) percents.push(percent)
    })
    const total = 20_000
    for (let done = 1; done <= total; done++) ctx.runs[0].onProgress({ stage: 'extracting', done, total })
    ctx.runs[0].onProgress({ stage: 'extracting', done: total, total }) // repeats are ignored
    ctx.runs[0].onProgress({ stage: 'building' })
    ctx.runs[0].done.resolve(REPORT)
    await analyzing

    expect(notifications).toBeLessThanOrEqual(93) // 90 extraction steps + building + complete (+ state change)
    expect(percents).toEqual([...percents].sort((a, b) => a - b))
    expect(percents.filter((p) => p <= 90).at(-1)).toBe(90)
    expect(percents.slice(-2)).toEqual([95, 100])
    expect(ctx.controller.getSnapshot().progress).toMatchObject({ done: total, total })
  })

  it('ignores progress from a stale run', async () => {
    const ctx = setup()
    await toInspected(ctx)
    void ctx.analyze()
    const stale = ctx.runs[0]
    ctx.controller.cancel()
    void ctx.analyze()
    stale.onProgress({ stage: 'extracting', done: 9, total: 10 })
    expect(ctx.controller.getSnapshot().progress).toMatchObject({ percent: 0 })
  })
})

describe('with the real inspection and pipeline', () => {
  it('turns a selected export into a published report', async () => {
    const published: InsightReport[] = []
    const controller = new UploadController({
      inspect: (file, signal) => inspectZip(file, { signal }),
      process: (file, options) => processExport(file, { ...options, now: NOW }),
      wait: () => Promise.resolve(),
    })
    const entries: Record<string, Uint8Array> = {}
    for (const [path, json] of completeExport()) entries[path] = strToU8(JSON.stringify(json))
    controller.selectFile(new File([zipSync(entries)], 'instagram-export.zip'))

    await controller.start()
    expect(controller.getSnapshot().result).toMatchObject({ isInstagram: true, format: 'json' })
    await controller.analyze((report) => published.push(report))

    expect(controller.getSnapshot()).toMatchObject({ state: 'complete', progress: { percent: 100 } })
    expect(published).toHaveLength(1)
    expect(published[0].meta.source).toBe('export')
    expect(published[0].social).toMatchObject({ followers: 3, following: 4 })
  })

  it('reports a non-Instagram archive as an error without publishing', async () => {
    const onReport = vi.fn()
    const controller = new UploadController({
      inspect: (file, signal) => inspectZip(file, { signal }),
      process: (file, options) => processExport(file, { ...options, now: NOW }),
      wait: () => Promise.resolve(),
    })
    controller.selectFile(new File([zipSync({ 'holiday/photo.json': strToU8('{"a":1}') })], 'photos.zip'))
    await controller.start()
    expect(controller.getSnapshot().result?.isInstagram).toBe(false)
    await controller.analyze(onReport)
    expect(onReport).not.toHaveBeenCalled()
    expect(controller.getSnapshot()).toMatchObject({ state: 'error', error: new ExportError('not-instagram').message })
  })
})
