import { describe, expect, it } from 'vitest'

import { formatCount, formatDate, formatDuration, formatTimestamp, statusVariant } from '@/lib/format'

describe('formatTimestamp', () => {
  it('prints UTC minutes', () => {
    expect(formatTimestamp('2026-12-22T14:05:59.123Z')).toBe('2026-12-22 14:05 UTC')
    expect(formatTimestamp('2026-12-22T16:05:00+02:00')).toBe('2026-12-22 14:05 UTC')
  })
  it('marks a missing value and keeps garbage visible', () => {
    expect(formatTimestamp(null)).toBe('-')
    expect(formatTimestamp(undefined)).toBe('-')
    expect(formatTimestamp('')).toBe('-')
    expect(formatTimestamp('not a date')).toBe('not a date')
  })
})

describe('formatDate', () => {
  it('cuts to the day', () => {
    expect(formatDate('2026-12-22T23:59:00Z')).toBe('2026-12-22')
    expect(formatDate('2026-12-22')).toBe('2026-12-22')
    expect(formatDate(null)).toBe('-')
    expect(formatDate('x')).toBe('x')
  })
})

describe('formatCount', () => {
  it('groups digits', () => {
    expect(formatCount(0)).toBe('0')
    expect(formatCount(999)).toBe('999')
    expect(formatCount(1000)).toBe('1 000')
    expect(formatCount(16_700_000)).toBe('16 700 000')
    expect(formatCount(null)).toBe('-')
  })
})

describe('formatDuration', () => {
  const at = (iso: string) => `2026-12-22T${iso}Z`
  it('picks the unit', () => {
    expect(formatDuration(at('10:00:00'), at('10:00:45'))).toBe('45 s')
    expect(formatDuration(at('10:00:00'), at('10:03:05'))).toBe('3 min 5 s')
    expect(formatDuration(at('10:00:00'), at('11:02:30'))).toBe('1 h 2 min')
  })
  it('is "-" when it cannot be computed', () => {
    expect(formatDuration(at('10:00:00'), null)).toBe('-')
    expect(formatDuration(null, at('10:00:00'))).toBe('-')
    expect(formatDuration(at('10:00:10'), at('10:00:00'))).toBe('-')
    expect(formatDuration('x', 'y')).toBe('-')
  })
})

describe('statusVariant', () => {
  it('maps every status word the API documents', () => {
    expect(statusVariant('ok')).toBe('secondary')
    expect(statusVariant('done')).toBe('secondary')
    expect(statusVariant('failed')).toBe('destructive')
    expect(statusVariant('timeout')).toBe('destructive')
    expect(statusVariant('running')).toBe('outline')
    expect(statusVariant('queued')).toBe('outline')
    expect(statusVariant('something new')).toBe('outline')
  })
})
