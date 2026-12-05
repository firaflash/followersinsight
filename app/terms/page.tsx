import type { Metadata } from 'next'
import { Navbar } from '@/components/home/navbar'
import { publicPageOpenGraph } from '@/lib/site'

export const metadata: Metadata = {
  title: 'Terms of Use',
  description: 'Terms for using FollowersInsight, an independent, open-source Instagram data export analyzer.',
  alternates: { canonical: '/terms' },
  openGraph: publicPageOpenGraph('Terms of Use', 'Terms for using FollowersInsight, an independent, open-source Instagram data export analyzer.', '/terms'),
}

export default function TermsPage(){return <><Navbar/><main className="mx-auto max-w-[680px] px-5 py-20 sm:px-8"><h1 className="text-5xl font-semibold">Terms of Use</h1><p className="mt-3 text-sm text-text-muted">Last updated: November 2026</p><div className="mt-12 space-y-8 text-base leading-7 text-text-muted">{[['Using the service','FollowersInsight is free, open-source software provided as is, without warranties.'],['Your data','You are responsible for the data you load. Only open exports of accounts you own or have permission to analyze.'],['Accuracy','Statistics come from your export and may be incomplete or differ from what Instagram shows in the app.'],['No affiliation','FollowersInsight is not affiliated with, endorsed by or sponsored by Instagram or Meta.'],['License','The source code is released under the MIT License; see the repository.'],['Changes and contact','Terms may change; the date above shows the latest update. Contact: hello@example.com']].map(([h,p])=><section key={h}><h2 className="text-xl font-semibold text-text">{h}</h2><p className="mt-2">{p}</p></section>)}</div></main></>}
