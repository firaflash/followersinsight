'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

type UploadState = 'idle' | 'selected' | 'processing' | 'success' | 'error'

export function useUploadFlow() {
  const [state, setState] = useState<UploadState>('idle')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => () => { if (timer.current) clearInterval(timer.current) }, [])

  const selectFile = useCallback((nextFile: File | undefined) => {
    if (!nextFile) return
    const valid = nextFile.name.toLowerCase().endsWith('.zip')
    if (!valid || nextFile.size > 500 * 1024 * 1024) {
      setFile(null)
      setError(!valid ? "That doesn't look like a ZIP file." : 'That file is larger than 500MB. Try a smaller export.')
      setState('error')
      return
    }
    setError('')
    setFile(nextFile)
    setState('selected')
  }, [])

  const start = useCallback(() => {
    setState('processing'); setProgress(8)
    let value = 8
    timer.current = setInterval(() => {
      value += 7
      setProgress(Math.min(value, 100))
      if (value >= 100) {
        if (timer.current) clearInterval(timer.current)
        setTimeout(() => setState('success'), 300)
      }
    }, 260)
  }, [])

  const reset = useCallback(() => { setFile(null); setError(''); setProgress(0); setState('idle') }, [])
  return { state, file, error, progress, selectFile, start, reset }
}
