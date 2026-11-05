'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useReport } from './report-provider'
import { SampleDataBanner } from './sample-data-banner'
import { StoryViewer } from './story-viewer'

export function WrappedView() {
  const router = useRouter()
  const { report } = useReport()

  useEffect(() => {
    if (!report) router.replace('/')
  }, [report, router])

  if (!report) {
    return (
      <div className="flex h-dvh items-center justify-center bg-bg text-text-muted">
        <p>Opening your report…</p>
      </div>
    )
  }

  return (
    <div className="flex h-dvh flex-col bg-bg">
      <SampleDataBanner report={report} />
      <div className="min-h-0 flex-1">
        <StoryViewer report={report} />
      </div>
    </div>
  )
}
