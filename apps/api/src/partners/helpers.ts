import { createHash, randomBytes } from 'node:crypto'

import { PARTNER_KEY_SCHEME as KEY_SCHEME } from '@carplates/shared'

const PREFIX_LENGTH = KEY_SCHEME.length + 8

/** 256 random bits. Only `hashPartnerKey(key)` and `partnerKeyPrefix(key)` are stored. */
export const newPartnerKey = (): string => `${KEY_SCHEME}${randomBytes(32).toString('base64url')}`
export const hashPartnerKey = (key: string): string => createHash('sha256').update(key).digest('hex')
export const partnerKeyPrefix = (key: string): string => key.slice(0, PREFIX_LENGTH)

/** 32 random bytes in base64url are 43 characters. Anything else is refused without a database read. */
const KEY_SHAPE = new RegExp(`^${KEY_SCHEME}[A-Za-z0-9_-]{43}$`)
export const isPartnerKeyShape = (value: unknown): value is string => typeof value === 'string' && KEY_SHAPE.test(value)

/** The UTC day of `now`, the unit of the daily quota and of `app.api_key_usage.day`. */
export const utcDay = (now: number): string => new Date(now).toISOString().slice(0, 10)

/** The `count` UTC days ending with the one of `now`, newest first. */
export const lastUtcDays = (now: number, count: number): string[] =>
  Array.from({ length: count }, (_, i) => utcDay(now - i * 86_400_000))

export const secondsToNextUtcDay = (now: number): number => Math.ceil((86_400_000 - (now % 86_400_000)) / 1000)
