import { Logger } from '@nestjs/common'

import type { ThrottleRedis } from '@/common/throttle-storage.js'

import { utcDay } from './helpers.js'

/**
 * Daily request counter of one partner key: one Redis key per partner key and UTC day, kept a few days so a late flush to
 * `app.api_key_usage` (`partner-usage.service.ts`) can still read it.
 */
export const quotaCounterKey = (keyId: string, day: string): string => `pkq:${keyId}:${day}`
/** UTC days a counter can still be read on: its own and the two after it. */
export const QUOTA_COUNTER_DAYS = 3
export const QUOTA_COUNTER_TTL_MS = QUOTA_COUNTER_DAYS * 86_400_000
export type QuotaCounter = { keyId: string; day: string }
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

const READ_SCRIPT = `return redis.call('MGET', unpack(KEYS))`
/** Counters per `MGET`, well inside the client's command timeout. */
const READ_BATCH = 500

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

  /**
   * The count of each counter, in order; 0 when there is none. The higher of Redis and this process's map, which holds what
   * was counted without Redis. A Redis outage leaves the map only, so a number read here may be low, never high.
   */
  async read(counters: readonly QuotaCounter[]): Promise<number[]> {
    const keys = counters.map(c => quotaCounterKey(c.keyId, c.day))
    const counts = keys.map(key => this.memory.get(key) ?? 0)
    if (!this.redis) return counts
    try {
      for (let start = 0; start < keys.length; start += READ_BATCH) {
        const batch = keys.slice(start, start + READ_BATCH)
        const raw = await this.redis.eval(READ_SCRIPT, batch.length, ...batch)
        if (!Array.isArray(raw)) continue
        raw.forEach((value, i) => {
          counts[start + i] = Math.max(counts[start + i] ?? 0, Number(value ?? 0))
        })
      }
    } catch (error) {
      this.warn(error)
    }
    return counts
  }

  private takeInMemory(key: string, day: string, quota: number): boolean {
    if (day !== this.memoryDay) {
      this.prune(day)
      this.memoryDay = day
    }
    const used = this.memory.get(key) ?? 0
    if (used >= quota) return false
    this.memory.set(key, used + 1)
    return true
  }

  /** Drops counters as old as Redis would have expired, so the flush can still read the recent days. */
  private prune(today: string): void {
    const oldest = utcDay(Date.parse(today) - (QUOTA_COUNTER_DAYS - 1) * 86_400_000)
    for (const key of this.memory.keys()) if (key.slice(-oldest.length) < oldest) this.memory.delete(key)
  }

  private warn(error: unknown, now = Date.now()): void {
    if (now - this.lastWarnAt < WARN_EVERY_MS) return
    this.lastWarnAt = now
    this.logger.warn(
      `Redis unavailable, counting partner quotas per process until it is back: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}
