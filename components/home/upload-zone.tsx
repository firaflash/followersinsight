'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, FileArchive, FileUp, Info, Lock, RotateCcw, X } from 'lucide-react'
import { useUploadFlow } from './use-upload-flow'
import { useReport } from '@/components/report/report-provider'
import { buildSampleReport } from '@/lib/sample/sample-report'

const primaryBtn =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-accent px-7 font-semibold text-accent-ink transition hover:brightness-95 active:translate-y-px'
const ghostBtn =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full border border-text/20 px-5 text-sm font-medium transition hover:bg-surface'

export function UploadZone() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const flow = useUploadFlow()
  const router = useRouter()
  const { setReport } = useReport()

  const choose = () => inputRef.current?.click()
  const size = (n: number) =>
    n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation()
    fn()
  }

  const loadSample = () => {
    setReport(buildSampleReport())
    router.push('/wrapped')
  }

  return (
    <div className="mt-10 max-w-[560px]">
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload Instagram ZIP export"
        data-active={dragging}
        onClick={choose}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            choose()
          }
        }}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          flow.selectFile(e.dataTransfer.files[0])
        }}
        className="dropzone cursor-pointer bg-paper/60 p-6 transition sm:p-8"
      >
        <input
          ref={inputRef}
          type="file"
          accept=".zip,application/zip"
          className="sr-only"
          onChange={(e) => flow.selectFile(e.target.files?.[0])}
        />

        {flow.state === 'idle' && (
          <div className="flex min-h-[220px] flex-col items-center justify-center text-center">
            <span className="mb-5 flex size-14 items-center justify-center rounded-full bg-text text-bg">
              <FileUp className="size-6" aria-hidden="true" />
            </span>
            <p className="font-display text-2xl font-semibold">Drop your Instagram ZIP</p>
            <p className="mt-1.5 text-text-muted">
              or{' '}
              <span className="text-text underline decoration-accent decoration-2 underline-offset-4">
                browse your files
              </span>
            </p>
            <p className="mt-6 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-text-muted">
              <Lock className="size-3.5" aria-hidden="true" /> Read in your browser · never uploaded
            </p>
          </div>
        )}

        {flow.state === 'error' && (
          <div className="flex min-h-[220px] flex-col items-center justify-center text-center" role="alert">
            <span className="mb-4 flex size-12 items-center justify-center rounded-full border-2 border-danger text-danger">
              <X aria-hidden="true" />
            </span>
            <p className="text-lg font-semibold text-danger">{flow.error}</p>
            <button type="button" className={`${ghostBtn} mt-6`} onClick={stop(flow.reset)}>
              <RotateCcw className="size-4" aria-hidden="true" /> Try again
            </button>
          </div>
        )}

        {flow.state === 'selected' && flow.file && (
          <div className="flex min-h-[220px] flex-col justify-center">
            <div className="flex items-center gap-4 rounded-xl border border-line bg-paper p-4">
              <span className="flex size-11 items-center justify-center rounded-lg bg-surface">
                <FileArchive aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{flow.file.name}</p>
                <p className="mt-0.5 font-mono text-xs text-text-muted">{size(flow.file.size)} · ready</p>
              </div>
              <button
                aria-label="Remove selected file"
                className="rounded-full p-2 text-text-muted hover:bg-surface hover:text-text"
                onClick={stop(flow.reset)}
              >
                <X className="size-5" />
              </button>
            </div>
            <button type="button" className={`${primaryBtn} mt-5 w-full`} onClick={stop(flow.start)}>
              Generate my Wrapped <ArrowRight className="size-5" aria-hidden="true" />
            </button>
          </div>
        )}

        {flow.state === 'unsupported' && (
          <div className="flex min-h-[220px] flex-col items-center justify-center text-center" role="status">
            <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-surface text-text">
              <Info className="size-6" aria-hidden="true" />
            </span>
            <p className="font-display text-2xl font-semibold">ZIP analysis isn&apos;t implemented yet</p>
            <p className="mt-1.5 max-w-sm text-text-muted">
              Your file was not analyzed. You can still explore the experience with sample data below.
            </p>
            <button type="button" className={`${ghostBtn} mt-6`} onClick={stop(flow.reset)}>
              <RotateCcw className="size-4" aria-hidden="true" /> Choose a different file
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="font-mono text-xs uppercase tracking-wider text-text-muted">
          No account · no login · no upload
        </span>
        <button type="button" className={ghostBtn} onClick={loadSample}>
          Try sample data
        </button>
      </div>
    </div>
  )
}
