import { z } from 'zod'

import { UI_LANGS } from './account.js'

/**
 * AI chat contracts (docs/ai-chat-plan.md). Kept in its own file so editing it does not discard saved offline data.
 * The API encodes `chatEventSchema` events as SSE, the web client parses them with the same schema.
 */

/**
 * Visitors from these countries get no chat while it runs on the Gemini free tier: its terms allow Paid Services only
 * for clients available in the EEA, the UK and Switzerland. EU 27 + IS, LI, NO + GB + CH (ISO 3166-1 alpha-2).
 */
export const CHAT_BLOCKED_COUNTRIES = [
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
  'IS',
  'LI',
  'NO',
  'GB',
  'CH'
] as const

const BLOCKED = new Set<string>(CHAT_BLOCKED_COUNTRIES)

/** `CF-IPCountry` value: absent, `XX` (unknown) and `T1` (Tor) are allowed, as is local dev without Cloudflare. */
export function isChatRegionBlocked(country: string | null | undefined): boolean {
  if (!country) return false
  return BLOCKED.has(country.trim().toUpperCase())
}

export const CHAT_DISABLED_REASONS = ['region', 'disabled'] as const
export type ChatDisabledReason = (typeof CHAT_DISABLED_REASONS)[number]

/** `GET /api/chat/status`: the launcher shows only when `enabled`. Never edge-cached (it depends on the visitor's country). */
export const chatStatusSchema = z.object({
  enabled: z.boolean(),
  reason: z.enum(CHAT_DISABLED_REASONS).optional()
})
export type ChatStatus = z.infer<typeof chatStatusSchema>

export const CHAT_MAX_MESSAGES = 12
export const CHAT_MAX_MESSAGE_CHARS = 1000

export const chatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(CHAT_MAX_MESSAGE_CHARS)
})
export type ChatMessage = z.infer<typeof chatMessageSchema>

/** The client sends the whole history (the server stores nothing) and the last message must be the user's. */
export const chatRequestSchema = z.object({
  messages: z
    .array(chatMessageSchema)
    .min(1)
    .max(CHAT_MAX_MESSAGES)
    .refine(m => m[m.length - 1]?.role === 'user', 'The last message must be from the user'),
  lang: z.enum(UI_LANGS).default('ua')
})
export type ChatRequest = z.infer<typeof chatRequestSchema>

/** Errors that can still happen after the stream has started (before it, plain HTTP errors are used). */
export const CHAT_ERROR_CODES = ['rate', 'unavailable', 'budget'] as const
export type ChatErrorCode = (typeof CHAT_ERROR_CODES)[number]

export const chatSourceSchema = z.object({
  title: z.string().max(200),
  /** Internal path only (starts with `/`), so a chip never leaves the site. */
  url: z.string().max(500).startsWith('/')
})
export type ChatSource = z.infer<typeof chatSourceSchema>

export const chatEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('token'), text: z.string() }),
  z.object({ type: z.literal('tool_start'), name: z.string() }),
  z.object({ type: z.literal('tool_end'), name: z.string() }),
  z.object({ type: z.literal('sources'), sources: z.array(chatSourceSchema).max(5) }),
  z.object({ type: z.literal('error'), code: z.enum(CHAT_ERROR_CODES) }),
  /** `answerId` = the trace row id (B3b), absent when tracing is off. */
  z.object({ type: z.literal('done'), answerId: z.string().uuid().optional() })
])
export type ChatEvent = z.infer<typeof chatEventSchema>
