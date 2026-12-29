import { Logger } from '@nestjs/common'

import type { ThrottleRedis } from '@/common/throttle-storage.js'

/**
 * Daily request counter of one partner key. Until the 11.9b flush to `app.api_key_usage` this **is** the usage record:
 * one Redis key per partner key and UTC day, kept a few days so a late flush can still read it.
 */
export const quotaCounterKey = (keyId: string, day: string): string => `pkq:${keyId}:${day}`
export const QUOTA_COUNTER_TTL_MS = 3 * 86_400_000
/** Log a Redis outage once per minute, not once per request. */
const WARN_EVERY_MS = 60_000

/** Counts only admitted requests: a refused one does not grow the number. Returns { admitted 0|1, used }. */
const SCRIPT = `
local used = tonumber(redis.call('GET', KEYS[1]) or '0')
if used >= tonumber(ARGV[1]) then return { 0, used } end
used = redis.call('INCR', KEYS[1])
if used == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
return { 1, used }
`

/**
 * Redis (shared by blue and green, survives a restart), or a per-process map without `REDIS_URL`. **Fails open into the
 * map** like the throttler store: a Redis outage weakens the quota to one per process instead of refusing partners.
 */
export class QuotaStore {
  private readonly logger = new Logger('PartnerQuota')
  private readonly memory = new Map<string, number>()
  private memoryDay = ''
  private lastWarnAt = 0

  constructor(private readonly redis?: Pick<ThrottleRedis, 'eval'>) {}

  /** `true` = the request is within `quota` and has been counted. */
  async take(keyId: string, day: string, quota: number): Promise<boolean> {
    const key = quotaCounterKey(keyId, day)
    if (this.redis) {
      try {
        const raw = await this.redis.eval(SCRIPT, 1, key, quota, QUOTA_COUNTER_TTL_MS)
        return Array.isArray(raw) && Number(raw[0]) === 1
      } catch (error) {
        this.warn(error)
      }
    }
    return this.takeInMemory(key, day, quota)
  }

  private takeInMemory(key: string, day: string, quota: number): boolean {
    if (day !== this.memoryDay) {
      this.memory.clear()
      this.memoryDay = day
    }
    const used = this.memory.get(key) ?? 0
    if (used >= quota) return false
    this.memory.set(key, used + 1)
    return true
  }

  private warn(error: unknown, now = Date.now()): void {
    if (now - this.lastWarnAt < WARN_EVERY_MS) return
    this.lastWarnAt = now
    this.logger.warn(
      `Redis unavailable, counting partner quotas per process until it is back: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}
