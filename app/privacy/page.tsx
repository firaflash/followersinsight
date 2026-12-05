import type { Metadata } from 'next'
import { Navbar } from '@/components/home/navbar'
import { publicPageOpenGraph } from '@/lib/site'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How FollowersInsight handles your Instagram data export: it is read in your browser and not uploaded.',
  alternates: { canonical: '/privacy' },
  openGraph: publicPageOpenGraph('Privacy Policy', 'How FollowersInsight handles your Instagram data export: it is read in your browser and not uploaded.', '/privacy'),
}

export default function PrivacyPage(){return <><Navbar/><main className="mx-auto max-w-[680px] px-5 py-20 sm:px-8"><h1 className="text-5xl font-semibold">Privacy Policy</h1><p className="mt-3 text-sm text-text-muted">Last updated: November 2026</p><div className="mt-12 space-y-8 text-base leading-7 text-text-muted">{[['Summary','FollowersInsight reads your Instagram data export inside your browser. It does not upload, store or share your export.'],['What we process','The ZIP file you choose, the JSON files inside it, and your profile photo and story photos from its media folder, only on your device, only while the page is open.'],["What we don't collect",'We do not ask for Instagram credentials, create accounts, or send your export, messages, or statistics to any server.'],['What is stored on your device','One setting: your light or dark theme choice, saved in your browser local storage. Your export is not saved.'],['Analytics and cookies','None at launch. We do not use advertising cookies.'],['Hosting','The site may keep standard hosting logs such as IP address and request time. These logs do not contain your export.'],['Your choices','Close or reload the page to discard your data. Clear your browser local storage to remove the theme setting.'],['Contact','hello@example.com']].map(([h,p])=><section key={h}><h2 className="text-xl font-semibold text-text">{h}</h2><p className="mt-2">{p}</p></section>)}</div></main></>}
