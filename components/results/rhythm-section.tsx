import type { Insights } from '@/lib/insights/types'
import { DAYS, DAYS_LONG, hourLabel } from '@/lib/insights/format'

export function RhythmSection({ data }: { data: Insights }) {
  let best = { d: 0, h: 0, v: -1 }
  const hourTotals = Array.from({ length: 24 }, () => 0)
  data.heatmap.forEach((row, d) => row.forEach((v, h) => {
    if (v > best.v) best = { d, h, v }
    hourTotals[h] += v
  }))
  const quietHour = hourTotals.indexOf(Math.min(...hourTotals))

  return (
    <div className="rounded-2xl border border-text bg-paper p-5 sm:p-8">
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-text-muted">Peak time</p>
          <p className="mt-2 font-display text-3xl font-semibold leading-tight sm:text-4xl">{DAYS_LONG[best.d]} around <span className="mark">{hourLabel(best.h)}</span></p>
        </div>
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-text-muted">Quietest hour</p>
          <p className="mt-2 font-display text-3xl font-semibold leading-tight sm:text-4xl">{hourLabel(quietHour)}</p>
        </div>
      </div>

      <div className="mt-8 overflow-x-auto pb-2">
        <div
          role="img"
          aria-label={`Activity heatmap by weekday and hour. Busiest: ${DAYS_LONG[best.d]} around ${hourLabel(best.h)}.`}
          className="grid min-w-[560px] gap-[3px]"
          style={{ gridTemplateColumns: 'auto repeat(24, minmax(0, 1fr))' }}
        >
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="text-center font-mono text-[10px] text-text-muted">{h % 6 === 0 ? hourLabel(h).replace(' ', '').toLowerCase() : ''}</span>
          ))}
          {data.heatmap.map((row, d) => (
            <div key={d} className="contents">
              <span className="pr-3 font-mono text-[11px] leading-6 text-text-muted">{DAYS[d]}</span>
              {row.map((v, h) => (
                <span
                  key={h}
                  title={`${DAYS[d]} ${hourLabel(h)}`}
                  className="h-6 rounded-[4px]"
                  style={{ background: `color-mix(in srgb, var(--accent) ${Math.round(v * 100)}%, var(--surface))` }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2 font-mono text-[11px] text-text-muted">
        Less
        <span className="h-3 w-28 rounded-full" style={{ background: 'linear-gradient(90deg, var(--surface), var(--accent))' }} />
        More
      </div>
    </div>
  )
}
