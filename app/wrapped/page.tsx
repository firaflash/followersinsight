import type { Metadata } from 'next'
import { WrappedView } from '@/components/report/wrapped-view'
import { PRIVATE_ROBOTS } from '@/lib/site'

// A personal report that exists only in the visitor's browser: never index it.
export const metadata: Metadata = {
  title: 'Your Wrapped',
  description: 'Your Instagram export as a story, built privately in your browser.',
  robots: PRIVATE_ROBOTS,
}

export default function WrappedPage() {
  return <WrappedView />
}
