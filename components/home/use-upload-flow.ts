'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { inspectZip } from '@/lib/export/inspect-zip'
import { processExportWithMedia, type ProcessedExport } from '@/lib/process-export'
import { UploadController } from './upload-controller'

export type { ProcessingProgress, UploadState } from './upload-controller'

export const INSPECT_STEPS = ['Opening the archive', 'Reading the file index', 'Looking for followers, likes and messages'] as const

export const PROCESS_STEPS = ['Reading your export files', 'Building your report'] as const

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Upload flow state. `analyze(onReport)` hands the finished report and media of the current run,
 * and only that run, to `onReport`; that is the place to store them and navigate.
 */
export function useUploadFlow() {
  const [controller] = useState(
    () =>
      new UploadController<ProcessedExport>({
        inspect: (file, signal) => inspectZip(file, { signal }),
        process: (file, options) => processExportWithMedia(file, options),
        wait,
        // A run that finished after being cancelled must not keep the archive or images alive
        discard: (result) => result.media.dispose(),
      }),
  )
  // Leaving the page stops any work in progress
  useEffect(() => controller.dispose, [controller])

  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)

  return {
    ...snapshot,
    selectFile: controller.selectFile,
    start: controller.start,
    analyze: controller.analyze,
    cancel: controller.cancel,
    reset: controller.reset,
  }
}
