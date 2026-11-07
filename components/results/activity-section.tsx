'use client'

import { useState } from 'react'
import type { Insights } from '@/lib/insights/types'
import { MONTHS, MONTHS_SHORT, fmt, sum } from '@/lib/insights/format'

const metrics = [
  { key: 'likes', label: 'Likes', noun: 'likes' },
  { key: 'storyReplies', label: 'Story replies', noun: 'story replies' },
  { key: 'messages', label: 'Messages', noun: 'messages' },
] as const

export function ActivitySection({ data }: { data: Insights }) {
  const [metric, setMetric] = useState<(typeof metrics)[number]['key']>('likes')
  const values = data.monthly[metric]
  const peak = values.indexOf(Math.max(...values))
  const [picked, setPicked] = useState<number | null>(null)
  const active = picked ?? peak
  const meta = metrics.find(m => m.key === metric)!
  const max = Math.max(...values)

  return (
    <div className="rounded-2xl border border-text bg-paper p-5 sm:p-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-text-muted">{MONTHS[active]}{active === peak ? ' · busiest month' : ''}</p>
          <p className="mt-2 font-display text-6xl font-semibold tabular-nums leading-none sm:text-7xl" aria-live="polite">{fmt(values[active])}</p>
          <p className="mt-2 text-text-muted">{meta.noun} · {fmt(sum(values))} across the year</p>
        </div>
        <div role="group" aria-label="Metric" className="inline-flex self-start rounded-full border border-text/20 p-1">
          {metrics.map(m => (
            <button
              key={m.key}
              aria-pressed={metric === m.key}
              onClick={() => { setMetric(m.key); setPicked(null) }}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${metric === m.key ? 'bg-text text-bg' : 'text-text-muted hover:text-text'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div key={metric} className="mt-10 flex h-56 items-end gap-1.5 border-b border-text sm:h-64 sm:gap-3">
        {values.map((v, i) => (
          <button
            key={i}
            type="button"
            aria-label={`${MONTHS[i]}: ${fmt(v)} ${meta.noun}`}
            aria-pressed={i === active}
            onMouseEnter={() => setPicked(i)}
            onFocus={() => setPicked(i)}
            onClick={() => setPicked(i)}
            className="group flex h-full flex-1 items-end"
          >
            <span
              className={`bar block w-full rounded-t-md transition-colors ${i === active ? 'bg-accent' : 'bg-text/80 group-hover:bg-text'}`}
              style={{ height: `${(v / max) * 100}%`, animationDelay: `${i * 35}ms` }}
            />
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 font-mono text-[10px] uppercase text-text-muted sm:gap-3 sm:text-xs" aria-hidden="true">
        {MONTHS_SHORT.map(m => <span key={m} className="flex-1 text-center">{m.slice(0, 3)}</span>)}
      </div>
    </div>
  )
}
