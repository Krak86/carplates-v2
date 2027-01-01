/** The key tier over a real Postgres and the real guard, on stub routes (the in-memory throttler store). Only `carplates_test`. */
import { randomUUID } from 'node:crypto'

import { Controller, Get, Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Throttle, ThrottlerModule } from '@nestjs/throttler'
import { partnerApiKeys, users } from '@carplates/db'
import {
  PARTNER_KEY_INVALID,
  PARTNER_KEY_IP_LIMIT,
  PARTNER_KEY_QUOTA_EXCEEDED,
  PARTNER_KEY_TIER
} from '@carplates/shared'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AuthModule } from '@/auth/auth.module.js'
import { GLOBAL_THROTTLE } from '@/common/throttle.js'
import { MailModule } from '@/mail/mail.module.js'
import { SharesModule, SharesStorageModule } from '@/shares/shares.module.js'
import { createIntApp, openTestDb } from '@/test/int-app.js'

import { hashPartnerKey, newPartnerKey, partnerKeyPrefix } from './helpers.js'
import { PartnerThrottlerGuard } from './partner-throttler.guard.js'
import { PartnersModule } from './partners.module.js'

@Controller()
class StubController {
  @Get('api/stats/stub')
  @Throttle({ medium: { limit: 2, ttl: 60_000 } })
  public(): string {
    return 'ok'
  }

  @Get('api/plate/stub')
  @Throttle({ medium: { limit: 2, ttl: 60_000 } })
  lookup(): string {
    return 'ok'
  }
}

@Module({
  imports: [ThrottlerModule.forRoot(GLOBAL_THROTTLE), PartnersModule],
  controllers: [StubController],
  providers: [{ provide: APP_GUARD, useClass: PartnerThrottlerGuard }]
})
class StubModule {}

describe('partner key tier (Postgres)', () => {
  const testDb = openTestDb()
  const { db } = testDb
  let app: NestFastifyApplication
  const userIds: string[] = []
  let ip = 0

  async function makeKey(dailyQuota = 10_000): Promise<{ key: string; id: string; userId: string }> {
    const [user] = await db
      .insert(users)
      .values({ email: `int-tier-${randomUUID()}@example.test` })
      .returning({ id: users.id })
    if (!user) throw new Error('user insert failed')
    userIds.push(user.id)
    const key = newPartnerKey()
    const [row] = await db
      .insert(partnerApiKeys)
      .values({
        userId: user.id,
        name: 'int',
        keyPrefix: partnerKeyPrefix(key),
        keyHash: hashPartnerKey(key),
        dailyQuota
      })
      .returning({ id: partnerApiKeys.id })
    if (!row) throw new Error('key insert failed')
    return { key, id: row.id, userId: user.id }
  }

  /** A fresh address per scenario, so the anonymous counters of one test do not leak into another. */
  const nextIp = (): string => `10.9.0.${String(++ip)}`
  const get = (remoteAddress: string, key?: string, url = '/api/stats/stub') =>
    app.inject({ method: 'GET', url, remoteAddress, headers: key === undefined ? {} : { 'x-api-key': key } })
  const statuses = async (times: number, send: () => ReturnType<typeof get>): Promise<number[]> => {
    const out: number[] = []
    for (let i = 0; i < times; i++) out.push((await send()).statusCode)
    return out
  }

  beforeAll(async () => {
    app = await createIntApp([MailModule, AuthModule, SharesStorageModule, SharesModule, StubModule])
  })

  afterAll(async () => {
    if (userIds.length) await db.delete(users).where(inArray(users.id, userIds))
    await app.close()
    await testDb.close()
  })

  it('replaces the route limit with the key tier, counted per key', async () => {
    const address = nextIp()
    expect(await statuses(3, () => get(address))).toEqual([200, 200, 429])

    const first = await makeKey()
    expect(await statuses(3, () => get(address, first.key))).toEqual([200, 200, 200])
    const res = await get(address, first.key)
    expect(res.headers['x-ratelimit-limit-medium']).toBe(String(PARTNER_KEY_TIER.medium.limit))
    expect(res.headers['x-ratelimit-remaining-medium']).toBe(String(PARTNER_KEY_TIER.medium.limit - 4))

    const second = await makeKey()
    const other = await get(address, second.key)
    expect(other.headers['x-ratelimit-remaining-medium']).toBe(String(PARTNER_KEY_TIER.medium.limit - 1))
  })

  it('ignores the header off the public API and MCP', async () => {
    const address = nextIp()
    const { key } = await makeKey()
    expect(await statuses(3, () => get(address, key, '/api/plate/stub'))).toEqual([200, 200, 429])
  })

  it('gives a made-up key no way around the limits of a lookup route', async () => {
    const address = nextIp()
    expect(await statuses(3, () => get(address, 'nonsense', '/api/plate/stub'))).toEqual([200, 200, 429])
  })

  it('refuses unknown, malformed, revoked and deletion-scheduled keys with 401', async () => {
    const address = nextIp()
    const revoked = await makeKey()
    await db.update(partnerApiKeys).set({ revokedAt: new Date() }).where(eq(partnerApiKeys.id, revoked.id))
    const leaving = await makeKey()
    await db.update(users).set({ deletionScheduledAt: new Date() }).where(eq(users.id, leaving.userId))

    for (const key of ['', 'nonsense', newPartnerKey(), revoked.key, leaving.key]) {
      const res = await get(address, key)
      expect(res.statusCode).toBe(401)
      expect(res.json()).toMatchObject({ message: PARTNER_KEY_INVALID })
      expect(res.headers['cache-control']).toBe('no-store')
    }
  })

  it('stops at the daily quota with 429 and Retry-After', async () => {
    const address = nextIp()
    const { key } = await makeKey(2)
    expect(await statuses(2, () => get(address, key))).toEqual([200, 200])

    const res = await get(address, key)
    expect(res.statusCode).toBe(429)
    expect(res.json()).toMatchObject({ message: PARTNER_KEY_QUOTA_EXCEEDED })
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0)
    expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(86_400)
  })

  it('caps keyed requests per IP before the key is looked up', async () => {
    const address = nextIp()
    const results = await statuses(PARTNER_KEY_IP_LIMIT.limit + 1, () => get(address, 'nonsense'))
    expect(results.slice(0, -1).every(s => s === 401)).toBe(true)
    expect(results.at(-1)).toBe(429)
  })
})
