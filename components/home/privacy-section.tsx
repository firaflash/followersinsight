import Link from 'next/link'
import { Code2, KeyRound, MonitorSmartphone, ServerOff } from 'lucide-react'

const items = [
  { icon: MonitorSmartphone, title: 'Runs in your browser', text: 'Your ZIP is opened on your device.' },
  { icon: KeyRound, title: 'No Instagram login', text: 'We never ask for your password.' },
  { icon: ServerOff, title: 'Nothing is uploaded', text: 'No server receives your export or your messages.' },
  { icon: Code2, title: 'Open source', text: 'Read every line of code on GitHub.' },
]

export function PrivacySection() {
  return (
    <section id="privacy" className="mx-auto max-w-295 px-5 py-24 sm:px-8">
      <div className="grid gap-12 lg:grid-cols-[.8fr_1.2fr]">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">Privacy</p>
          <h2 className="mt-3 text-4xl font-semibold leading-[1.05] sm:text-5xl">
            Your data stays <span className="mark">yours</span>.
          </h2>
          <Link className="mt-6 inline-block font-medium underline decoration-accent decoration-2 underline-offset-4" href="/privacy">
            Read the full privacy policy →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-line bg-paper p-6">
              <Icon className="size-6 text-accent" aria-hidden="true" />
              <h3 className="mt-5 text-lg font-semibold">{title}</h3>
              <p className="mt-1.5 text-text-muted">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
