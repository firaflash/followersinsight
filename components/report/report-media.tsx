'use client'

// Profile photo and own-story UI for the dashboard. Images come from the ReportMedia handle as
// Blobs; this file turns them into object URLs only while an <img> needs them and revokes them on
// unmount / when they scroll out of view, so decoded images and Blob memory don't pile up.

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Clapperboard, ImageOff, Images, X } from 'lucide-react'
import type { ReportMedia, StoryMediaItem } from '@/lib/media/report-media'
import { isAbortError } from '@/lib/export/inspect-zip'
import { formatDate, formatNumber, monthYearLabel } from '@/lib/insights/format'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 24

/** An object URL for `blob`, revoked when the blob changes or the component unmounts. */
export function useObjectUrl(blob: Blob | null): string | null {
  const [entry, setEntry] = useState<{ blob: Blob; url: string } | null>(null)
  useEffect(() => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    setEntry({ blob, url })
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return blob && entry?.blob === blob ? entry.url : null
}

/** True while the element is within `rootMargin` of the viewport. */
function useInView<T extends Element>(ref: RefObject<T | null>, rootMargin = '300px'): boolean {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, rootMargin])
  return inView
}

type StoryImageState = { readonly status: 'loading' } | { readonly status: 'ready'; readonly url: string } | { readonly status: 'error' }

/**
 * Loads one story image while `enabled`. Only the object URL string is kept in state; the read is
 * cancelled and the URL revoked when disabled, unmounted or switched to another story.
 */
export function useStoryImage(media: ReportMedia | null, id: string | null, enabled: boolean): StoryImageState | null {
  const [state, setState] = useState<{ id: string; value: StoryImageState } | null>(null)
  useEffect(() => {
    if (!media || !id || !enabled) return
    const controller = new AbortController()
    let alive = true
    let url: string | null = null
    setState({ id, value: { status: 'loading' } })
    media.loadStory(id, controller.signal).then(
      (blob) => {
        if (!alive) return
        url = URL.createObjectURL(blob)
        setState({ id, value: { status: 'ready', url } })
      },
      (error) => {
        if (alive && !isAbortError(error)) setState({ id, value: { status: 'error' } })
      },
    )
    return () => {
      alive = false
      controller.abort()
      if (url) URL.revokeObjectURL(url)
      setState(null)
    }
  }, [media, id, enabled])
  return state?.id === id ? state.value : null
}

const describeStory = (item: StoryMediaItem) =>
  item.takenAt !== null ? formatDate(item.takenAt) : item.month ? monthYearLabel(item.month) : 'Undated'

// ---------- profile photo ----------

export function ProfileAvatar({
  media,
  handle,
  className,
}: {
  media: ReportMedia | null
  handle: string | null
  className?: string
}) {
  const url = useObjectUrl(media?.profilePhoto ?? null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const initials = (handle ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '?'
  const showImage = url !== null && failedUrl !== url

  return (
    <span
      className={cn(
        'relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-paper bg-accent text-accent-ink shadow-[0_0_0_2px_var(--accent)] sm:size-[4.5rem]',
        className,
      )}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL, nothing to optimize
        <img
          src={url}
          alt={handle ? `Profile photo of @${handle}` : 'Your Instagram profile photo'}
          className="size-full object-cover"
          decoding="async"
          // A file that passed the signature check can still fail to decode: fall back to initials
          onError={() => setFailedUrl(url)}
        />
      ) : (
        <span className="font-display text-xl font-semibold" aria-hidden="true">
          {initials}
        </span>
      )}
    </span>
  )
}

// ---------- header preview of the latest stories ----------

function MiniStory({ media, item }: { media: ReportMedia; item: StoryMediaItem }) {
  const image = useStoryImage(media, item.id, true)
  return (
    <span className="block aspect-[9/16] w-9 overflow-hidden rounded-md border border-line bg-surface sm:w-10">
      {image?.status === 'ready' ? (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL
        <img src={image.url} alt="" className="size-full object-cover" decoding="async" />
      ) : null}
    </span>
  )
}

/** The latest few stories beside the profile photo, linking to the Content section. */
export function StoriesPreview({ media }: { media: ReportMedia | null }) {
  const items = media?.stories.items ?? []
  if (!media || items.length === 0) return null
  const shown = items.slice(0, 3)
  return (
    <a
      href="#content"
      className="group inline-flex items-center gap-1.5 rounded-xl p-1 transition hover:bg-surface"
      aria-label={`View your ${formatNumber(items.length)} ${items.length === 1 ? 'story' : 'stories'} in the Content section`}
    >
      {shown.map((item) => (
        <MiniStory key={item.id} media={media} item={item} />
      ))}
      {items.length > shown.length ? (
        <span className="px-1 font-mono text-xs text-text-muted group-hover:text-text">+{formatNumber(items.length - shown.length)}</span>
      ) : null}
    </a>
  )
}

// ---------- Content section gallery ----------

function StoryThumb({
  media,
  item,
  index,
  onOpen,
}: {
  media: ReportMedia
  item: StoryMediaItem
  index: number
  onOpen: (index: number) => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const inView = useInView(ref)
  const image = useStoryImage(media, item.id, inView)
  const label = `Open story from ${describeStory(item)}`

  return (
    <button
      ref={ref}
      type="button"
      onClick={() => onOpen(index)}
      aria-label={label}
      className="group relative block aspect-[9/16] w-full overflow-hidden rounded-xl border border-line bg-surface transition hover:border-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {image?.status === 'ready' ? (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL
        <img src={image.url} alt="" className="size-full object-cover transition group-hover:scale-[1.02]" decoding="async" />
      ) : image?.status === 'error' ? (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-2 text-center text-[11px] text-text-muted">
          <ImageOff className="size-5" aria-hidden="true" />
          Can&apos;t preview
        </span>
      ) : (
        <span className="absolute inset-0 animate-pulse bg-line/40" aria-hidden="true" />
      )}
      {item.takenAt !== null ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/60 to-transparent px-2 pb-1.5 pt-6 text-left font-mono text-[10px] text-white/90">
          {formatDate(item.takenAt)}
        </span>
      ) : null}
    </button>
  )
}

function groupByMonth(items: readonly StoryMediaItem[]): Array<{ month: string | null; items: Array<{ item: StoryMediaItem; index: number }> }> {
  const groups: Array<{ month: string | null; items: Array<{ item: StoryMediaItem; index: number }> }> = []
  items.forEach((item, index) => {
    const last = groups.at(-1)
    if (last && last.month === item.month) last.items.push({ item, index })
    else groups.push({ month: item.month, items: [{ item, index }] })
  })
  return groups
}

export function StoryGallery({ media, isSample }: { media: ReportMedia | null; isSample: boolean }) {
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const items = useMemo(() => media?.stories.items ?? [], [media])
  const groups = useMemo(() => groupByMonth(items.slice(0, visible)), [items, visible])
  const close = useCallback(() => setOpenIndex(null), [])

  if (!media || isSample) {
    return (
      <GalleryEmpty
        title="No story media in this report"
        detail={
          isSample
            ? 'The sample report has no photos. When you analyze your own export, the stories you posted appear here.'
            : 'Story media is read from your export when you analyze it.'
        }
      />
    )
  }
  if (media.status === 'failed') {
    return <GalleryEmpty title="Story media couldn't be read" detail="Your statistics are unaffected. Try downloading the export again." />
  }

  const { stories } = media
  const notes: string[] = []
  if (stories.videos > 0)
    notes.push(`${formatNumber(stories.videos)} story ${stories.videos === 1 ? 'video isn’t' : 'videos aren’t'} shown — only photos (JPEG, PNG) can be previewed for now.`)
  if (stories.unsupported > 0) notes.push(`${formatNumber(stories.unsupported)} story file(s) are in a format that can’t be previewed.`)
  if (stories.missing > 0) notes.push(`${formatNumber(stories.missing)} listed story file(s) weren’t included in the export.`)
  if (stories.invalid > 0) notes.push(`${formatNumber(stories.invalid)} story file(s) were unreadable or had unsafe names and were skipped.`)
  if (stories.truncated > 0) notes.push(`Only the newest ${formatNumber(items.length)} stories are shown.`)

  if (items.length === 0) {
    return (
      <GalleryEmpty
        title="No story photos in this export"
        detail={
          stories.listed
            ? 'Your export lists no story photos that can be shown here.'
            : 'Stories you posted appear here when your export includes the media/stories folder.'
        }
        notes={notes}
      />
    )
  }

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.month ?? 'undated'} aria-label={group.month ? monthYearLabel(group.month) : 'Undated stories'}>
          <h4 className="mb-3 font-mono text-xs uppercase tracking-[0.18em] text-text-muted">
            {group.month ? monthYearLabel(group.month) : 'Undated'}
            <span className="ml-2 text-text-muted/70">{formatNumber(group.items.length)}</span>
          </h4>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-5 xl:grid-cols-6">
            {group.items.map(({ item, index }) => (
              <li key={item.id}>
                <StoryThumb media={media} item={item} index={index} onOpen={setOpenIndex} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {visible < items.length ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisible((n) => n + PAGE_SIZE)}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-medium transition hover:bg-surface"
          >
            Show more <span className="font-mono text-xs text-text-muted">{formatNumber(items.length - visible)} left</span>
          </button>
        </div>
      ) : null}

      {notes.length > 0 ? (
        <ul className="space-y-1 text-xs text-text-muted">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}

      {openIndex !== null ? (
        <StoryLightbox media={media} items={items} index={openIndex} onIndex={setOpenIndex} onClose={close} />
      ) : null}
    </div>
  )
}

function GalleryEmpty({ title, detail, notes = [] }: { title: string; detail: string; notes?: string[] }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-2xl bg-surface text-text-muted">
        {notes.some((note) => note.includes('video')) ? (
          <Clapperboard className="size-5" aria-hidden="true" />
        ) : (
          <Images className="size-5" aria-hidden="true" />
        )}
      </span>
      <p className="font-semibold">{title}</p>
      <p className="max-w-md text-sm text-text-muted">{detail}</p>
      {notes.map((note) => (
        <p key={note} className="max-w-md text-xs text-text-muted">
          {note}
        </p>
      ))}
    </div>
  )
}

function StoryLightbox({
  media,
  items,
  index,
  onIndex,
  onClose,
}: {
  media: ReportMedia
  items: readonly StoryMediaItem[]
  index: number
  onIndex: (index: number) => void
  onClose: () => void
}) {
  const item = items[index]
  const image = useStoryImage(media, item?.id ?? null, true)
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const hasPrev = index > 0
  const hasNext = index < items.length - 1

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      previouslyFocused?.focus?.()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      else if (event.key === 'ArrowLeft' && hasPrev) onIndex(index - 1)
      else if (event.key === 'ArrowRight' && hasNext) onIndex(index + 1)
      else if (event.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (!first || !last) return
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [index, hasPrev, hasNext, onIndex, onClose])

  if (!item) return null
  const label = describeStory(item)

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Story from ${label}, ${index + 1} of ${items.length}`}
        className="relative flex h-full max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col items-center justify-center gap-3"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex w-full items-center justify-between gap-3 text-white">
          <p className="font-mono text-xs">
            {label} <span className="text-white/60">· {index + 1} / {items.length}</span>
          </p>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close story"
            className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="relative grid min-h-0 w-full flex-1 place-items-center">
          {image?.status === 'ready' ? (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL
            <img
              src={image.url}
              alt={`Story you posted on ${label}`}
              className="max-h-full max-w-full rounded-2xl object-contain"
              decoding="async"
            />
          ) : image?.status === 'error' ? (
            <p className="flex flex-col items-center gap-2 text-sm text-white/80">
              <ImageOff className="size-6" aria-hidden="true" /> This story image can&apos;t be previewed.
            </p>
          ) : (
            <span className="size-8 animate-spin rounded-full border-2 border-white/70 border-t-transparent" aria-label="Loading story" />
          )}

          <button
            type="button"
            onClick={() => onIndex(index - 1)}
            disabled={!hasPrev}
            aria-label="Previous story"
            className="absolute left-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white transition hover:bg-black/65 disabled:opacity-0"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onIndex(index + 1)}
            disabled={!hasNext}
            aria-label="Next story"
            className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white transition hover:bg-black/65 disabled:opacity-0"
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
