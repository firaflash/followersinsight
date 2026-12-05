import type { Metadata } from 'next'
import { ResultsView } from '@/components/results/results-view'
import { sampleInsights } from '@/lib/insights/sample'
import { PRIVATE_ROBOTS } from '@/lib/site'

export const metadata: Metadata = {
  title: 'Your Wrapped',
  robots: PRIVATE_ROBOTS,
}

// Until the ZIP parser exists, this route always renders sample data.
export default function ResultsPage() {
  return <ResultsView data={sampleInsights} isSample />
}
