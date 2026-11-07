import type { Insights } from '@/lib/insights/types'
import { fmt } from '@/lib/insights/format'

export function StatStrip({ data }: { data: Insights }) {
  const stats = [
    { label: 'Followers', value: data.followers },
    { label: 'Following', value: data.following },
    { label: 'Mutuals', value: data.mutuals },
    { label: 'Not following back', value: data.notFollowingBack.length, hot: true },
  ]
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-2xl border border-text bg-paper lg:grid-cols-4">
      {stats.map(({ label, value, hot }, i) => (
        <div
          key={label}
          className={`rise p-5 sm:p-7 ${i % 2 === 1 ? 'border-l border-line' : ''} ${i > 1 ? 'border-t border-line lg:border-t-0' : ''} ${i > 0 ? 'lg:border-l' : ''} ${hot ? 'bg-text text-bg' : ''}`}
          style={{ animationDelay: `${i * 70}ms` }}
        >
          <dt className={`font-mono text-[11px] uppercase tracking-[0.16em] ${hot ? 'text-bg/60' : 'text-text-muted'}`}>{label}</dt>
          <dd className="mt-3 font-display text-4xl font-semibold tabular-nums leading-none sm:text-6xl">{fmt(value)}</dd>
        </div>
      ))}
    </dl>
  )
}
