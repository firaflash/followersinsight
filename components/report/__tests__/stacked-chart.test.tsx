import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { StackedChart, type ChartRow } from '../stacked-chart'

/** Duplicate keys among siblings anywhere in an element tree (what React warns about). */
function duplicateSiblingKeys(node: ReactNode): string[] {
  const duplicates: string[] = []
  const visit = (value: ReactNode): void => {
    if (Array.isArray(value)) {
      const seen = new Set<string>()
      for (const child of value) {
        if (isValidElement(child) && child.key !== null) {
          if (seen.has(child.key)) duplicates.push(child.key)
          seen.add(child.key)
        }
        visit(child)
      }
    } else if (isValidElement(value)) {
      visit((value as ReactElement<{ children?: ReactNode }>).props.children)
    }
  }
  visit(node)
  return duplicates
}

const series = [{ key: 'likes', label: 'Likes', className: 'bg-chart-1' }]

// Thirteen months, as in a real export from 2025-11-07 to 2026-11-07: "Nov" appears twice
const rows: ChartRow[] = ['2025-11', '2025-12', '2026-01', '2026-11'].map((month, i) => ({
  id: month,
  label: month.endsWith('-11') ? 'Nov' : month.endsWith('-12') ? 'Dec' : 'Jan',
  fullLabel: month,
  values: { likes: i + 1 },
}))

describe('StackedChart', () => {
  it.each(['stacked', 'grouped'] as const)('gives every bar and tick a unique key when labels repeat (%s)', (mode) => {
    const tree = StackedChart({ rows, series, mode, summary: 'Monthly likes' })
    expect(duplicateSiblingKeys(tree)).toEqual([])
  })
})
