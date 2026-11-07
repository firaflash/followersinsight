import { Bookmark } from 'lucide-react'
import type { Insights } from '@/lib/insights/types'
import { fmt } from '@/lib/insights/format'

export function ExtrasSection({ data }: { data: Insights }) {
  const { stories, saved, topAccounts } = data
  const topMax = Math.max(...topAccounts.map(a => a.interactions))
  const storyRows = [
    ['Viewed', stories.viewed],
    ['Reacted to', stories.reacted],
    ['Replied to', stories.replied],
  ] as const
  const storyMax = stories.viewed

  return (
    <div className="grid gap-4 lg:grid-cols-6">
      <div className="rounded-2xl border border-line bg-paper p-6 sm:p-8 lg:col-span-3">
        <h3 className="text-2xl font-semibold">Stories</h3>
        <ul className="mt-6 space-y-5">
          {storyRows.map(([label, v]) => (
            <li key={label}>
              <div className="flex items-baseline justify-between">
                <span className="text-text-muted">{label}</span>
                <span className="font-display text-2xl font-semibold tabular-nums">{fmt(v)}</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-line">
                <div className="h-full rounded-full bg-text" style={{ width: `${Math.max(3, (v / storyMax) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col justify-between rounded-2xl bg-accent p-6 text-accent-ink sm:p-8 lg:col-span-3">
        <Bookmark className="size-7" aria-hidden="true" />
        <div className="mt-12">
          <p className="font-display text-7xl font-semibold tabular-nums leading-none sm:text-8xl">{fmt(saved)}</p>
          <p className="mt-3 text-lg font-medium">posts saved this year</p>
        </div>
      </div>

      <div className="rounded-2xl border border-text bg-paper p-6 sm:p-8 lg:col-span-6">
        <h3 className="text-2xl font-semibold">Accounts you engage with most</h3>
        <p className="mt-1 text-text-muted">Likes, comments and story replies combined.</p>
        <ol className="mt-6 divide-y divide-line">
          {topAccounts.map((a, i) => (
            <li key={a.username} className="grid grid-cols-[2rem_1fr_auto] items-center gap-x-4 gap-y-2 py-4 sm:grid-cols-[2rem_12rem_1fr_4rem]">
              <span className="font-mono text-sm text-text-muted">0{i + 1}</span>
              <span className="truncate font-medium">@{a.username}</span>
              <span className="col-span-3 order-last h-2 rounded-full bg-line sm:order-none sm:col-span-1">
                <span className="block h-full rounded-full bg-text" style={{ width: `${(a.interactions / topMax) * 100}%` }} />
              </span>
              <span className="text-right font-mono text-sm tabular-nums">{fmt(a.interactions)}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
