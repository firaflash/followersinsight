'use client'

import { useCallback, useRef, useState } from 'react'
import { inspectZip, type ZipInspection } from '@/lib/export/inspect-zip'

export type UploadState = 'idle' | 'selected' | 'inspecting' | 'inspected' | 'error'

export const INSPECT_STEPS = ['Opening the archive', 'Reading the file index', 'Looking for followers, likes and messages'] as const

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function useUploadFlow() {
  const [state, setState] = useState<UploadState>('idle')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [step, setStep] = useState(0)
  const [result, setResult] = useState<ZipInspection | null>(null)
  const runId = useRef(0)

  const selectFile = useCallback((nextFile: File | undefined) => {
    if (!nextFile) return
    runId.current++
    const valid = nextFile.name.toLowerCase().endsWith('.zip')
    if (!valid || nextFile.size > 500 * 1024 * 1024 * 1024) {
      setFile(null)
      setResult(null)
      setError(!valid ? "That doesn't look like a ZIP file." : 'That file is too large to open in the browser.')
      setState('error')
      return
    }
    setError('')
    setResult(null)
    setFile(nextFile)
    setState('selected')
  }, [])

  const start = useCallback(async () => {
    if (!file) return
    const id = ++runId.current
    const alive = () => runId.current === id
    setState('inspecting')
    setStep(0)
    try {
      await wait(450)
      if (!alive()) return
      setStep(1)
      const inspection = await inspectZip(file)
      await wait(450)
      if (!alive()) return
      setStep(2)
      await wait(650)
      if (!alive()) return
      setResult(inspection)
      setState('inspected')
    } catch (e) {
      if (!alive()) return
      setResult(null)
      setError(e instanceof Error ? e.message : 'We could not read that file.')
      setState('error')
    }
  }, [file])

  const reset = useCallback(() => {
    runId.current++
    setFile(null)
    setResult(null)
    setError('')
    setStep(0)
    setState('idle')
  }, [])

  return { state, file, error, step, result, selectFile, start, reset }
}
