import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowUpRight, Plus } from 'lucide-react'
import { Navbar } from '@/components/home/navbar'
import { UploadZone } from '@/components/home/upload-zone'
import { SampleReport } from '@/components/home/sample-report'
import { PrivacySection } from '@/components/home/privacy-section'
import { HowSection } from '@/components/home/how-section'
import { FeaturesSection } from '@/components/home/features-section'
import { Wordmark } from '@/components/brand/logo'
import { CONTACT_EMAIL, GITHUB_URL, LICENSE_NAME, SITE_TITLE } from '@/lib/site'

export const metadata: Metadata = {
  // The root layout's title and description apply; the homepage is the canonical public page
  title: { absolute: SITE_TITLE },
  alternates: { canonical: '/' },
}

const faqs = [
  ['Is it safe to upload my Instagram data?', 'Nothing is uploaded. The file is read in your browser tab and discarded when you close or reload it.'],
  ['Which format do I need?', 'JSON. If you download HTML, FollowersInsight cannot read it.'],
  ['Why are some insights missing?', 'Only what your export contains can be shown.'],
  ['Do you read my messages?', 'Message content is not analyzed. Conversation insights use counts and timestamps.'],
  ['Does it work for any year?', 'You choose the date range when you request your export.'],
  ['Is this affiliated with Instagram?', 'No. FollowersInsight is an independent tool and is not affiliated with, endorsed by or sponsored by Instagram or Meta.'],
]

export default function Page() {
  return (
    <>
      <Navbar />
      <main id="top">
        <section className="mx-auto grid max-w-295 gap-14 px-5 pb-24 pt-14 sm:px-8 lg:grid-cols-[1.15fr_.85fr] lg:items-center lg:pb-32 lg:pt-24" id="main">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-text/20 px-3.5 py-1.5 font-mono text-xs uppercase tracking-wider">
              <span className="size-2 rounded-full bg-accent" aria-hidden="true" /> Free · Open source · Private
            </p>
            <h1 className="mt-6 max-w-170 text-[44px] font-semibold leading-[0.98] sm:text-7xl lg:text-[84px]">
              Your Instagram <span className="mark">year</span>, read back to you.
            </h1>
            <p className="mt-6 max-w-130 text-lg leading-8 text-text-muted">
              Upload your data export and explore your followers, likes, stories and conversations. Everything stays in your browser.
            </p>
            <UploadZone />
          </div>
          <SampleReport />
        </section>

        <FeaturesSection />
        <HowSection />
        <PrivacySection />

        <section id="faq" className="border-t border-line">
          <div className="mx-auto grid max-w-295 gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[.8fr_1.2fr]">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">FAQ</p>
              <h2 className="mt-3 text-4xl font-semibold leading-[1.05] sm:text-5xl">Questions, answered.</h2>
            </div>
            <div className="border-t border-text">
              {faqs.map(([q, a]) => (
                <details key={q} className="group border-b border-line py-5">
                  <summary className="flex cursor-pointer items-center justify-between gap-6 font-display text-lg font-semibold">
                    {q}
                    <Plus className="size-5 shrink-0 text-accent transition group-open:rotate-45" aria-hidden="true" />
                  </summary>
                  <p className="mt-3 max-w-xl leading-7 text-text-muted">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section id="about" className="border-y border-line bg-surface">
          <div className="mx-auto grid max-w-295 gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[.8fr_1.2fr]">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">About</p>
              <h2 className="mt-3 text-4xl font-semibold leading-[1.05] sm:text-5xl">Built because it didn&apos;t exist.</h2>
            </div>
            <div className="max-w-150 space-y-4 text-lg leading-8 text-text-muted">
              <p>FollowersInsight turns the data Instagram already lets you download into something you can actually explore. Instagram does not offer a year-in-review of your own activity, so we built one that runs privately on your device.</p>
              <p className="text-text">We only show numbers that exist in your export. No guesses, no invented stats.</p>
            </div>
          </div>
        </section>

        <section id="contact" className="mx-auto max-w-295 px-5 py-24 sm:px-8">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">Contact the devs</p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              ['Report a bug or request a feature', 'GitHub Issues', `${GITHUB_URL}/issues`],
              ['Say hello', CONTACT_EMAIL, `mailto:${CONTACT_EMAIL}`],
              ['Contribute', 'Open a pull request', `${GITHUB_URL}/pulls`],
            ].map(([label, text, href]) => (
              <a key={label} href={href} className="group flex min-h-42.5 flex-col justify-between rounded-2xl border border-line bg-paper p-6 transition hover:border-text">
                <span className="text-sm text-text-muted">{label}</span>
                <span className="flex items-end justify-between gap-3 font-display text-xl font-semibold">
                  <span className="break-all">{text}</span>
                  <ArrowUpRight className="size-6 shrink-0 text-accent transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                </span>
              </a>
            ))}
          </div>
        </section>

        <section className="px-5 pb-24 sm:px-8">
          <div className="mx-auto max-w-295 rounded-[28px] bg-accent p-10 text-accent-ink sm:p-16">
            <h2 className="max-w-155 text-4xl font-semibold leading-none sm:text-6xl">Ready to see your year?</h2>
            <a href="#top" className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-accent-ink px-7 font-semibold text-[#f6f0e4] transition hover:opacity-85">
              Upload your export <ArrowUpRight className="size-5" aria-hidden="true" />
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-295 flex-col gap-10 px-5 py-12 text-sm text-text-muted sm:px-8 md:flex-row md:justify-between">
          <div>
            <div className="text-text"><Wordmark /></div>
            <p className="mt-4 max-w-sm leading-6">Open source. Not affiliated with, endorsed by or sponsored by Instagram or Meta.</p>
          </div>
          <div className="flex gap-12">
            <div className="space-y-2.5">
              <p className="font-semibold text-text">Product</p>
              <a className="block hover:text-text" href="#how-it-works">How it works</a>
              <a className="block hover:text-text" href="#faq">FAQ</a>
            </div>
            <div className="space-y-2.5">
              <p className="font-semibold text-text">Legal</p>
              <Link className="block hover:text-text" href="/privacy">Privacy Policy</Link>
              <Link className="block hover:text-text" href="/terms">Terms of Use</Link>
            </div>
            <div className="space-y-2.5">
              <p className="font-semibold text-text">Project</p>
              <a className="block hover:text-text" href={GITHUB_URL}>GitHub</a>
              <a className="block hover:text-text" href="#contact">Contact</a>
            </div>
          </div>
          <span className="sr-only">{LICENSE_NAME}</span>
        </div>
      </footer>
    </>
  )
}
