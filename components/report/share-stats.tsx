'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Clipboard, Download, Share2, X } from 'lucide-react'
import type { InsightReport } from '@/lib/insights/types'
import { renderShareCard, type ShareCardSize } from '@/lib/share/render-share-card'

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not create image.'))
    }, 'image/png')
  })
}

export function ShareStats({ report }: { report: InsightReport }) {
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const previewRef = useRef<HTMLCanvasElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const close = useCallback(() => {
    setOpen(false)
    setMessage('')
    // Return focus to the button that opened the dialog
    triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    if (previewRef.current) renderShareCard(previewRef.current, report, 'story')
    closeRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close()
        return
      }
      // Keep keyboard focus inside the modal dialog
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
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, report, close])

  const buildCanvas = useCallback(
    (size: ShareCardSize) => {
      const canvas = document.createElement('canvas')
      renderShareCard(canvas, report, size)
      return canvas
    },
    [report],
  )

  const download = useCallback(
    (size: ShareCardSize) => {
      const canvas = buildCanvas(size)
      const anchor = document.createElement('a')
      anchor.download = `instagram-insight-${size}.png`
      anchor.href = canvas.toDataURL('image/png')
      anchor.click()
      setMessage(size === 'story' ? 'Story image downloaded.' : 'Square image downloaded.')
    },
    [buildCanvas],
  )

  const copy = useCallback(async () => {
    setBusy(true)
    setMessage('')
    try {
      const blob = await canvasToBlob(buildCanvas('story'))
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setMessage('Image copied. Paste it into a story or post.')
    } catch {
      download('story')
      setMessage('Copying was unavailable, so the story image was downloaded instead.')
    } finally {
      setBusy(false)
    }
  }, [buildCanvas, download])

  const share = useCallback(async () => {
    setBusy(true)
    setMessage('')
    try {
      const blob = await canvasToBlob(buildCanvas('story'))
      const file = new File([blob], 'instagram-insight-story.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({
          files: [file],
          title: 'My Instagram insights',
          text: 'My Instagram insights, built privately with Instagram·Insight.',
        })
        setMessage('Shared.')
      } else {
        download('story')
        setMessage('Sharing is not supported here, so the story image was downloaded instead.')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      download('story')
      setMessage('Sharing was unavailable, so the story image was downloaded instead.')
    } finally {
      setBusy(false)
    }
  }, [buildCanvas, download])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 font-semibold text-accent-ink transition hover:brightness-95"
      >
        <Share2 className="size-4" aria-hidden="true" /> Share your stats
      </button>

      {open
        ? createPortal(
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
          onClick={close}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Share your stats"
            className="rise relative my-auto max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-line bg-paper p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              ref={closeRef}
              type="button"
              aria-label="Close share dialog"
              onClick={close}
              className="absolute right-3 top-3 rounded-full p-2 text-text-muted hover:bg-surface hover:text-text"
            >
              <X className="size-5" aria-hidden="true" />
            </button>

            <h2 className="pr-8 text-lg font-semibold">Share your stats</h2>
            <p className="mt-1 text-sm text-text-muted">
              Save a ready-to-post image for your feed or Instagram story.
            </p>

            <div className="mt-4 flex justify-center">
              <canvas
                ref={previewRef}
                role="img"
                className="h-[min(18rem,36dvh)] w-auto rounded-xl border border-line"
                aria-label="Preview of the Instagram story share image"
              />
            </div>

            <div className="mt-5 grid gap-2">
              <button
                type="button"
                onClick={() => download('story')}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-text px-4 font-semibold text-bg transition hover:opacity-90"
              >
                <Download className="size-4" aria-hidden="true" /> Story image (9:16)
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => download('square')}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-line px-3 text-sm font-medium transition hover:bg-surface"
                >
                  <Download className="size-4" aria-hidden="true" /> Square
                </button>
                <button
                  type="button"
                  onClick={copy}
                  disabled={busy}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-line px-3 text-sm font-medium transition hover:bg-surface disabled:opacity-50"
                >
                  <Clipboard className="size-4" aria-hidden="true" /> Copy
                </button>
              </div>
              <button
                type="button"
                onClick={share}
                disabled={busy}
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
        : null}
    </>
  )
}
