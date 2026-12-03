'use client'

import { useMemo, useState } from 'react'
import { ArrowUpRight, Download, Search } from 'lucide-react'
import type { Insights } from '@/lib/insights/types'
import { fmt } from '@/lib/insights/format'

type Tab = 'notFollowingBack' | 'youDontFollowBack'
const PAGE = 12

function Venn({ data }: { data: Insights }) {
  return (
    <figure className="rounded-2xl border border-line bg-paper p-5 sm:p-7">
      <svg viewBox="0 0 440 250" className="w-full" role="img" aria-label={`${fmt(data.mutuals)} mutual follows out of ${fmt(data.following)} following and ${fmt(data.followers)} followers`}>
        <defs>
          <clipPath id="venn-clip"><circle cx="150" cy="125" r="80" /></clipPath>
        </defs>
        <circle cx="150" cy="125" r="80" fill="var(--text)" fillOpacity=".12" stroke="var(--text)" strokeWidth="1.5" />
        <circle cx="272" cy="125" r="116" fill="var(--text)" fillOpacity=".05" stroke="var(--text)" strokeWidth="1.5" strokeDasharray="4 5" />
        <circle cx="272" cy="125" r="116" fill="var(--accent)" clipPath="url(#venn-clip)" />
        <text x="205" y="124" textAnchor="middle" fontSize="30" fontWeight="700" fill="var(--accent-ink)" style={{ fontFamily: 'var(--font-display)' }}>{fmt(data.mutuals)}</text>
        <text x="205" y="146" textAnchor="middle" fontSize="11" letterSpacing="1.5" fill="var(--accent-ink)" style={{ fontFamily: 'var(--font-mono)' }}>MUTUAL</text>
      </svg>
      <figcaption className="mt-4 grid gap-2 border-t border-dashed border-text/30 pt-4 font-mono text-xs sm:grid-cols-3">
        <span className="flex items-center gap-2"><i className="size-3 rounded-full border border-text bg-text/15" />Following · {fmt(data.following)}</span>
        <span className="flex items-center gap-2"><i className="size-3 rounded-full border border-dashed border-text" />Followers · {fmt(data.followers)}</span>
        <span className="flex items-center gap-2"><i className="size-3 rounded-full bg-accent" />Mutual · {fmt(data.mutuals)}</span>
      </figcaption>
    </figure>
  )
}

export function CircleSection({ data }: { data: Insights }) {
  const [tab, setTab] = useState<Tab>('notFollowingBack')
  const [query, setQuery] = useState('')
  const [visible, setVisible] = useState(PAGE)

  const tabs: { key: Tab; label: string; hint: string }[] = [
    { key: 'notFollowingBack', label: "Don't follow you back", hint: 'You follow them. They do not follow you.' },
    { key: 'youDontFollowBack', label: "You don't follow back", hint: 'They follow you. You do not follow them.' },
  ]
  const current = tabs.find(t => t.key === tab)!
  const all = data[tab]
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@/, '')
    return q ? all.filter(p => p.username.toLowerCase().includes(q)) : all
  }, [all, query])

  const switchTab = (key: Tab) => { setTab(key); setVisible(PAGE); setQuery('') }

  const download = () => {
    const csv = ['username,profile', ...filtered.map(p => `${p.username},https://www.instagram.com/${p.username}/`)].join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${tab}.csv`
    a.click()
    // Revoking synchronously can cancel the download in some browsers; give it a moment first
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[.9fr_1.1fr]">
      <Venn data={data} />

      <div className="flex flex-col rounded-2xl border border-text bg-paper">
        <div role="tablist" aria-label="Follower lists" className="grid grid-cols-2 border-b border-line">
          {tabs.map(t => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => switchTab(t.key)}
              className={`px-4 py-4 text-left transition first:rounded-tl-2xl last:rounded-tr-2xl ${tab === t.key ? 'bg-text text-bg' : 'hover:bg-surface'}`}
            >
              <span className="block text-sm font-semibold">{t.label}</span>
              <span className={`mt-0.5 block font-mono text-xs ${tab === t.key ? 'text-bg/70' : 'text-text-muted'}`}>{fmt(data[t.key].length)}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 border-b border-line p-3">
          <label className="relative flex-1">
            <span className="sr-only">Search usernames</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
            <input
              value={query}
              onChange={e => { setQuery(e.target.value); setVisible(PAGE) }}
              placeholder="Search username"
              className="h-10 w-full rounded-full border border-line bg-bg pl-9 pr-4 text-sm outline-none placeholder:text-text-muted focus:border-text"
            />
          </label>
          <button onClick={download} className="inline-flex h-10 items-center gap-2 rounded-full border border-text/20 px-4 text-sm font-medium transition hover:bg-surface" title="Download this list as CSV">
            <Download className="size-4" aria-hidden="true" /> CSV
          </button>
        </div>

        <p className="px-4 pt-3 text-sm text-text-muted">{current.hint}</p>

        <ul role="tabpanel" className="min-h-[300px] flex-1 divide-y divide-line px-2 py-2">
          {filtered.slice(0, visible).map(p => (
            <li key={p.username}>
              <a
                href={`https://www.instagram.com/${p.username}/`}
                target="_blank"
                rel="noreferrer noopener"
                className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-surface"
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-surface font-display text-sm font-semibold uppercase group-hover:bg-bg">{p.username[0]}</span>
                <span className="flex-1 truncate font-medium">@{p.username}</span>
                <ArrowUpRight className="size-4 text-text-muted opacity-0 transition group-hover:opacity-100" aria-hidden="true" />
              </a>
            </li>
          ))}
          {filtered.length === 0 && <li className="px-2 py-10 text-center text-text-muted">No one matches &ldquo;{query}&rdquo;.</li>}
        </ul>

        <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
          <span className="font-mono text-xs text-text-muted">Showing {Math.min(visible, filtered.length)} of {fmt(filtered.length)}</span>
          {visible < filtered.length && (
            <button onClick={() => setVisible(v => v + 24)} className="font-medium underline decoration-accent decoration-2 underline-offset-4">Show more</button>
          )}
        </div>
      </div>
    </div>
  )
}
