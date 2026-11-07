'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { InsightReport } from '@/lib/insights/types'

interface ReportContextValue {
  report: InsightReport | null
  setReport: (report: InsightReport) => void
  clearReport: () => void
}

const ReportContext = createContext<ReportContextValue | null>(null)

export function ReportProvider({ children }: { children: React.ReactNode }) {
  const [report, setReportState] = useState<InsightReport | null>(null)

  const setReport = useCallback((next: InsightReport) => setReportState(next), [])
  const clearReport = useCallback(() => setReportState(null), [])

  const value = useMemo(
    () => ({ report, setReport, clearReport }),
    [report, setReport, clearReport],
  )

  return <ReportContext.Provider value={value}>{children}</ReportContext.Provider>
}

export function useReport(): ReportContextValue {
  const context = useContext(ReportContext)
  if (!context) throw new Error('useReport must be used within a ReportProvider')
  return context
}
