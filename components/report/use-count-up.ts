'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function subscribeReducedMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Whether the user asked for reduced motion; false during server rendering. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  )
}

/**
 * Counts from 0 up to `target` with an ease-out curve. With reduced motion the target is shown
 * at once. State only changes from animation frames, never synchronously in the effect.
 */
export function useCountUp(target: number, duration: number): number {
  const reduced = usePrefersReducedMotion()
  const [frame, setFrame] = useState({ target, value: 0 })

  useEffect(() => {
    if (reduced) return
    let id = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      setFrame({ target, value: Math.round(target * (1 - Math.pow(1 - t, 3))) })
      if (t < 1) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [target, duration, reduced])

  if (reduced) return target
  // A new target restarts from 0 until its first frame arrives
  return frame.target === target ? frame.value : 0
}
