'use client'

import { useEffect, useState } from 'react'
import { formatNumber } from '@/lib/insights/format'

export function CountUp({
  value,
  duration = 1100,
  className,
}: {
  value: number
  duration?: number
  className?: string
}) {
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value)
      return
    }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration])

  return <span className={className}>{formatNumber(shown)}</span>
}
