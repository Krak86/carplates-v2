import { Inject, Injectable } from '@nestjs/common'
import { partnerApiKeys, users } from '@carplates/db'
import { and, eq, isNull } from 'drizzle-orm'

import { sharedRedis } from '@/common/throttle-storage.js'
import { DbService } from '@/db/db.service.js'
import { loadEnv } from '@/env.js'

import { hashPartnerKey, isPartnerKeyShape, utcDay } from './helpers.js'
import { QuotaStore } from './quota-store.js'
import type { QuotaCounter } from './quota-store.js'

export type ActivePartnerKey = { id: string; dailyQuota: number }

/** What a request carrying a partner key is allowed: the key behind it and its daily quota. */
@Injectable()
export class PartnerKeyAccessService {
  private readonly quota: QuotaStore

  constructor(@Inject(DbService) private readonly dbService: DbService) {
    const url = loadEnv().REDIS_URL
    this.quota = new QuotaStore(url ? sharedRedis(url) : undefined)
  }

  /**
   * `null` for a malformed, unknown or revoked key and for an owner scheduled for deletion (sessions die at once, keys must
   * too). Read on every request, so a revoke applies immediately.
   */
  async resolve(value: unknown): Promise<ActivePartnerKey | null> {
    if (!isPartnerKeyShape(value)) return null
    const [row] = await this.dbService.db
      .select({ id: partnerApiKeys.id, dailyQuota: partnerApiKeys.dailyQuota })
      .from(partnerApiKeys)
      .innerJoin(users, eq(users.id, partnerApiKeys.userId))
      .where(
        and(
          eq(partnerApiKeys.keyHash, hashPartnerKey(value)),
          isNull(partnerApiKeys.revokedAt),
          isNull(users.deletionScheduledAt)
        )
      )
    return row ?? null
  }

  /** `false` once the key has spent today's (UTC) quota. */
  consume(key: ActivePartnerKey, now = Date.now()): Promise<boolean> {
    return this.quota.take(key.id, utcDay(now), key.dailyQuota)
  }

  /** What `consume` has counted, per key and day (`QuotaStore.read`). */
  counts(counters: readonly QuotaCounter[]): Promise<number[]> {
    return this.quota.read(counters)
  }
}
