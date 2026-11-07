'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronRight, LayoutDashboard } from 'lucide-react'
import type { InsightReport } from '@/lib/insights/types'
import { buildStoryCards } from './story-cards'
import { cn } from '@/lib/utils'

export function StoryViewer({ report }: { report: InsightReport }) {
  const router = useRouter()
  const viewerRef = useRef<HTMLDivElement>(null)
  const cards = useMemo(() => buildStoryCards(report), [report])
  const [index, setIndex] = useState(0)

  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), [])
  const next = useCallback(() => setIndex((i) => Math.min(cards.length - 1, i + 1)), [cards.length])

  useEffect(() => {
    viewerRef.current?.focus()
  }, [])

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      prev()
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      next()
    }
  }

  const card = cards[index]

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-bg">
      <div className="relative z-30 flex items-center gap-4 px-4 pt-4 sm:px-6 sm:pt-5">
        <div
          className="flex flex-1 gap-1"
          role="progressbar"
          aria-label={`Story card ${index + 1} of ${cards.length}`}
          aria-valuemin={1}
          aria-valuemax={cards.length}
          aria-valuenow={index + 1}
        >
          {cards.map((item, i) => (
            <span
              key={item.id}
              className={cn(
                'h-1 flex-1 rounded-full transition-colors',
                i <= index ? 'bg-text' : 'bg-line',
              )}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => router.push('/dashboard')}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-sm font-medium text-text-muted transition hover:bg-surface hover:text-text"
        >
          <LayoutDashboard className="size-4" aria-hidden="true" /> Dashboard
        </button>
      </div>

      <button
        type="button"
        tabIndex={-1}
        aria-label="Previous card"
        onClick={prev}
        disabled={index === 0}
        className="absolute inset-y-0 left-0 z-20 w-1/2 cursor-pointer border-0 bg-transparent p-0 disabled:cursor-default"
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Next card"
        onClick={next}
        disabled={index === cards.length - 1}
        className="absolute inset-y-0 right-0 z-20 w-1/2 cursor-pointer border-0 bg-transparent p-0 disabled:cursor-default"
      />

      <div className="relative flex flex-1 items-center justify-center px-5 pb-16 sm:px-8">
        <div
          ref={viewerRef}
          tabIndex={0}
          onKeyDown={onKeyDown}
          aria-label="Wrapped story. Use the left and right arrow keys to move between cards."
          className="w-full max-w-2xl focus:outline-none"
        >
          {card ? (
            <article key={card.id} aria-live="polite" className="text-center">
              <div className="rise">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">{card.eyebrow}</p>
                <h2 className="mx-auto mt-3 max-w-xl text-4xl font-semibold leading-[1.05] sm:text-5xl">
                  {card.title}
                </h2>
                <div className="mx-auto mt-6 max-w-lg">{card.body}</div>
              </div>
              {card.action ? (
                <div className="relative z-30 mt-8">
                  <Link
                    href={card.action.href}
                    className="inline-flex h-12 items-center gap-2 rounded-full bg-accent px-7 font-semibold text-accent-ink transition hover:brightness-95"
                  >
                    {card.action.label} <ChevronRight className="size-5" aria-hidden="true" />
                  </Link>
                </div>
              ) : null}
            </article>
          ) : null}
        </div>
      </div>
    </div>
  )
}
