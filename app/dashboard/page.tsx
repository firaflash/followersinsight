import type { Metadata } from 'next'
import { Dashboard } from '@/components/report/dashboard'
import { PRIVATE_ROBOTS } from '@/lib/site'

// A personal report that exists only in the visitor's browser: never index it.
export const metadata: Metadata = {
  title: 'Your dashboard',
  description: 'Your Instagram export report, built privately in your browser.',
  robots: PRIVATE_ROBOTS,
}

export default function DashboardPage() {
  return <Dashboard />
}
