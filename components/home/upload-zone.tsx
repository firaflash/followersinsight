'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { ArrowRight, Check, FileArchive, FileUp, Loader2, Lock, RotateCcw, X } from 'lucide-react'
import { useUploadFlow } from './use-upload-flow'

const steps = ['Checking archive', 'Reading files', 'Calculating insights']

const primaryBtn =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-accent px-7 font-semibold text-accent-ink transition hover:brightness-95 active:translate-y-px'
const ghostBtn =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full border border-text/20 px-5 text-sm font-medium transition hover:bg-surface'

export function UploadZone() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const flow = useUploadFlow()

  const choose = () => inputRef.current?.click()
  const size = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`)
  const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn() }

  return (
    <div className="mt-10 max-w-[560px]">
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload Instagram ZIP export"
        data-active={dragging}
        onClick={choose}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose() } }}
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); flow.selectFile(e.dataTransfer.files[0]) }}
        className="dropzone cursor-pointer bg-paper/60 p-6 transition sm:p-8"
      >
        <input ref={inputRef} type="file" accept=".zip,application/zip" className="sr-only" onChange={e => flow.selectFile(e.target.files?.[0])} />

        {flow.state === 'idle' && (
          <div className="flex min-h-[220px] flex-col items-center justify-center text-center">
            <span className="mb-5 flex size-14 items-center justify-center rounded-full bg-text text-bg">
              <FileUp className="size-6" aria-hidden="true" />
            </span>
            <p className="font-display text-2xl font-semibold">Drop your Instagram ZIP</p>
            <p className="mt-1.5 text-text-muted">or <span className="text-text underline decoration-accent decoration-2 underline-offset-4">browse your files</span></p>
            <p className="mt-6 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-text-muted">
              <Lock className="size-3.5" aria-hidden="true" /> Read in your browser · never uploaded
            </p>
          </div>
        )}

        {flow.state === 'error' && (
          <div className="flex min-h-[220px] flex-col items-center justify-center text-center" role="alert">
            <span className="mb-4 flex size-12 items-center justify-center rounded-full border-2 border-danger text-danger"><X aria-hidden="true" /></span>
            <p className="text-lg font-semibold text-danger">{flow.error}</p>
            <button type="button" className={`${ghostBtn} mt-6`} onClick={stop(flow.reset)}>
              <RotateCcw className="size-4" aria-hidden="true" /> Try again
            </button>
          </div>
        )}

        {flow.state === 'selected' && flow.file && (
          <div className="flex min-h-[220px] flex-col justify-center">
            <div className="flex items-center gap-4 rounded-xl border border-line bg-paper p-4">
              <span className="flex size-11 items-center justify-center rounded-lg bg-surface"><FileArchive aria-hidden="true" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{flow.file.name}</p>
                <p className="mt-0.5 font-mono text-xs text-text-muted">{size(flow.file.size)} · ready</p>
              </div>
              <button aria-label="Remove selected file" className="rounded-full p-2 text-text-muted hover:bg-surface hover:text-text" onClick={stop(flow.reset)}>
                <X className="size-5" />
              </button>
            </div>
            <button type="button" className={`${primaryBtn} mt-5 w-full`} onClick={stop(flow.start)}>
              Generate my Wrapped <ArrowRight className="size-5" aria-hidden="true" />
            </button>
          </div>
        )}

        {flow.state === 'processing' && (
          <div className="flex min-h-[220px] flex-col justify-center">
            <div className="flex items-center gap-3">
              <Loader2 className="animate-spin text-accent" aria-hidden="true" />
              <div>
                <p className="font-display text-lg font-semibold">Making sense of your year</p>
                <p className="text-sm text-text-muted" aria-live="polite">{steps[Math.min(Math.floor(flow.progress / 34), 2)]}…</p>
              </div>
              <span className="ml-auto font-mono text-sm">{flow.progress}%</span>
            </div>
            <div className="mt-6 h-2 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${flow.progress}%` }} />
            </div>
          </div>
        )}

        {flow.state === 'success' && (
          <div className="flex min-h-[220px] flex-col items-center justify-center text-center">
            <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink"><Check className="size-6" aria-hidden="true" /></span>
            <p className="font-display text-2xl font-semibold">Your year is ready.</p>
            <Link href="/results" className={`${primaryBtn} mt-6`} onClick={e => e.stopPropagation()}>
              View my Wrapped <ArrowRight className="size-5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="font-mono text-xs uppercase tracking-wider text-text-muted">No account · no login · no upload</span>
        <Link href="/results" className={ghostBtn}>Try with sample data</Link>
      </div>
    </div>
  )
}
