import { z } from 'zod'

import { adminChatQualityQuerySchema } from './adminChatQuality.js'

/**
 * Admin "AI usage" section of the Chat quality tab (`GET /api/admin/ai-usage`): the daily Gemini counters of `app.ai_usage`
 * against `AI_DAILY_BUDGET`. Own contract file (admin-only, never offline-cached); new fields are `.nullable().optional()`.
 * Counters only, never message text. Days are the America/Los_Angeles dates the budget resets on, not UTC.
 */

export const ADMIN_AI_USAGE_PATH = '/api/admin/ai-usage'

/** Same window as the quality tab (`days`, 1-90, default 30). */
export const adminAiUsageQuerySchema = adminChatQualityQuerySchema
export type AdminAiUsageQuery = z.infer<typeof adminAiUsageQuerySchema>

const count = z.number().int().min(0)

export const adminAiUsageCountersSchema = z.object({
  /** Gemini calls (what `AI_DAILY_BUDGET` limits; a tool question costs 2). */
  requests: count,
  messages: count,
  toolCalls: count,
  inputTokens: count,
  outputTokens: count,
  /** All error counts of the row added up. */
  errors: count
})

export const adminAiUsageDaySchema = adminAiUsageCountersSchema.extend({
  day: z.string(),
  /** Error counts by code (`rate`, `budget`, `unavailable`, ...). */
  errorsByCode: z.record(z.string(), count)
})

export const adminAiUsageResponseSchema = z.object({
  days: z.number().int(),
  /** `AI_DAILY_BUDGET` of the API that answered. */
  budget: count,
  /** The current budget day (America/Los_Angeles), to find today's row. */
  today: z.string(),
  totals: adminAiUsageCountersSchema,
  byDay: z.array(adminAiUsageDaySchema)
})

export type AdminAiUsageCounters = z.infer<typeof adminAiUsageCountersSchema>
export type AdminAiUsageDay = z.infer<typeof adminAiUsageDaySchema>
export type AdminAiUsageResponse = z.infer<typeof adminAiUsageResponseSchema>
