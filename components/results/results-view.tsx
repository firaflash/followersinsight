'use client'

import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, Info } from 'lucide-react'
import type { Insights } from '@/lib/insights/types'
import { Wordmark } from '@/components/brand/logo'
import { ThemeToggle } from '@/components/home/theme-toggle'
import { Section } from './section'
import { StatStrip } from './stat-strip'
import { CircleSection } from './circle-section'
import { ActivitySection } from './activity-section'
import { RhythmSection } from './rhythm-section'
import { ExtrasSection } from './extras-section'

const nav = [
  ['Circle', '#circle'],
  ['Activity', '#activity'],
  ['Rhythm', '#rhythm'],
  ['Extras', '#extras'],
] as const

export function ResultsView({ data, isSample }: { data: Insights; isSample: boolean }) {
  return (
    <>
      {isSample && (
        <div className="bg-accent text-accent-ink">
          <p className="mx-auto flex max-w-[1180px] items-start gap-2.5 px-5 py-2.5 text-sm font-medium sm:items-center sm:px-8">
            <Info className="mt-0.5 size-4 shrink-0 sm:mt-0" aria-hidden="true" />
            This is sample data for a made-up account, not your export.
          </p>
        </div>
      )}

      <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" aria-label="Instagram-Insight home"><Wordmark /></Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Sections">
            {nav.map(([label, href]) => (
              <a key={href} href={href} className="rounded-full px-4 py-2 text-sm text-text-muted transition hover:bg-surface hover:text-text">{label}</a>
            ))}
          </nav>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Link href="/" className="inline-flex items-center gap-1.5 rounded-full bg-btn-bg px-4 py-2 text-sm font-medium text-btn-text transition hover:opacity-85">
              <ArrowLeft className="size-4" aria-hidden="true" /> Start over
            </Link>
          </div>
        </div>
      </header>

      <main>
        <div className="mx-auto max-w-[1180px] px-5 pb-6 pt-12 sm:px-8 sm:pt-20">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-text-muted">@{data.account.username} · January to December</p>
          <h1 className="rise mt-4 max-w-[900px] text-5xl font-semibold leading-[0.95] sm:text-7xl lg:text-[96px]">
            Your <span className="mark">{data.account.year}</span>, in numbers.
          </h1>
          <p className="mt-6 max-w-[540px] text-lg leading-8 text-text-muted">
            Worked out in your browser from the files in your export. Nothing was uploaded.
          </p>
          <div className="mt-10"><StatStrip data={data} /></div>
        </div>

        <Section id="circle" eyebrow="01 · Social circle" title={<>Who&apos;s on the other side of the <span className="mark">follow</span>?</>}>
          <CircleSection data={data} />
        </Section>

        <Section id="activity" eyebrow="02 · Activity" title="Your year, month by month.">
          <ActivitySection data={data} />
        </Section>

        <Section id="rhythm" eyebrow="03 · Rhythm" title="When you show up.">
          <RhythmSection data={data} />
        </Section>

        <Section id="extras" eyebrow="04 · Extras" title="The rest of the story.">
          <ExtrasSection data={data} />
        </Section>

        <section className="px-5 pb-20 pt-6 sm:px-8">
          <div className="mx-auto flex max-w-[1180px] flex-col items-start justify-between gap-8 rounded-[28px] bg-text p-8 text-bg sm:flex-row sm:items-end sm:p-14">
            <h2 className="max-w-[520px] text-4xl font-semibold leading-[1] sm:text-5xl">{isSample ? 'Now try it with your own data.' : 'That was your year.'}</h2>
            <Link href="/" className="inline-flex h-12 items-center gap-2 rounded-full bg-accent px-7 font-semibold text-accent-ink transition hover:brightness-95">
              {isSample ? 'Upload your export' : 'Start over'} <ArrowUpRight className="size-5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <p className="mx-auto max-w-[1180px] px-5 py-8 text-sm text-text-muted sm:px-8">
          Not affiliated with, endorsed by or sponsored by Instagram or Meta. Only numbers found in your export are shown.
        </p>
      </footer>
    </>
  )
}
