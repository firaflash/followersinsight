const months = [38, 52, 44, 61, 58, 73, 96, 81, 64, 55, 47, 70]
const labels = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

const rows: [string, string][] = [
  ['Followers', '1,284'],
  ['Not following you back', '37'],
  ['Likes given', '2,431'],
  ['Stories replied to', '94'],
]

export function SampleReport() {
  return (
    <div className="relative mx-auto w-full max-w-[400px] lg:mx-0 lg:ml-auto" aria-label="Sample insight report">
      <div className="absolute inset-0 translate-x-3 translate-y-3 rotate-[2deg] rounded-2xl bg-text" aria-hidden="true" />
      <div className="rise relative rotate-[-1.5deg] rounded-2xl border border-text bg-paper p-6 shadow-sm">
        <div className="flex items-start justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-text-muted">Your year in numbers</p>
            <p className="mt-1 font-display text-2xl font-semibold">Wrapped / 2026</p>
          </div>
          <span className="rotate-6 rounded-md border-2 border-accent px-2 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-accent">
            Sample
          </span>
        </div>

        <div className="mt-6 flex h-28 items-end gap-1.5" aria-hidden="true">
          {months.map((v, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
              <div
                className={`bar w-full rounded-t-[3px] ${i === 6 ? 'bg-accent' : 'bg-text/80'}`}
                style={{ height: `${v}%`, animationDelay: `${0.2 + i * 0.04}s` }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex gap-1.5 font-mono text-[10px] text-text-muted" aria-hidden="true">
          {labels.map((l, i) => <span key={i} className="flex-1 text-center">{l}</span>)}
        </div>
        <p className="mt-3 text-sm">
          Busiest month: <span className="mark font-semibold">July</span>
        </p>

        <dl className="mt-5 border-t border-dashed border-text/30">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between border-b border-dashed border-text/30 py-2.5">
              <dt className="text-sm text-text-muted">{k}</dt>
              <dd className="font-mono text-base font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-center font-mono text-[11px] text-text-muted">Sample numbers. Yours come from your export.</p>
      </div>
    </div>
  )
}
