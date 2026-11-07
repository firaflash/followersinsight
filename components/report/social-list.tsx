'use client'

import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import type { Account } from '@/lib/insights/types'
import { formatDate, formatNumber } from '@/lib/insights/format'

const PAGE_SIZE = 25

type SortKey = 'username' | 'followed-newest' | 'followed-oldest'

export function SocialList({
  title,
  description,
  accounts,
  incomplete = false,
}: {
  title: string
  description?: string
  accounts: Account[]
  incomplete?: boolean
}) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('username')
  const [page, setPage] = useState(1)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const base = q ? accounts.filter((a) => a.username.toLowerCase().includes(q)) : accounts
    return [...base].sort((a, b) => {
      if (sort === 'username') return a.username.localeCompare(b.username)
      if (sort === 'followed-newest') return (b.followedAt ?? 0) - (a.followedAt ?? 0)
      return (a.followedAt ?? 0) - (b.followedAt ?? 0)
    })
  }, [accounts, query, sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const updateQuery = (next: string) => {
    setQuery(next)
    setPage(1)
  }
  const updateSort = (next: SortKey) => {
    setSort(next)
    setPage(1)
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">{title}</h3>
          {description ? <p className="mt-1 text-sm text-text-muted">{description}</p> : null}
        </div>
        <p className="rounded-full bg-surface px-3 py-1 font-mono text-xs text-text-muted">{formatNumber(accounts.length)} accounts</p>
      </div>

      {incomplete ? (
        <p className="mt-3 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-text">
          This list may be incomplete because the related follower or following data in the export
          is incomplete.
        </p>
      ) : null}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search {title}</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => updateQuery(event.target.value)}
            placeholder="Search by username"
            className="h-11 w-full rounded-full border border-line bg-bg pl-9 pr-4 text-sm outline-none transition placeholder:text-text-muted focus:border-accent focus:ring-4 focus:ring-accent/15"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-text-muted">
          <span className="sr-only">Sort {title}</span>
          <select
            value={sort}
            onChange={(event) => updateSort(event.target.value as SortKey)}
            className="h-11 rounded-full border border-line bg-bg px-4 text-sm text-text outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/15"
          >
            <option value="username">Username A–Z</option>
            <option value="followed-newest">Followed: newest</option>
            <option value="followed-oldest">Followed: oldest</option>
          </select>
        </label>
      </div>

      <p className="mt-3 text-sm text-text-muted" aria-live="polite">
        {filtered.length === accounts.length
          ? `${formatNumber(accounts.length)} results`
          : `${formatNumber(filtered.length)} of ${formatNumber(accounts.length)} results`}
      </p>

      {rows.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-line p-4 text-center text-sm text-text-muted">
          No accounts match your search.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line/70 rounded-xl border border-line/70 bg-bg/50">
          {rows.map((account) => (
            <li key={account.username}>
              <a
                href={`https://www.instagram.com/${account.username}/`}
                target="_blank"
                rel="noreferrer noopener"
                className="group flex items-center gap-3 px-3 py-2.5 transition hover:bg-surface"
              >
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent/15 font-display text-sm font-semibold uppercase text-accent"
                >
                  {account.username.replace(/[^a-z0-9]/gi, '').slice(0, 2) || '?'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">@{account.username}</span>
                  <span className="block text-xs text-text-muted">
                    {account.followedAt === null ? 'Follow date unavailable' : `Followed ${formatDate(account.followedAt)}`}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-text-muted opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  View <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">@{account.username} on Instagram (opens in a new tab)</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-between gap-3 text-sm">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={safePage <= 1}
            className="inline-flex h-9 items-center gap-1 rounded-full border border-line px-3 font-medium transition hover:bg-surface disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <ChevronLeft className="size-4" aria-hidden="true" /> Previous
          </button>
          <span className="font-mono text-text-muted">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={safePage >= totalPages}
            className="inline-flex h-9 items-center gap-1 rounded-full border border-line px-3 font-medium transition hover:bg-surface disabled:opacity-40 disabled:hover:bg-transparent"
          >
            Next <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </section>
  )
}
