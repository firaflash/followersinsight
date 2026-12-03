import type { Epoch } from '../types'

export type JsonRecord = Readonly<Record<string, unknown>>

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A non-blank string, unchanged; anything else is null. */
export function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

// Instagram launched in October 2010; anything earlier is a placeholder (the audit found 1970
// dates in polls.json) or a unit mix-up, not a real event.
const EARLIEST_PLAUSIBLE = Date.UTC(2010, 0, 1)
const FUTURE_TOLERANCE_MS = 24 * 60 * 60 * 1000

export type TimestampUnit = 'seconds' | 'milliseconds'

/**
 * Converts an export timestamp to UTC milliseconds. The unit comes from the field
 * (`timestamp` is seconds, `timestamp_ms` is milliseconds, as observed in every audited export)
 * rather than being guessed from the magnitude. Missing, non-integer, unsafe, zero, pre-2010 and
 * future values (beyond a one-day tolerance of `now`) become null; they are never clamped.
 */
export function toEpoch(value: unknown, unit: TimestampUnit, now: Epoch): Epoch | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return null
  const ms = unit === 'seconds' ? value * 1000 : value
  if (!Number.isSafeInteger(ms) || ms < EARLIEST_PLAUSIBLE || ms > now + FUTURE_TOLERANCE_MS) return null
  return ms
}
