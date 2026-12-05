'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Check,
  ChevronRight,
  FileArchive,
  FileUp,
  Lock,
  Minus,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react'
import { INSPECT_STEPS, PROCESS_STEPS, useUploadFlow } from './use-upload-flow'
import { useReport } from '@/components/report/report-provider'
import { buildSampleReport } from '@/lib/sample/sample-report'
import type { ProcessedExport } from '@/lib/process-export'
import { cn } from '@/lib/utils'

const primaryBtn =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-accent px-7 font-semibold text-accent-ink shadow-[0_18px_40px_-20px_var(--accent)] transition hover:brightness-95 active:translate-y-px'
const ghostBtn =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full border border-line px-5 text-sm font-medium transition hover:bg-surface'

function ProgressRing({ value }: { value: number }) {
  const r = 26
  const c = 2 * Math.PI * r
  return (
    <span className="relative grid size-16 shrink-0 place-items-center" role="img" aria-label={`${Math.round(value * 100)} percent`}>
      <svg viewBox="0 0 64 64" className="absolute size-full -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={r} fill="none" stroke="var(--line)" strokeWidth="5" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <span className="font-mono text-sm font-semibold tabular-nums">{Math.round(value * 100)}%</span>
    </span>
  )
}

function StepList({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol className="mt-5 space-y-2.5 text-sm">
      {steps.map((label, i) => {
        const done = i < current
        const active = i === current
        return (
          <li
            key={label}
            className={cn(
              'flex items-center gap-3 transition',
              done || active ? 'text-text' : 'text-text-muted/55',
            )}
          >
            <span
              className={cn(
                'flex size-5 shrink-0 items-center justify-center rounded-full',
                done ? 'bg-accent text-accent-ink' : 'border border-line',
              )}
            >
              {done ? (
                <Check className="size-3" aria-hidden="true" />
              ) : active ? (
                <span className="size-3 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              ) : null}
            </span>
            {label}
          </li>
        )
      })}
    </ol>
  )
}

function Journey({ active }: { active: 1 | 2 | 3 }) {
  const steps = ['Upload', 'Wrapped', 'Dashboard']
  return (
    <ol className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em]">
      {steps.map((label, i) => {
        const step = (i + 1) as 1 | 2 | 3
        const done = step < active
        const current = step === active
        return (
          <li key={label} className="flex items-center gap-1">
            {i > 0 ? <ChevronRight className="size-3 text-text-muted/45" aria-hidden="true" /> : null}
            <span
              className={cn(
                'inline-flex items-center gap-1.5',
                current ? 'text-text' : 'text-text-muted/65',
              )}
            >
              <span
                className={cn(
                  'grid size-4 place-items-center rounded-full text-[9px] font-semibold',
                  current
                    ? 'bg-accent text-accent-ink'
                    : done
                      ? 'bg-text/15 text-text'
                      : 'border border-line text-text-muted',
                )}
              >
                {done ? <Check className="size-2.5" aria-hidden="true" /> : step}
              </span>
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function UploadZone() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const router = useRouter()
  const { setReport } = useReport()
  const flow = useUploadFlow()
  // Called only with a finished report from the current run: store it, then navigate
  const openReport = ({ report, media }: ProcessedExport) => {
    setReport(report, media)
    router.push('/wrapped')
  }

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
  // Only the idle drop zone is itself a button; in other states it contains buttons of its own,
  // and a role="button" element must not contain interactive content
  const zoneIsButton = flow.state === 'idle'
  const progressed = flow.state === 'inspected' || flow.state === 'processing' || flow.state === 'complete'
  const formatCount = (n: number) => new Intl.NumberFormat('en-US').format(n)
  const processStep = flow.progress?.stage === 'extracting' ? 0 : flow.progress?.stage === 'building' ? 1 : PROCESS_STEPS.length

  return (
    <div className="mt-10 max-w-145">
      <div
        role={zoneIsButton ? 'button' : undefined}
        tabIndex={zoneIsButton ? 0 : undefined}
        aria-label={zoneIsButton ? 'Upload Instagram ZIP export' : undefined}
        data-active={dragging}
        onClick={clickable ? choose : undefined}
        onKeyDown={(e) => {
          if (zoneIsButton && (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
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
        className={cn(
          'dropzone group relative overflow-hidden bg-paper/60 p-6 transition sm:p-8',
          clickable && 'cursor-pointer',
        )}
      >
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-accent/10 blur-2xl transition group-hover:bg-accent/20" />
        <span aria-hidden="true" className="pointer-events-none absolute left-3 top-3 size-3 border-l border-t border-text/20" />
        <span aria-hidden="true" className="pointer-events-none absolute right-3 top-3 size-3 border-r border-t border-text/20" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 size-3 border-b border-l border-text/20" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 size-3 border-b border-r border-text/20" />

        <input
          ref={inputRef}
          type="file"
          accept=".zip,application/zip"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            flow.selectFile(e.target.files?.[0])
            // Clear the input so choosing the same file again still fires a change event
            e.target.value = ''
          }}
        />

        {flow.state === 'idle' && (
          <div className="relative flex min-h-62 flex-col items-center justify-center text-center">
            <span className="relative mb-6 inline-flex">
              <span aria-hidden="true" className="absolute -inset-3 rounded-3xl bg-accent/15 blur-xl" />
              <span className="relative flex size-14 items-center justify-center rounded-2xl bg-text text-bg shadow-lg">
                <FileUp className="size-6" aria-hidden="true" />
              </span>
              <span className="absolute -bottom-2 -right-3 rounded-md border border-line bg-paper px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-text-muted">
                zip
              </span>
            </span>
            <p className="font-display text-2xl font-semibold">Drop your Instagram export</p>
            <p className="mt-1.5 text-text-muted">
              or{' '}
              <span className="text-text underline decoration-accent decoration-2 underline-offset-4">
                browse your files
              </span>
            </p>

            <ul className="mt-6 flex flex-wrap justify-center gap-1.5" aria-label="Sections the export can include">
              {['Followers', 'Likes', 'Stories', 'Messages'].map((label) => (
                <li
                  key={label}
                  className="rounded-full border border-line/80 bg-paper/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-text-muted"
                >
                  {label}
                </li>
              ))}
            </ul>

            <p className="mt-5 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-text-muted">
              <Lock className="size-3.5" aria-hidden="true" /> Read in your browser · never uploaded
            </p>
          </div>
        )}

        {flow.state === 'error' && (
          <div className="relative flex min-h-62 flex-col items-center justify-center text-center" role="alert">
            <span className="mb-4 flex size-12 items-center justify-center rounded-full border-2 border-danger text-danger">
              <X aria-hidden="true" />
            </span>
            <p className="max-w-sm text-lg font-semibold text-danger">{flow.error}</p>
            <button type="button" className={`${ghostBtn} mt-6`} onClick={stop(flow.reset)}>
              <RotateCcw className="size-4" aria-hidden="true" /> Try again
            </button>
          </div>
        )}

        {flow.state === 'selected' && flow.file && (
          <div className="relative flex min-h-62 flex-col justify-center">
            <div className="flex items-center gap-4 rounded-2xl border border-line bg-paper p-4">
              <span className="flex size-12 items-center justify-center rounded-xl bg-surface">
                <FileArchive aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{flow.file.name}</p>
                <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-text-muted">
                  {size(flow.file.size)} · ZIP archive
                </p>
              </div>
              <button
                aria-label="Remove selected file"
                className="rounded-full p-2 text-text-muted transition hover:bg-surface hover:text-text"
                onClick={stop(flow.reset)}
              >
                <X className="size-5" />
              </button>
            </div>
            <button type="button" className={`${primaryBtn} mt-4 w-full`} onClick={stop(flow.start)}>
              Analyze my export <ArrowRight className="size-5" aria-hidden="true" />
            </button>
            <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-text-muted">
              <Lock className="mr-1.5 inline size-3" aria-hidden="true" />
              Nothing leaves your device
            </p>
          </div>
        )}

        {flow.state === 'inspecting' && flow.file && (
          <div className="relative flex min-h-62 flex-col justify-center" role="status" aria-live="polite">
            <div className="flex items-center gap-4">
              <ProgressRing value={(flow.step + 1) / INSPECT_STEPS.length} />
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-semibold">Reading your export…</p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-text-muted">{flow.file.name}</p>
                <p className="mt-1 text-xs text-text-muted">Everything happens locally in this tab.</p>
              </div>
            </div>

            <StepList steps={INSPECT_STEPS} current={flow.step} />
            <button type="button" className={`${ghostBtn} mt-6 self-center`} onClick={stop(flow.cancel)}>
              <X className="size-4" aria-hidden="true" /> Cancel
            </button>
          </div>
        )}

        {flow.state === 'inspected' && flow.file && flow.result && (
          <div className="relative flex min-h-62 flex-col justify-center" role="status">
            <div className="flex items-center gap-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink">
                <Check className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-xl font-semibold">Archive read</p>
                <p className="truncate font-mono text-[11px] text-text-muted">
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
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-2.5 py-2',
                    found ? 'border-accent/40 bg-accent/10' : 'border-line text-text-muted',
                  )}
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

            <button type="button" className={`${primaryBtn} mt-4 w-full`} onClick={stop(() => flow.analyze(openReport))}>
              Open my Wrapped <ArrowRight className="size-5" aria-hidden="true" />
            </button>
            <div className="mt-3 text-center">
              <button
                type="button"
                className="text-sm font-medium text-text-muted underline-offset-4 transition hover:text-text hover:underline"
                onClick={stop(flow.reset)}
              >
                Use a different file
              </button>
            </div>
          </div>
        )}

        {(flow.state === 'processing' || flow.state === 'complete') && flow.file && flow.progress && (
          <div className="relative flex min-h-62 flex-col justify-center">
            <div className="flex items-center gap-4">
              <ProgressRing value={flow.progress.percent / 100} />
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-semibold" role="status" aria-live="polite">
                  {flow.state === 'complete' ? 'Your report is ready' : 'Analyzing your export…'}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-text-muted">{flow.file.name}</p>
                <p className="mt-1 text-xs text-text-muted">
                  {flow.state === 'complete'
                    ? 'Opening your Wrapped…'
                    : flow.progress.stage === 'extracting' && flow.progress.total > 0
                      ? `Checked ${formatCount(flow.progress.done)} of ${formatCount(flow.progress.total)} files, locally in this tab.`
                      : 'Everything happens locally in this tab.'}
                </p>
              </div>
            </div>

            <StepList steps={PROCESS_STEPS} current={processStep} />
            {flow.state === 'processing' ? (
              <button type="button" className={`${ghostBtn} mt-6 self-center`} onClick={stop(flow.cancel)}>
                <X className="size-4" aria-hidden="true" /> Cancel
              </button>
            ) : null}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Journey active={progressed ? 2 : 1} />
        {flow.state === 'idle' || flow.state === 'error' ? (
          <button type="button" className={ghostBtn} onClick={() => loadSample()}>
            <Sparkles className="size-4" aria-hidden="true" /> Try sample data
          </button>
        ) : (
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-text-muted">
            <Lock className="mr-1.5 inline size-3" aria-hidden="true" />
            No account · no login
          </span>
        )}
      </div>
    </div>
  )
}
