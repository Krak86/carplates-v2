import { createHash, randomBytes } from 'node:crypto'

/** Marks a carsua key, so one pasted into a repository or a log is recognisable. */
const KEY_SCHEME = 'cua_'
const PREFIX_LENGTH = KEY_SCHEME.length + 8

/** 256 random bits. Only `hashPartnerKey(key)` and `partnerKeyPrefix(key)` are stored. */
export const newPartnerKey = (): string => `${KEY_SCHEME}${randomBytes(32).toString('base64url')}`
export const hashPartnerKey = (key: string): string => createHash('sha256').update(key).digest('hex')
export const partnerKeyPrefix = (key: string): string => key.slice(0, PREFIX_LENGTH)
