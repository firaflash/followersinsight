'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, FileArchive, FileUp, Info, LayoutDashboard, Lock, Minus, RotateCcw, TriangleAlert, X } from 'lucide-react'
import { INSPECT_STEPS, useUploadFlow } from './use-upload-flow'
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

  const loadSample = (route: '/wrapped' | '/dashboard' = '/wrapped') => {
    setReport(buildSampleReport())
    router.push(route)
  }
  const clickable = flow.state === 'idle' || flow.state === 'selected' || flow.state === 'error'

  return (
    <div className="mt-10 max-w-[560px]">
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload Instagram ZIP export"
        data-active={dragging}
        onClick={clickable ? choose : undefined}
        onKeyDown={(e) => {
          if (clickable && (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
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

        {flow.state === 'inspecting' && flow.file && (
          <div className="flex min-h-[220px] flex-col justify-center" role="status" aria-live="polite">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-lg bg-surface">
                <FileArchive aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-medium">{flow.file.name}</p>
                <p className="font-mono text-xs text-text-muted">{size(flow.file.size)} · reading locally</p>
              </div>
            </div>
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
                style={{ width: `${((flow.step + 1) / INSPECT_STEPS.length) * 100}%` }}
              />
            </div>
            <ol className="mt-5 space-y-2.5 text-sm">
              {INSPECT_STEPS.map((label, i) => {
                const done = i < flow.step
                const current = i === flow.step
                return (
                  <li
                    key={label}
                    className={`flex items-center gap-3 transition ${done || current ? 'text-text' : 'text-text-muted/60'}`}
                  >
                    <span
                      className={`flex size-5 items-center justify-center rounded-full ${done ? 'bg-accent text-accent-ink' : 'border border-line'}`}
                    >
                      {done ? (
                        <Check className="size-3" aria-hidden="true" />
                      ) : current ? (
                        <span className="size-3 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                      ) : null}
                    </span>
                    {label}
                  </li>
                )
              })}
            </ol>
          </div>
        )}

        {flow.state === 'inspected' && flow.file && flow.result && (
          <div className="flex min-h-[220px] flex-col justify-center" role="status">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-full bg-accent text-accent-ink">
                <Check className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-xl font-semibold">Archive read</p>
                <p className="truncate font-mono text-xs text-text-muted">
                  {flow.file.name} · {new Intl.NumberFormat('en-US').format(flow.result.entryCount)} files
                </p>
              </div>
            </div>

            {!flow.result.isInstagram || flow.result.format === 'html' ? (
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2.5 text-sm">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                {!flow.result.isInstagram
                  ? "This doesn't look like an Instagram data export."
                  : 'This export is in HTML. Request your data again and choose JSON.'}
              </p>
            ) : null}

            <ul className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              {(
                [
                  ['Followers', flow.result.found.followers],
                  ['Following', flow.result.found.following],
                  ['Likes', flow.result.found.likes],
                  ['Comments', flow.result.found.comments],
                  ['Messages', flow.result.found.messages],
                  ['Saved posts', flow.result.found.saved],
                ] as const
              ).map(([label, found]) => (
                <li
                  key={label}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${found ? 'border-accent/40 bg-accent/10' : 'border-line text-text-muted'}`}
                >
                  {found ? (
                    <Check className="size-4 shrink-0 text-accent" aria-hidden="true" />
                  ) : (
                    <Minus className="size-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{label}</span>
                  <span className="sr-only">{found ? 'found' : 'not found'}</span>
                </li>
              ))}
            </ul>

            <p className="mt-4 flex items-start gap-2 text-sm text-text-muted">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Reading your real numbers isn&apos;t built yet, so nothing from this file is analyzed. Preview the
              dashboard with sample data instead.
            </p>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                className={`${primaryBtn} flex-1`}
                onClick={stop(() => loadSample('/dashboard'))}
              >
                <LayoutDashboard className="size-5" aria-hidden="true" /> Preview the dashboard
              </button>
              <button type="button" className={ghostBtn} onClick={stop(flow.reset)}>
                <RotateCcw className="size-4" aria-hidden="true" /> Different file
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="font-mono text-xs uppercase tracking-wider text-text-muted">
          No account · no login · no upload
        </span>
        <button type="button" className={ghostBtn} onClick={() => loadSample()}>
          Try sample data
        </button>
      </div>
    </div>
  )
}
