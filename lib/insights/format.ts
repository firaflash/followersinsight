import type { InsightReport } from './types'

const numberFormatter = new Intl.NumberFormat('en-US')

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

const MONTH_LABELS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

export const WEEKDAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

export const WEEKDAY_ABBR = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const

export const MONTHS = MONTH_LABELS

export const MONTHS_SHORT = MONTH_LABELS.map((month) => month.slice(0, 3))

export const DAYS = WEEKDAY_ABBR

export const DAYS_LONG = WEEKDAY_LABELS

/** Shorthand for `formatNumber`. */
export const fmt = (value: number): string => numberFormatter.format(value)

/** Shorthand for `formatNumber`. */
export function formatNumber(value: number): string {
  return numberFormatter.format(value)
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

export function formatDate(ms: number | null): string {
  if (ms === null) return 'Date unavailable'
  return dateFormatter.format(ms)
}

export function formatDateRange(report: InsightReport): string {
  const { rangeStart, rangeEnd } = report.meta
  if (rangeStart === null || rangeEnd === null) return 'Date range unavailable'
  if (rangeStart === rangeEnd) return formatDate(rangeStart)
  return `${formatDate(rangeStart)} – ${formatDate(rangeEnd)}`
}

export function monthName(month: string): string {
  const index = Number(month.slice(5, 7)) - 1
  return Number.isInteger(index) && index >= 0 && index < 12 ? MONTH_LABELS[index] : month
}

/** "November 2026" for "2026-11": unambiguous when a range spans more than one year. */
export function monthYearLabel(month: string): string {
  const name = monthName(month)
  return name === month ? month : `${name} ${month.slice(0, 4)}`
}

export function shortMonthLabel(month: string): string {
  return monthName(month).slice(0, 3)
}

export function weekdayLabel(index: number): string {
  return WEEKDAY_LABELS[index] ?? String(index)
}

export function hourLabel(index: number): string {
  if (index === 0) return '12 AM'
  if (index < 12) return `${index} AM`
  if (index === 12) return '12 PM'
  return `${index - 12} PM`
}
