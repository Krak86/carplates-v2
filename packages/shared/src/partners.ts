/** Partner API keys (`/api/partners/keys`). Its own file, so a change does not discard the PWA's offline data. */
import { z } from 'zod'

/** Keys a user can hold at once; revoked ones do not count. */
export const PARTNER_KEYS_MAX_ACTIVE = 5
/** Rows the list returns: every active key, then the latest revoked ones. */
export const PARTNER_KEYS_LIST_LIMIT = 50
export const PARTNER_KEY_NAME_MAX = 60
/** Error message of the 409 when a user already holds `PARTNER_KEYS_MAX_ACTIVE` keys. */
export const PARTNER_KEY_LIMIT_REACHED = 'PARTNER_KEY_LIMIT_REACHED'

/** UTC days `GET /api/partners/usage` covers, today included. */
export const PARTNER_USAGE_DAYS = 30

/** Header a partner sends on the public API and MCP. */
export const PARTNER_KEY_HEADER = 'x-api-key'
/** Marks a carsua key, so one pasted into a repository or a log is recognisable (`log-redact.ts` masks by it). */
export const PARTNER_KEY_SCHEME = 'cua_'
/**
 * Limits of a keyed request, **per route and per key** (like the anonymous limits per IP): names match the throttlers of
 * `GLOBAL_THROTTLE`. Twice the anonymous global cap; it replaces the tighter per-route caps too. `apps/api/src/partners/`.
 */
export const PARTNER_KEY_TIER = {
  short: { ttl: 1_000, limit: 30 },
  medium: { ttl: 60_000, limit: 300 },
  long: { ttl: 3_600_000, limit: 3_000 }
} as const
/** Keyed requests one IP may send a minute, counted before the key is looked up (bounds guessing and database reads). */
export const PARTNER_KEY_IP_LIMIT = { ttl: 60_000, limit: 600 } as const
/** 401: unknown or revoked key, or its owner's account is scheduled for deletion (not told apart). */
export const PARTNER_KEY_INVALID = 'PARTNER_KEY_INVALID'
/** 429: the key spent its `dailyQuota`; it resets at 00:00 UTC (`Retry-After`). */
export const PARTNER_KEY_QUOTA_EXCEEDED = 'PARTNER_KEY_QUOTA_EXCEEDED'

export const partnerKeyIdSchema = z.uuid()

export const partnerKeyCreateRequestSchema = z.object({
  name: z.string().trim().min(1).max(PARTNER_KEY_NAME_MAX)
})
export type PartnerKeyCreateRequest = z.infer<typeof partnerKeyCreateRequestSchema>

export const partnerKeySchema = z.object({
  id: partnerKeyIdSchema,
  name: z.string(),
  /** First characters of the key, to tell keys apart. */
  prefix: z.string(),
  dailyQuota: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  revokedAt: z.iso.datetime().nullable()
})
export type PartnerKey = z.infer<typeof partnerKeySchema>

export const partnerKeyListResponseSchema = z.object({ keys: z.array(partnerKeySchema) })
export type PartnerKeyListResponse = z.infer<typeof partnerKeyListResponseSchema>

/** The only response that carries the key itself: it is not stored and cannot be shown again. */
export const partnerKeyCreatedResponseSchema = partnerKeySchema.extend({ key: z.string() })
export type PartnerKeyCreatedResponse = z.infer<typeof partnerKeyCreatedResponseSchema>

export const partnerUsageDaySchema = z.object({
  /** UTC day, the unit of `dailyQuota`. */
  day: z.iso.date(),
  count: z.number().int().positive()
})
export type PartnerUsageDay = z.infer<typeof partnerUsageDaySchema>

export const partnerKeyUsageSchema = partnerKeySchema.extend({
  /** Requests counted against today's quota so far. */
  today: z.number().int().nonnegative(),
  /** Newest first, today included; a day without requests has no entry. */
  days: z.array(partnerUsageDaySchema)
})
export type PartnerKeyUsage = z.infer<typeof partnerKeyUsageSchema>

export const partnerUsageResponseSchema = z.object({
  /** First and last UTC day covered. */
  from: z.iso.date(),
  to: z.iso.date(),
  /** The same keys, in the same order, as `GET /api/partners/keys`. */
  keys: z.array(partnerKeyUsageSchema)
})
export type PartnerUsageResponse = z.infer<typeof partnerUsageResponseSchema>
