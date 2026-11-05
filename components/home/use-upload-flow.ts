'use client'

import { useCallback, useState } from 'react'

type UploadState = 'idle' | 'selected' | 'unsupported' | 'error'

export function useUploadFlow() {
  const [state, setState] = useState<UploadState>('idle')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')

  const selectFile = useCallback((nextFile: File | undefined) => {
    if (!nextFile) return
    const valid = nextFile.name.toLowerCase().endsWith('.zip')
    if (!valid || nextFile.size > 500 * 1024 * 1024) {
      setFile(null)
      setError(
        !valid
          ? "That doesn't look like a ZIP file."
          : 'That file is larger than 500MB. Try a smaller export.',
      )
      setState('error')
      return
    }
    setError('')
    setFile(nextFile)
    setState('selected')
  }, [])

  const start = useCallback(() => {
    setState('unsupported')
  }, [])

  const reset = useCallback(() => {
    setFile(null)
    setError('')
    setState('idle')
  }, [])

  return { state, file, error, selectFile, start, reset }
}
