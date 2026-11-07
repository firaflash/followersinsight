'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useReport } from './report-provider'
import { StoryViewer } from './story-viewer'

export function WrappedView() {
  const router = useRouter()
  const { report } = useReport()

  useEffect(() => {
    if (!report) router.replace('/')
  }, [report, router])

  if (!report) {
    return (
      <div className="wrapped-stage grid h-dvh place-items-center px-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="relative flex size-14 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-accent/25" aria-hidden="true" />
            <span className="relative size-10 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden="true" />
          </span>
          <p className="font-display text-lg font-semibold">Opening your Wrapped…</p>
          <p className="max-w-xs text-sm text-text-muted">If nothing happens, head back and load an export.</p>
        </div>
      </div>
    )
  }

  return <StoryViewer report={report} />
}
