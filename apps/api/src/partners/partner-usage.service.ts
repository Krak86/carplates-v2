import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { apiKeyUsage, partnerApiKeys } from '@carplates/db'
import { PARTNER_USAGE_DAYS } from '@carplates/shared'
import type { PartnerUsageResponse } from '@carplates/shared'
import { and, asc, gt, gte, inArray, isNull, or, sql } from 'drizzle-orm'

import { DbService } from '@/db/db.service.js'
import { loadEnv } from '@/env.js'

import { lastUtcDays } from './helpers.js'
import { PartnerKeyAccessService } from './partner-key-access.service.js'
import { PartnersService } from './partners.service.js'
import { QUOTA_COUNTER_DAYS, QUOTA_COUNTER_TTL_MS } from './quota-store.js'

/** Far inside the counters' 3-day life; bounds what a lost Redis can take with it. */
const FLUSH_INTERVAL_MS = 60 * 60 * 1000
/** Not at boot: the Redis client refuses commands until it has connected. */
const FIRST_FLUSH_MS = 60_000
const UPSERT_BATCH = 500

/**
 * Partner key usage (docs/stack-expansion-plan.md 11.9b): copies the daily counters into `app.api_key_usage` and answers
 * `GET /api/partners/usage`. The flush writes each counter's absolute value and never lowers a stored one, so running it
 * again, or in blue and green at once, changes nothing.
 */
@Injectable()
export class PartnerUsageService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PartnerUsageService.name)
  private firstRun: NodeJS.Timeout | null = null
  private timer: NodeJS.Timeout | null = null

  constructor(
    @Inject(DbService) private readonly dbService: DbService,
    @Inject(PartnerKeyAccessService) private readonly access: PartnerKeyAccessService,
    @Inject(PartnersService) private readonly partners: PartnersService
  ) {}

  onModuleInit(): void {
    if (loadEnv().NODE_ENV === 'test') return
    this.firstRun = setTimeout(() => void this.flush(), FIRST_FLUSH_MS)
    this.firstRun.unref()
    this.timer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MS)
    this.timer.unref()
  }

  onModuleDestroy(): void {
    if (this.firstRun) clearTimeout(this.firstRun)
    if (this.timer) clearInterval(this.timer)
  }

  /** Stores every counter still readable; returns how many (key, day) rows it wrote. Never throws: the next run retries. */
  async flush(now = Date.now()): Promise<number> {
    try {
      // A key revoked within the counters' life may still have requests that were never flushed.
      const keys = await this.dbService.db
        .select({ id: partnerApiKeys.id })
        .from(partnerApiKeys)
        .where(or(isNull(partnerApiKeys.revokedAt), gt(partnerApiKeys.revokedAt, new Date(now - QUOTA_COUNTER_TTL_MS))))
        // One order for every writer, so two flushes at once cannot deadlock.
        .orderBy(asc(partnerApiKeys.id))
      const days = lastUtcDays(now, QUOTA_COUNTER_DAYS)
      const counters = keys.flatMap(({ id }) => days.map(day => ({ keyId: id, day })))
      const counts = await this.access.counts(counters)
      const rows = counters.map((c, i) => ({ ...c, count: counts[i] ?? 0 })).filter(row => row.count > 0)
      for (let start = 0; start < rows.length; start += UPSERT_BATCH) {
        await this.dbService.db
          .insert(apiKeyUsage)
          .values(rows.slice(start, start + UPSERT_BATCH))
          .onConflictDoUpdate({
            target: [apiKeyUsage.keyId, apiKeyUsage.day],
            set: { count: sql`greatest(${apiKeyUsage.count}, excluded.count)` }
          })
      }
      return rows.length
    } catch (err) {
      this.logger.warn(`Partner usage flush failed: ${err instanceof Error ? err.message : String(err)}`)
      return 0
    }
  }

  /**
   * The user's keys with their last `PARTNER_USAGE_DAYS` UTC days. The days a counter can still hold (today above all) are
   * read from it too and the higher number wins, so the answer does not wait for a flush.
   */
  async usage(userId: string, now = Date.now()): Promise<PartnerUsageResponse> {
    const days = lastUtcDays(now, PARTNER_USAGE_DAYS)
    const to = days[0] ?? ''
    const from = days.at(-1) ?? ''
    // The ids come from the user's own list, which is what scopes both reads below.
    const { keys } = await this.partners.list(userId)
    if (!keys.length) return { from, to, keys: [] }

    const stored = await this.dbService.db
      .select()
      .from(apiKeyUsage)
      .where(
        and(
          inArray(
            apiKeyUsage.keyId,
            keys.map(k => k.id)
          ),
          gte(apiKeyUsage.day, from)
        )
      )
    const counters = keys.flatMap(k => days.slice(0, QUOTA_COUNTER_DAYS).map(day => ({ keyId: k.id, day })))
    const live = await this.access.counts(counters)

    const totals = new Map<string, number>()
    const merge = (keyId: string, day: string, count: number): void => {
      const id = `${keyId}:${day}`
      totals.set(id, Math.max(totals.get(id) ?? 0, count))
    }
    for (const row of stored) merge(row.keyId, row.day, row.count)
    counters.forEach((c, i) => merge(c.keyId, c.day, live[i] ?? 0))

    return {
      from,
      to,
      keys: keys.map(key => {
        const usage = days.map(day => ({ day, count: totals.get(`${key.id}:${day}`) ?? 0 }))
        return { ...key, today: usage[0]?.count ?? 0, days: usage.filter(d => d.count > 0) }
      })
    }
  }
}
