'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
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
    <section className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">{title}</h3>
          {description ? <p className="mt-1 text-sm text-text-muted">{description}</p> : null}
        </div>
        <p className="font-mono text-sm text-text-muted">{formatNumber(accounts.length)} accounts</p>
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
            className="h-10 w-full rounded-full border border-line bg-bg pl-9 pr-4 text-sm outline-none placeholder:text-text-muted focus:border-accent"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-text-muted">
          <span className="sr-only">Sort {title}</span>
          <select
            value={sort}
            onChange={(event) => updateSort(event.target.value as SortKey)}
            className="h-10 rounded-full border border-line bg-bg px-3 text-sm text-text outline-none focus:border-accent"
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
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">{title} results</caption>
            <thead>
              <tr className="border-b border-line text-text-muted">
                <th scope="col" className="py-2 pr-4 font-medium">Username</th>
                <th scope="col" className="py-2 font-medium">Followed</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((account) => (
                <tr key={account.username} className="border-b border-line/70">
                  <td className="py-2.5 pr-4 font-medium">@{account.username}</td>
                  <td className="py-2.5 text-text-muted">{formatDate(account.followedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-between gap-3 text-sm">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={safePage <= 1}
            className="inline-flex h-9 items-center gap-1 rounded-full border border-line px-3 font-medium disabled:opacity-40"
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
            className="inline-flex h-9 items-center gap-1 rounded-full border border-line px-3 font-medium disabled:opacity-40"
          >
            Next <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </section>
  )
}
