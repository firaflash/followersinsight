'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Clipboard, Download, Loader2, Share2, X } from 'lucide-react'
import {
  copyShareImage,
  describeOutcome,
  downloadBlob,
  renderShareBlob,
  shareFileName,
  shareShareImage,
  type ShareCardSize,
  type ShareMeta,
  type ShareRenderer,
} from '@/lib/share/share-image'

type Images = Partial<Record<ShareCardSize, Blob>>
type Phase = 'rendering' | 'ready' | 'error'

export interface ShareImageDialogProps {
  open: boolean
  onClose: () => void
  /** Dialog heading, e.g. "Share your stats". */
  title: string
  description: string
  /** Accessible description of the preview image. */
  previewAlt: string
  render: ShareRenderer
  meta: ShareMeta
  /** Square export is offered unless a slide doesn't fit a square. Default true. */
  allowSquare?: boolean
}

/**
 * Preview + export dialog shared by the dashboard summary card and the Wrapped slides. Both
 * images are rendered once when the dialog opens, so the preview is exactly the exported file and
 * Share/Copy run without re-rendering (keeping the click's user activation for navigator.share).
 * The body is mounted only while open, so every opening starts from fresh state and never shows
 * the previous session's (already revoked) preview URL.
 */
export function ShareImageDialog(props: ShareImageDialogProps) {
  return props.open ? <ShareDialogContent {...props} /> : null
}

function ShareDialogContent({
  onClose,
  title,
  description,
  previewAlt,
  render,
  meta,
  allowSquare = true,
}: ShareImageDialogProps) {
  const [phase, setPhase] = useState<Phase>('rendering')
  const [images, setImages] = useState<Images>({})
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  // Render both sizes when the dialog opens (or the user retries)
  useEffect(() => {
    let alive = true
    let url: string | null = null
    setPhase('rendering')
    setImages({})
    setPreviewUrl(null)
    setMessage('')
    ;(async () => {
      try {
        const story = await renderShareBlob(render, 'story')
        if (!alive) return
        url = URL.createObjectURL(story)
        setPreviewUrl(url)
        setImages({ story })
        setPhase('ready')
        if (allowSquare) {
          const square = await renderShareBlob(render, 'square')
          if (alive) setImages((current) => ({ ...current, square }))
        }
      } catch {
        if (alive) setPhase('error')
      }
    })()
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [render, allowSquare, attempt])

  // Focus, Escape and focus trap. Keydowns are stopped here so pages that listen on window
  // (the Wrapped deck's arrow keys / Escape) don't react while the dialog is open.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      event.stopPropagation()
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) return
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      // Return focus to whatever opened the dialog
      previouslyFocused?.focus?.()
    }
  }, [onClose])

  const getImage = useCallback(
    async (size: ShareCardSize) => images[size] ?? (await renderShareBlob(render, size)),
    [images, render],
  )

  const run = useCallback(
    async (action: 'download' | 'copy' | 'share', size: ShareCardSize) => {
      setBusy(true)
      setMessage('')
      try {
        const blob = await getImage(size)
        if (action === 'download') {
          downloadBlob(blob, shareFileName(meta, size))
          setMessage(describeOutcome('download', 'downloaded', size))
        } else {
          const outcome = action === 'copy' ? await copyShareImage(blob, meta, size) : await shareShareImage(blob, meta, size)
          setMessage(describeOutcome(action, outcome, size))
        }
      } catch {
        setMessage('The image could not be created. Please try again.')
      } finally {
        setBusy(false)
      }
    },
    [getImage, meta],
  )

  const disabled = busy || phase !== 'ready'

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
      onClick={(event) => {
        // The portal still bubbles through the React tree; keep clicks away from page handlers
        event.stopPropagation()
        onClose()
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-dialog-title"
        aria-describedby="share-dialog-description"
        className="rise relative my-auto max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-line bg-paper p-5 text-text shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          ref={closeRef}
          type="button"
          aria-label="Close share dialog"
          onClick={onClose}
          className="absolute right-3 top-3 rounded-full p-2 text-text-muted hover:bg-surface hover:text-text"
        >
          <X className="size-5" aria-hidden="true" />
        </button>

        <h2 id="share-dialog-title" className="pr-8 text-lg font-semibold">
          {title}
        </h2>
        <p id="share-dialog-description" className="mt-1 text-sm text-text-muted">
          {description}
        </p>

        <div className="mt-4 flex justify-center">
          <div className="grid aspect-[9/16] h-[min(18rem,36dvh)] place-items-center overflow-hidden rounded-xl border border-line bg-surface">
            {phase === 'ready' && previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- local object URL, nothing to optimize
              <img src={previewUrl} alt={previewAlt} className="size-full object-contain" />
            ) : phase === 'error' ? (
              <div className="flex flex-col items-center gap-3 px-4 text-center text-sm text-text-muted">
                <p>The image could not be created.</p>
                <button
                  type="button"
                  onClick={() => setAttempt((n) => n + 1)}
                  className="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-text hover:bg-paper"
                >
                  Try again
                </button>
              </div>
            ) : (
              <Loader2 className="size-6 animate-spin text-text-muted" aria-label="Creating image" />
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-2">
          <button
            type="button"
            onClick={() => run('download', 'story')}
            disabled={disabled}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-text px-4 font-semibold text-bg transition hover:opacity-90 disabled:opacity-50"
          >
            <Download className="size-4" aria-hidden="true" /> Story image (9:16)
          </button>
          <div className={allowSquare ? 'grid grid-cols-2 gap-2' : 'grid gap-2'}>
            {allowSquare ? (
              <button
                type="button"
                onClick={() => run('download', 'square')}
                disabled={disabled}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-line px-3 text-sm font-medium transition hover:bg-surface disabled:opacity-50"
              >
                <Download className="size-4" aria-hidden="true" /> Square
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => run('copy', 'story')}
              disabled={disabled}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-line px-3 text-sm font-medium transition hover:bg-surface disabled:opacity-50"
            >
              <Clipboard className="size-4" aria-hidden="true" /> Copy
            </button>
          </div>
          <button
            type="button"
            onClick={() => run('share', 'story')}
            disabled={disabled}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-line px-4 font-semibold transition hover:bg-surface disabled:opacity-50"
          >
            <Share2 className="size-4" aria-hidden="true" /> Share…
          </button>
        </div>

        <p className="mt-3 min-h-5 text-center text-sm text-text-muted" aria-live="polite">
          {message}
        </p>
      </div>
    </div>,
    document.body,
  )
}
