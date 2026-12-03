'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, LayoutDashboard, Pause, Play, Share2 } from 'lucide-react'
import type { InsightReport } from '@/lib/insights/types'
import { formatDateRange, formatNumber } from '@/lib/insights/format'
import { cn } from '@/lib/utils'
import { LogoMark } from '@/components/brand/logo'
import { buildStoryCards } from './story-cards'
import { CountUp } from './count-up'
import { usePrefersReducedMotion } from './use-count-up'

const DURATION = 3500

export function StoryViewer({ report }: { report: InsightReport }) {
  const router = useRouter()
  const cards = useMemo(() => buildStoryCards(report), [report])
  const [index, setIndex] = useState(0)
  // Autoplay follows the reduced-motion preference until the user turns it on or off
  const reducedMotion = usePrefersReducedMotion()
  const [autoChoice, setAutoChoice] = useState<boolean | null>(null)
  const auto = autoChoice ?? !reducedMotion
  const [paused, setPaused] = useState(false)
  const [holding, setHolding] = useState(false)
  // Share feedback belongs to the slide it was given on and reads as idle on any other slide
  const [shareResult, setShareResult] = useState<{ index: number; state: 'shared' | 'copied' | 'failed' } | null>(null)
  const shareState = shareResult?.index === index ? shareResult.state : 'idle'
  const stageRef = useRef<HTMLDivElement>(null)
  const gestureRef = useRef<{ x: number; y: number; swiped: boolean } | null>(null)
  const suppressClickRef = useRef(false)
  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const remainingRef = useRef(DURATION)
  const indexRef = useRef(0)

  const total = cards.length
  const card = cards[Math.min(index, total - 1)]
  const isSample = report.meta.source === 'sample'
  const range = formatDateRange(report)
  const held = paused || holding
  const running = auto && !held

  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), [])
  const next = useCallback(() => setIndex((i) => Math.min(total - 1, i + 1)), [total])

  // Reset the slide clock whenever the user (or autoplay) lands on a new slide.
  useEffect(() => {
    if (indexRef.current !== index) {
      indexRef.current = index
      remainingRef.current = DURATION
    }
  }, [index])

  // JS timer advances the deck (CSS only paints the bar), so a missed
  // animationend in a background tab cannot stall the story.
  useEffect(() => {
    if (!auto || held) return
    const started = Date.now()
    const budget = remainingRef.current
    const timer = window.setTimeout(() => {
      remainingRef.current = DURATION
      if (index < total - 1) setIndex((i) => Math.min(total - 1, i + 1))
      else setAutoChoice(false)
    }, budget)
    return () => {
      window.clearTimeout(timer)
      remainingRef.current = Math.max(0, budget - (Date.now() - started))
    }
  }, [auto, held, index, total])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName ?? ''
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        next()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        prev()
      } else if (event.key === ' ' && !/^(BUTTON|A|INPUT|TEXTAREA)$/.test(tag)) {
        event.preventDefault()
        setPaused((value) => !value)
      } else if (event.key === 'Escape') {
        router.push('/dashboard')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [next, prev, router])

  useEffect(() => {
    return () => {
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current)
    }
  }, [])

  const toggleAuto = () => {
    if (!auto) {
      remainingRef.current = DURATION
      setAutoChoice(true)
      setPaused(false)
      return
    }
    setPaused((value) => !value)
  }

  const isControl = (target: EventTarget | null) =>
    target instanceof Element && Boolean(target.closest('button, a, [data-no-nav]'))

  const onStageClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (isControl(event.target)) return
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    if (window.getSelection()?.toString()) return
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect) return
    if (event.clientX - rect.left < rect.width * 0.34) prev()
    else next()
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (isControl(event.target)) return
    gestureRef.current = { x: event.clientX, y: event.clientY, swiped: false }
    setHolding(true)
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    setHolding(false)
    const gesture = gestureRef.current
    gestureRef.current = null
    if (!gesture) return
    const dx = event.clientX - gesture.x
    const dy = event.clientY - gesture.y
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
      suppressClickRef.current = true
      if (dx < 0) next()
      else prev()
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 400)
    } else if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
      // A drag or scroll gesture should not count as a tap.
      suppressClickRef.current = true
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 400)
    }
  }

  const cancelGesture = () => {
    gestureRef.current = null
    setHolding(false)
  }

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      try {
        const area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const ok = document.execCommand('copy')
        area.remove()
        return ok
      } catch {
        return false
      }
    }
  }

  const shareCurrent = async () => {
    if (shareTimerRef.current) clearTimeout(shareTimerRef.current)
    setPaused(true)

    const headline =
      card.figure !== undefined
        ? `${formatNumber(card.figure)} ${card.caption ?? card.eyebrow.toLowerCase()}`
        : card.title ?? card.eyebrow
    const text = `${headline} — ${card.eyebrow}, ${range}${isSample ? ' (sample data)' : ''}`
    const url = typeof window !== 'undefined' ? window.location.origin : undefined
    const payload = url ? `${text}\n${url}` : text

    if (navigator.share) {
      try {
        await navigator.share({ title: headline, text, url })
        setShareResult({ index, state: 'shared' })
        shareTimerRef.current = setTimeout(() => setShareResult(null), 2200)
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }

    setShareResult({ index, state: (await copyText(payload)) ? 'copied' : 'failed' })
    shareTimerRef.current = setTimeout(() => setShareResult(null), 2600)
  }

  return (
    <div className="wrapped-stage fixed inset-0 flex items-center justify-center overflow-hidden">
      <div
        ref={stageRef}
        onClick={onStageClick}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={cancelGesture}
        onPointerLeave={cancelGesture}
        className="relative h-full w-full max-w-[440px] touch-pan-y overflow-hidden bg-bg select-none sm:h-[min(880px,calc(100dvh-2.5rem))] sm:rounded-[30px] sm:shadow-[0_50px_130px_-45px_#000]"
      >
        {/* Tone canvas */}
        <div
          key={`tone-${card.id}`}
          aria-hidden="true"
          data-tone={card.tone ?? 'ember'}
          className="wrapped-slide wrapped-in absolute inset-0 overflow-hidden"
        >
          <span className="wrapped-ghost pointer-events-none absolute -bottom-6 -right-2 select-none text-[11rem] sm:-bottom-10 sm:text-[14rem]">
            {String(index + 1).padStart(2, '0')}
          </span>
          <span className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/35 to-transparent" />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/35 to-transparent" />
        </div>

        <div className="relative z-10 flex h-full flex-col">
          {/* Progress + chrome */}
          <header className="shrink-0 px-3 pt-3">
            <nav aria-label="Story slides" className="flex gap-1">
              {cards.map((item, i) => {
                const past = i < index
                const current = i === index
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`Go to slide ${i + 1}: ${item.eyebrow}`}
                    aria-current={current ? 'step' : undefined}
                    className="group relative h-[2px] flex-1 cursor-pointer rounded-full bg-text/20 after:absolute after:-inset-y-3 after:inset-x-0 after:content-['']"
                  >
                    {past ? (
                      <span className="absolute inset-y-0 left-0 w-full rounded-full bg-text/70" />
                    ) : current ? (
                      auto ? (
                        <span
                          key={index}
                          className="wrapped-timer absolute inset-y-0 left-0 rounded-full bg-text"
                          style={
                            {
                              '--wrapped-duration': `${DURATION}ms`,
                              animationPlayState: held ? 'paused' : 'running',
                            } as CSSProperties
                          }
                        />
                      ) : (
                        <span className="absolute inset-y-0 left-0 w-full rounded-full bg-text/80" />
                      )
                    ) : null}
                  </button>
                )
              })}
            </nav>

            <div className="mt-2 flex items-center gap-2">
              <Link
                href="/"
                aria-label="Instagram-Insight home"
                className="flex min-w-0 items-center gap-2 rounded-full py-1 pr-2"
              >
                <LogoMark className="size-7 shrink-0 rounded-full" />
                <span className="truncate text-sm font-medium">
                  {report.meta.ownerHandle ? `@${report.meta.ownerHandle}` : 'Your Wrapped'}
                </span>
              </Link>
              {isSample ? (
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[9px] uppercase tracking-[0.14em] text-text/70">
                  <span className="size-1 rounded-full bg-accent" aria-hidden="true" />
                  sample
                </span>
              ) : null}

              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleAuto}
                  aria-label={running ? 'Pause' : 'Play'}
                  className="grid size-8 place-items-center rounded-full bg-black/20 text-text backdrop-blur-sm transition hover:bg-black/35 active:scale-95"
                >
                  {running ? (
                    <Pause className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="size-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/dashboard')}
                  aria-label="Open dashboard"
                  className="grid size-8 place-items-center rounded-full bg-black/20 text-text backdrop-blur-sm transition hover:bg-black/35 active:scale-95"
                >
                  <LayoutDashboard className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </header>

          {/* Slide content */}
          <div
            key={card.id}
            className="stagger hide-scrollbar relative flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto px-6 pb-4 pt-4 text-center"
          >
            {card.figure !== undefined ? (
              <p className="font-display text-[clamp(3.5rem,19vw,6rem)] font-semibold leading-[0.82] tracking-tight tabular-nums">
                <CountUp value={card.figure} />
              </p>
            ) : (
              <h2
                className={cn(
                  'break-words font-semibold',
                  card.emphasis === 'display'
                    ? 'text-[clamp(2.1rem,10vw,3.4rem)] leading-[0.94] tracking-tight'
                    : 'max-w-md text-[clamp(1.8rem,8vw,2.7rem)] leading-[1.04] tracking-tight',
                )}
              >
                {card.title}
              </h2>
            )}

            {card.caption ? (
              <p className="max-w-sm text-balance text-sm leading-6 text-text-muted sm:text-base">
                {card.caption}
              </p>
            ) : null}

            <div className="w-full max-w-sm pt-1">{card.body}</div>

            {card.action ? (
              <Link
                href={card.action.href}
                className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-accent px-6 font-semibold text-accent-ink shadow-[0_18px_40px_-18px_var(--accent)] transition hover:brightness-95 active:translate-y-px"
              >
                {card.action.label}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
          </div>

          {/* Share */}
          <div className="relative flex shrink-0 items-center justify-center px-6 pb-5 pt-1">
            <button
              type="button"
              onClick={shareCurrent}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-text px-5 font-semibold text-bg transition hover:opacity-90 active:scale-[0.98]"
            >
              {shareState === 'shared' || shareState === 'copied' ? (
                <Check className="size-4" aria-hidden="true" />
              ) : (
                <Share2 className="size-4" aria-hidden="true" />
              )}
              {shareState === 'copied'
                ? 'Copied'
                : shareState === 'shared'
                  ? 'Shared'
                  : shareState === 'failed'
                    ? 'Copy failed'
                    : 'Share stat'}
            </button>
          </div>

          <p className="sr-only" aria-live="polite">
            Slide {index + 1} of {total}: {card.eyebrow}. {card.title ?? card.caption}
          </p>
        </div>
      </div>
    </div>
  )
}
