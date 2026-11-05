'use client'

import { useRef, useState } from 'react'
import {
  Check,
  FileArchive,
  FileUp,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
  LockKeyhole,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useUploadFlow } from './use-upload-flow'

const steps = ['Checking archive', 'Reading files', 'Calculating insights']

export function UploadZone() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const flow = useUploadFlow()

  const choose = () => inputRef.current?.click()

  const size = (n: number) =>
    n < 1048576
      ? `${Math.max(1, Math.round(n / 1024))} KB`
      : `${(n / 1048576).toFixed(1)} MB`

  return (
    <div className="mt-8 max-w-160">
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload Instagram ZIP export"
        onClick={choose}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') choose()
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
        className={`ig-border relative min-h-72.5 cursor-pointer bg-surface p-6 transition sm:p-8 ${
          dragging ? 'bg-bg' : ''
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".zip,application/zip"
          className="sr-only"
          onChange={(e) => flow.selectFile(e.target.files?.[0])}
        />

        {flow.state === 'idle' && (
          <div className="flex min-h-60 flex-col items-center justify-center text-center">
            <FileUp aria-hidden="true" className="mb-5" />
            <p className="text-xl font-semibold">
              Drop your Instagram ZIP here
            </p>
            <p className="mt-2 text-text-muted">
              or choose the file from your device
            </p>
            <p className="mt-6 flex items-center gap-2 text-sm text-text-muted">
              <LockKeyhole aria-hidden="true" />
              Read in your browser. Never uploaded.
            </p>
          </div>
        )}

        {flow.state === 'error' && (
          <div
            className="flex min-h-60 flex-col items-center justify-center text-center"
            role="alert"
          >
            <X aria-hidden="true" className="mb-5 text-danger" />
            <p className="text-lg font-semibold text-danger">{flow.error}</p>
            <Button
              variant="outline"
              className="mt-6 rounded-full"
              onClick={(e) => {
                e.stopPropagation()
                flow.reset()
              }}
            >
              <RotateCcw data-icon="inline-start" /> Try again
            </Button>
          </div>
        )}

        {flow.state === 'selected' && flow.file && (
          <div className="flex min-h-60 flex-col justify-center">
            <div className="flex items-center gap-4 border border-line bg-bg p-4">
              <FileArchive aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{flow.file.name}</p>
                <p className="mt-1 text-sm text-text-muted">
                  {size(flow.file.size)} · Ready to read
                </p>
              </div>
              <button
                aria-label="Remove selected file"
                className="p-2 text-text-muted hover:text-text"
                onClick={(e) => {
                  e.stopPropagation()
                  flow.reset()
                }}
              >
                <X />
              </button>
            </div>
            <Button
              className="mt-6 h-11 w-full rounded-full bg-btn-bg text-btn-text hover:opacity-85"
              onClick={(e) => {
                e.stopPropagation()
                flow.start()
              }}
            >
              <Sparkles data-icon="inline-start" /> Generate my Wrapped
            </Button>
          </div>
        )}

        {flow.state === 'processing' && (
          <div className="flex min-h-60 flex-col justify-center">
            <div className="flex items-center gap-3">
              <Loader2 className="animate-spin" />
              <div>
                <p className="font-semibold">Making sense of your year</p>
                <p className="text-sm text-text-muted" aria-live="polite">
                  {steps[Math.min(Math.floor(flow.progress / 34), 2)]}…
                </p>
              </div>
              <span className="ml-auto text-sm text-text-muted">
                {flow.progress}%
              </span>
            </div>
            <div className="mt-6 h-1 bg-line">
              <div
                className="h-full bg-text transition-all"
                style={{ width: `${flow.progress}%` }}
              />
            </div>
          </div>
        )}

        {flow.state === 'success' && (
          <div className="flex min-h-60 flex-col items-center justify-center text-center">
            <Check aria-hidden="true" className="mb-5" />
            <p className="text-xl font-semibold">Your year is ready.</p>
            <Button className="mt-6 rounded-full bg-btn-bg text-btn-text">
              <Sparkles data-icon="inline-start" /> View my Wrapped
            </Button>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
        <span>Processed locally. Never uploaded.</span>
        <button
          className="rounded-full border border-line px-4 py-2 text-text hover:bg-surface"
          onClick={flow.start}
        >
          Try with sample data
        </button>
      </div>
    </div>
  )
}