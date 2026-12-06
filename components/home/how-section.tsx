const steps = [
  ['01', 'Request your data', 'In Instagram, open Accounts Center, choose Download your information, select your account and set the format to JSON.'],
  ['02', 'Drop your ZIP', 'Add the file you receive by email to the box at the top of this page.'],
  ['03', 'Explore', 'Your Wrapped and dashboard are built in your browser.'],
]

export function HowSection() {
  return (
    <section id="how-it-works" className="bg-text text-bg">
      <div className="mx-auto max-w-295 px-5 py-24 sm:px-8">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">How it works</p>
        <h2 className="mt-3 max-w-160 text-4xl font-semibold leading-[1.05] sm:text-5xl">
          Your Wrapped in <span className="text-accent">three</span> steps.
        </h2>
        <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-0">
          {steps.map(([n, title, text], i) => (
            <li key={n} className={`md:px-8 ${i === 0 ? 'md:pl-0' : 'md:border-l md:border-bg/20'}`}>
              <div className="font-display text-7xl font-semibold leading-none text-bg/25">{n}</div>
              <h3 className="mt-6 text-2xl font-semibold">{title}</h3>
              <p className="mt-3 leading-7 text-bg/70">{text}</p>
            </li>
          ))}
        </ol>
        <details className="group mt-14 border-t border-bg/20 pt-6">
          <summary className="flex cursor-pointer items-center justify-between font-semibold">
            Detailed export steps
            <span className="text-2xl leading-none text-accent transition group-open:rotate-45" aria-hidden="true">+</span>
          </summary>
          <p className="mt-4 max-w-2xl leading-7 text-bg/70">
            Settings → Accounts Center → Your information and permissions → Download your information → choose account → choose date range → choose what to include → format JSON → create export. Menu names change between app versions.
          </p>
        </details>
          <div className="mt-14 border border-accent/30 bg-accent/5 p-6 sm:p-8">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">
              Important · For the best experience
            </p>
            <h3 className="mt-3 text-2xl font-semibold">
              Get the <span className="text-accent">full picture.</span>
            </h3>
            <p className="mt-3 max-w-3xl leading-7 text-bg/70">
              Download your complete Instagram data rather than a partial export.
              Choose the longest available date range (ideally All time) and include
              all available information in JSON format.
            </p>
            <p className="mt-3 max-w-3xl leading-7 text-bg/70">
              Partial exports are supported, but some insights, statistics,
              conversations, or stories may be missing when their data isn't
              included in your ZIP.
            </p>
            <p className="mt-4 font-medium text-accent">
              The more complete your export, the more complete your insights.
            </p>
          </div>
      </div>
    </section>
  )
}
