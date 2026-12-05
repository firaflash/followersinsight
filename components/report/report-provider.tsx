'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { InsightReport } from '@/lib/insights/types'
import type { ReportMedia } from '@/lib/media/report-media'

interface ReportContextValue {
  report: InsightReport | null
  /**
   * Profile photo and own stories of an uploaded export; null for the sample report. A handle
   * (File reference + Blobs), not image data: components create and revoke object URLs themselves.
   */
  media: ReportMedia | null
  /** Replaces the current report. The provider takes ownership of `media` and disposes the old one. */
  setReport: (report: InsightReport, media?: ReportMedia | null) => void
  clearReport: () => void
}

const ReportContext = createContext<ReportContextValue | null>(null)

export function ReportProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ report: InsightReport | null; media: ReportMedia | null }>({ report: null, media: null })
  // Tracks the media that is live, so it is disposed exactly once when replaced (outside updaters)
  const mediaRef = useRef<ReportMedia | null>(null)

  const replace = useCallback((report: InsightReport | null, media: ReportMedia | null) => {
    if (mediaRef.current && mediaRef.current !== media) mediaRef.current.dispose()
    mediaRef.current = media
    setState({ report, media })
  }, [])

  const setReport = useCallback((next: InsightReport, media: ReportMedia | null = null) => replace(next, media), [replace])
  const clearReport = useCallback(() => replace(null, null), [replace])

  useEffect(() => () => mediaRef.current?.dispose(), [])

  const value = useMemo(
    () => ({ report: state.report, media: state.media, setReport, clearReport }),
    [state, setReport, clearReport],
  )

  return <ReportContext.Provider value={value}>{children}</ReportContext.Provider>
}

export function useReport(): ReportContextValue {
  const context = useContext(ReportContext)
  if (!context) throw new Error('useReport must be used within a ReportProvider')
  return context
}
