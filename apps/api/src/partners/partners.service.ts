import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { partnerApiKeys } from '@carplates/db'
import { PARTNER_KEY_LIMIT_REACHED, PARTNER_KEYS_LIST_LIMIT, PARTNER_KEYS_MAX_ACTIVE } from '@carplates/shared'
import type { PartnerKey, PartnerKeyCreatedResponse, PartnerKeyListResponse } from '@carplates/shared'
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm'

import { DbService } from '@/db/db.service.js'

import { hashPartnerKey, newPartnerKey, partnerKeyPrefix } from './helpers.js'

type KeyRow = typeof partnerApiKeys.$inferSelect

const toPartnerKey = (row: KeyRow): PartnerKey => ({
  id: row.id,
  name: row.name,
  prefix: row.keyPrefix,
  dailyQuota: row.dailyQuota,
  createdAt: row.createdAt.toISOString(),
  revokedAt: row.revokedAt?.toISOString() ?? null
})

/** A user's own partner API keys. Every query is scoped by `userId`. */
@Injectable()
export class PartnersService {
  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  async list(userId: string): Promise<PartnerKeyListResponse> {
    const rows = await this.dbService.db
      .select()
      .from(partnerApiKeys)
      .where(eq(partnerApiKeys.userId, userId))
      // Active keys first (`false < true`), so the row limit can only drop old revoked ones.
      .orderBy(sql`${partnerApiKeys.revokedAt} IS NOT NULL`, desc(partnerApiKeys.createdAt))
      .limit(PARTNER_KEYS_LIST_LIMIT)
    return { keys: rows.map(toPartnerKey) }
  }

  async create(userId: string, name: string): Promise<PartnerKeyCreatedResponse> {
    const key = newPartnerKey()
    const row = await this.dbService.db.transaction(async tx => {
      // Serializes one user's creates, so parallel requests cannot pass the cap together.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`partner-keys:${userId}`}, 0))`)
      const [active] = await tx
        .select({ n: count() })
        .from(partnerApiKeys)
        .where(and(eq(partnerApiKeys.userId, userId), isNull(partnerApiKeys.revokedAt)))
      if ((active?.n ?? 0) >= PARTNER_KEYS_MAX_ACTIVE) throw new ConflictException(PARTNER_KEY_LIMIT_REACHED)
      const [inserted] = await tx
        .insert(partnerApiKeys)
        .values({ userId, name, keyPrefix: partnerKeyPrefix(key), keyHash: hashPartnerKey(key) })
        .returning()
      if (!inserted) throw new Error('partner key insert returned no row')
      return inserted
    })
    return { ...toPartnerKey(row), key }
  }

  /** Idempotent: revoking twice keeps the first time. 404 for an unknown id and for another user's key alike. */
  async revoke(userId: string, id: string): Promise<void> {
    const rows = await this.dbService.db
      .update(partnerApiKeys)
      .set({ revokedAt: sql`coalesce(${partnerApiKeys.revokedAt}, now())` })
      .where(and(eq(partnerApiKeys.id, id), eq(partnerApiKeys.userId, userId)))
      .returning({ id: partnerApiKeys.id })
    if (!rows.length) throw new NotFoundException('API key not found')
  }
}
