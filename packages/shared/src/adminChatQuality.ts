import { z } from 'zod'

import { CHAT_FALLBACK_REASONS, CHAT_MODEL_KINDS, CHAT_MODES, CHAT_RATING_REASONS } from './chat.js'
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

export const adminChatQualityProviderSchema = z.object({
  /** Null = no model recorded: a fixed reply, the dev fake, or a row from before the columns existed. */
  provider: z.enum(CHAT_MODEL_KINDS).nullable(),
  answers: count,
  p50FirstToken: ms
})

export const adminChatQualityFallbackSchema = z.object({ reason: z.enum(CHAT_FALLBACK_REASONS), count })

export const adminChatQualityResponseSchema = z.object({
  days: z.number().int(),
  totals: adminChatQualityTotalsSchema,
  byDay: z.array(adminChatQualityDaySchema),
  errorsByDay: z.array(adminChatQualityErrorSchema),
  downvoted: z.array(adminChatDownvotedSchema),
  /** The mode in use now (not per answer): `fake` in dev, null when the chat is off. */
  mode: z
    .enum([...CHAT_MODES, 'fake'])
    .nullable()
    .optional(),
  byProvider: z.array(adminChatQualityProviderSchema).nullable().optional(),
  fallbacks: z.array(adminChatQualityFallbackSchema).nullable().optional()
})

export type AdminChatQualityTotals = z.infer<typeof adminChatQualityTotalsSchema>
export type AdminChatQualityDay = z.infer<typeof adminChatQualityDaySchema>
export type AdminChatQualityError = z.infer<typeof adminChatQualityErrorSchema>
export type AdminChatQualityProvider = z.infer<typeof adminChatQualityProviderSchema>
export type AdminChatQualityFallback = z.infer<typeof adminChatQualityFallbackSchema>
export type AdminChatDownvoted = z.infer<typeof adminChatDownvotedSchema>
export type AdminChatQualityResponse = z.infer<typeof adminChatQualityResponseSchema>
