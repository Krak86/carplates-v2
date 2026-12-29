/** The usage flush and `GET /api/partners/usage` over a real Postgres (counters in memory). Only `carplates_test`. */
import { randomUUID } from 'node:crypto'

import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { apiKeyUsage, partnerApiKeys, sessions, users } from '@carplates/db'
import { PARTNER_USAGE_DAYS, partnerUsageResponseSchema } from '@carplates/shared'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AuthModule } from '@/auth/auth.module.js'
import { SESSION_COOKIE, hashSessionToken, newSessionToken } from '@/auth/session-cookie.js'
import { MailModule } from '@/mail/mail.module.js'
import { SharesModule, SharesStorageModule } from '@/shares/shares.module.js'
import { createIntApp, openTestDb } from '@/test/int-app.js'

import { hashPartnerKey, lastUtcDays, newPartnerKey, partnerKeyPrefix } from './helpers.js'
import { PartnerKeyAccessService } from './partner-key-access.service.js'
import { PartnerUsageService } from './partner-usage.service.js'
import { PartnersModule } from './partners.module.js'

describe('partner key usage (Postgres)', () => {
  const testDb = openTestDb()
  const { db } = testDb
  let app: NestFastifyApplication
  let service: PartnerUsageService
  let access: PartnerKeyAccessService
  const userIds: string[] = []

  async function makeUser(): Promise<{ id: string; cookie: string }> {
    const [row] = await db
      .insert(users)
      .values({ email: `int-usage-${randomUUID()}@example.test` })
      .returning({ id: users.id })
    if (!row) throw new Error('user insert failed')
    userIds.push(row.id)
    const token = newSessionToken()
    await db
      .insert(sessions)
      .values({ tokenHash: hashSessionToken(token), userId: row.id, expiresAt: new Date(Date.now() + 86_400_000) })
    return { id: row.id, cookie: `${SESSION_COOKIE}=${token}` }
  }

  async function makeKey(userId: string, revokedAt: Date | null = null): Promise<string> {
    const key = newPartnerKey()
    const [row] = await db
      .insert(partnerApiKeys)
      .values({ userId, name: 'int', keyPrefix: partnerKeyPrefix(key), keyHash: hashPartnerKey(key), revokedAt })
      .returning({ id: partnerApiKeys.id })
    if (!row) throw new Error('key insert failed')
    return row.id
  }

  const spend = async (id: string, times: number, now: number): Promise<void> => {
    for (let i = 0; i < times; i++) await access.consume({ id, dailyQuota: 100 }, now)
  }
  const stored = async (keyId: string): Promise<Record<string, number>> => {
    const rows = await db.select().from(apiKeyUsage).where(eq(apiKeyUsage.keyId, keyId))
    return Object.fromEntries(rows.map(r => [r.day, r.count]))
  }
  const getUsage = (cookie?: string) =>
    app.inject({ method: 'GET', url: '/api/partners/usage', headers: cookie ? { cookie } : {} })

  beforeAll(async () => {
    app = await createIntApp([MailModule, AuthModule, SharesStorageModule, SharesModule, PartnersModule])
    service = app.get(PartnerUsageService)
    access = app.get(PartnerKeyAccessService)
  })

  afterAll(async () => {
    if (userIds.length) await db.delete(users).where(inArray(users.id, userIds))
    await app.close()
    await testDb.close()
  })

  it('refuses an anonymous caller', async () => {
    expect((await getUsage()).statusCode).toBe(401)
  })

  it('flushes each day once, however often it runs, and never lowers a stored count', async () => {
    const now = Date.now()
    const [today = '', yesterday = ''] = lastUtcDays(now, 2)
    const user = await makeUser()
    const id = await makeKey(user.id)
    await spend(id, 2, now - 86_400_000)
    await spend(id, 3, now)

    await Promise.all([service.flush(now), service.flush(now)])
    await service.flush(now)
    expect(await stored(id)).toEqual({ [today]: 3, [yesterday]: 2 })

    await db.update(apiKeyUsage).set({ count: 9 }).where(eq(apiKeyUsage.keyId, id))
    await service.flush(now)
    expect(await stored(id)).toEqual({ [today]: 9, [yesterday]: 9 })
  })

  it('still flushes a key revoked a moment ago, not one revoked before its counters expired', async () => {
    const now = Date.now()
    const user = await makeUser()
    const recent = await makeKey(user.id, new Date(now - 60_000))
    const old = await makeKey(user.id, new Date(now - 4 * 86_400_000))
    await spend(recent, 1, now)
    await spend(old, 1, now)

    await service.flush(now)
    expect(Object.values(await stored(recent))).toEqual([1])
    expect(await stored(old)).toEqual({})
  })

  it('returns stored days with unflushed counts, inside the window and newest first', async () => {
    const days = lastUtcDays(Date.now(), PARTNER_USAGE_DAYS + 1)
    const [today = '', yesterday = ''] = days
    const oldest = days[PARTNER_USAGE_DAYS - 1] ?? ''
    const outside = days[PARTNER_USAGE_DAYS] ?? ''
    const user = await makeUser()
    const id = await makeKey(user.id)
    await db.insert(apiKeyUsage).values([
      { keyId: id, day: yesterday, count: 5 },
      { keyId: id, day: oldest, count: 7 },
      { keyId: id, day: outside, count: 8 }
    ])
    await spend(id, 4, Date.now())

    const res = await getUsage(user.cookie)
    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    const body = partnerUsageResponseSchema.parse(res.json())
    expect(body).toMatchObject({ from: oldest, to: today })
    expect(body.keys).toHaveLength(1)
    expect(body.keys[0]).toMatchObject({ id, today: 4 })
    expect(body.keys[0]?.days).toEqual([
      { day: today, count: 4 },
      { day: yesterday, count: 5 },
      { day: oldest, count: 7 }
    ])
  })

  it("shows nothing of another user's keys", async () => {
    const alice = await makeUser()
    const bob = await makeUser()
    await spend(await makeKey(alice.id), 1, Date.now())

    const body = partnerUsageResponseSchema.parse((await getUsage(bob.cookie)).json())
    expect(body.keys).toEqual([])
  })
})
