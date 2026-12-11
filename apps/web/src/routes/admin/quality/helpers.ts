import { z } from 'zod'
import { DEFAULT_QUALITY_DAYS, QUALITY_DAY_OPTIONS } from '@carplates/shared'
import type { AdminChatQualityTotals } from '@carplates/shared'

/** The window lives in the URL (`qdays`), so a link shows the same numbers; anything off the list falls back to the default. */
export function parseDays(params: URLSearchParams): number {
  const days = z.coerce.number().safeParse(params.get('qdays'))
  return days.success && QUALITY_DAY_OPTIONS.some(option => option === days.data) ? days.data : DEFAULT_QUALITY_DAYS
}

/** `part / whole` as a whole percent, `null` when there is nothing to divide by. */
export function percent(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null
}

/** Whole percent as text, `-` when unknown. */
export const formatPercent = (value: number | null): string => (value === null ? '-' : `${value}%`)

/** Milliseconds, `-` when no answer reached that point. */
export const formatMs = (value: number | null): string => (value === null ? '-' : `${value} ms`)

/** First 8 characters of an answer id, enough to read out; the copy button carries the full id. */
export const shortId = (id: string): string => id.slice(0, 8)

export type QualityRates = {
  /** Share of rated answers that were thumbs-down. */
  downShare: number | null
  /** Failed tool calls out of all tool calls. */
  toolErrorRate: number | null
  /** Clicks on a source chip out of answers that had a source to click. */
  clickThrough: number | null
}

export const qualityRates = (totals: AdminChatQualityTotals): QualityRates => ({
  downShare: percent(totals.down, totals.rated),
  toolErrorRate: percent(totals.toolErrors, totals.toolCalls),
  clickThrough: percent(totals.citedClicks, totals.withSources)
})

/** A token count with thousands separators (the numbers run into the hundred thousands). */
export const formatTokens = (value: number): string => value.toLocaleString('en')

/** `rate x2, budget x1` for a day's errors by code, `-` when none. */
export const formatErrorCodes = (byCode: Record<string, number>): string => {
  const parts = Object.entries(byCode)
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, n]) => `${code} x${n}`)
  return parts.length === 0 ? '-' : parts.join(', ')
}

/** Average tokens (input + output) per chat message, `null` with no messages. */
export const tokensPerMessage = (inputTokens: number, outputTokens: number, messages: number): number | null =>
  messages > 0 ? Math.round((inputTokens + outputTokens) / messages) : null
