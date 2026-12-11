import { z } from 'zod'

import { CHAT_RATING_REASONS } from './chat.js'
import { SEMANTIC_LANGS } from './semanticSearch.js'

/**
 * Admin "Chat quality" tab (`GET /api/admin/chat-quality`, B3b step 3): aggregates over `app.chat_traces`.
 * Own contract file: admin-only, never part of `schemas.ts` / the offline cache. New fields here are `.nullable().optional()`.
 * Ids and counters only: the trace store keeps no message text, so neither does this response.
 */

export const ADMIN_CHAT_QUALITY_PATH = '/api/admin/chat-quality'
/** Traces are purged after 90 days, so a longer window would only repeat the same rows. */
export const MAX_QUALITY_DAYS = 90
export const DEFAULT_QUALITY_DAYS = 30
/** The windows the tab offers (presentation order). */
export const QUALITY_DAY_OPTIONS = [7, 30, 90] as const
/** Most down-voted traces one response lists. */
export const MAX_DOWNVOTED_TRACES = 100

export const adminChatQualityQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(MAX_QUALITY_DAYS).default(DEFAULT_QUALITY_DAYS)
})
export type AdminChatQualityQuery = z.infer<typeof adminChatQualityQuerySchema>

const count = z.number().int().min(0)
const ms = z.number().nullable()

export const adminChatQualityTotalsSchema = z.object({
  answers: count,
  rated: count,
  up: count,
  down: count,
  errors: count,
  /** Answers that had at least one retrieved source (the base of the click-through). */
  withSources: count,
  citedClicks: count,
  toolCalls: count,
  toolErrors: count,
  /** Percentiles in ms, null when no answer reached that point. */
  p50FirstToken: ms,
  p95FirstToken: ms,
  p50Done: ms,
  p95Done: ms
})

export const adminChatQualityDaySchema = z.object({
  day: z.string(),
  answers: count,
  up: count,
  down: count,
  errors: count,
  citedClicks: count
})

export const adminChatQualityErrorSchema = z.object({ day: z.string(), code: z.string(), count })

export const adminChatToolSchema = z.object({ name: z.string(), ms: z.number(), ok: z.boolean() })

export const adminChatDownvotedSchema = z.object({
  /** The answer id, to look the row up in `app.chat_traces`. */
  id: z.string(),
  day: z.string(),
  lang: z.enum(SEMANTIC_LANGS),
  reason: z.enum(CHAT_RATING_REASONS).nullable(),
  chunkIds: z.array(z.string()),
  tools: z.array(adminChatToolSchema),
  msFirstToken: ms,
  msDone: ms
})

export const adminChatQualityResponseSchema = z.object({
  days: z.number().int(),
  totals: adminChatQualityTotalsSchema,
  byDay: z.array(adminChatQualityDaySchema),
  errorsByDay: z.array(adminChatQualityErrorSchema),
  downvoted: z.array(adminChatDownvotedSchema)
})

export type AdminChatQualityTotals = z.infer<typeof adminChatQualityTotalsSchema>
export type AdminChatQualityDay = z.infer<typeof adminChatQualityDaySchema>
export type AdminChatQualityError = z.infer<typeof adminChatQualityErrorSchema>
export type AdminChatDownvoted = z.infer<typeof adminChatDownvotedSchema>
export type AdminChatQualityResponse = z.infer<typeof adminChatQualityResponseSchema>
