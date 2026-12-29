/** Partner API keys (`/api/partners/keys`). Its own file, so a change does not discard the PWA's offline data. */
import { z } from 'zod'

/** Keys a user can hold at once; revoked ones do not count. */
export const PARTNER_KEYS_MAX_ACTIVE = 5
/** Rows the list returns: every active key, then the latest revoked ones. */
export const PARTNER_KEYS_LIST_LIMIT = 50
export const PARTNER_KEY_NAME_MAX = 60
/** Error message of the 409 when a user already holds `PARTNER_KEYS_MAX_ACTIVE` keys. */
export const PARTNER_KEY_LIMIT_REACHED = 'PARTNER_KEY_LIMIT_REACHED'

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
