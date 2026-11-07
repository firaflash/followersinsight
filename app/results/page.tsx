import type { Metadata } from 'next'
import { ResultsView } from '@/components/results/results-view'
import { sampleInsights } from '@/lib/insights/sample'

export const metadata: Metadata = {
  title: 'Your Wrapped — Instagram-Insight',
  robots: { index: false },
}

// Until the ZIP parser exists, this route always renders sample data.
export default function ResultsPage() {
  return <ResultsView data={sampleInsights} isSample />
}
