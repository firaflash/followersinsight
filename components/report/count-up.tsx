'use client'

import { formatNumber } from '@/lib/insights/format'
import { useCountUp } from './use-count-up'

export function CountUp({
  value,
  duration = 1100,
  className,
}: {
  value: number
  duration?: number
  className?: string
}) {
  const shown = useCountUp(value, duration)
  return <span className={className}>{formatNumber(shown)}</span>
}
