export function Section({ id, eyebrow, title, children }: { id?: string; eyebrow: string; title: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8 sm:py-20">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">{eyebrow}</p>
      <h2 className="mt-3 max-w-[720px] text-3xl font-semibold leading-[1.05] sm:text-5xl">{title}</h2>
      <div className="mt-10">{children}</div>
    </section>
  )
}
