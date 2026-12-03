'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { inspectZip } from '@/lib/export/inspect-zip'
import { processExport } from '@/lib/process-export'
import { UploadController } from './upload-controller'

export type { ProcessingProgress, UploadState } from './upload-controller'

export const INSPECT_STEPS = ['Opening the archive', 'Reading the file index', 'Looking for followers, likes and messages'] as const

export const PROCESS_STEPS = ['Reading your export files', 'Building your report'] as const

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Upload flow state. `analyze(onReport)` hands the finished report of the current run, and only
 * that run, to `onReport`; that is the place to store the report and navigate.
 */
export function useUploadFlow() {
  const [controller] = useState(
    () =>
      new UploadController({
        inspect: (file, signal) => inspectZip(file, { signal }),
        process: (file, options) => processExport(file, options),
        wait,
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
