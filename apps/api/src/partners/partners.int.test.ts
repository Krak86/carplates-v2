/** `/api/partners/keys` over a real Postgres, real session guard and real queries. Only `carplates_test`. */
import { randomUUID } from 'node:crypto'

import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { apiKeyUsage, partnerApiKeys, sessions, users } from '@carplates/db'
import {
  PARTNER_KEY_LIMIT_REACHED,
  PARTNER_KEYS_MAX_ACTIVE,
  partnerKeyCreatedResponseSchema,
  partnerKeyListResponseSchema
} from '@carplates/shared'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AuthModule } from '@/auth/auth.module.js'
import { SESSION_COOKIE, hashSessionToken, newSessionToken } from '@/auth/session-cookie.js'
import { MailModule } from '@/mail/mail.module.js'
import { SharesModule, SharesStorageModule } from '@/shares/shares.module.js'
import { createIntApp, openTestDb } from '@/test/int-app.js'

import { hashPartnerKey } from './helpers.js'
import { PartnersModule } from './partners.module.js'

type Actor = { id: string; cookie: string }

describe('partner API keys (Postgres)', () => {
  const testDb = openTestDb()
  const { db } = testDb
  let app: NestFastifyApplication
  const userIds: string[] = []

  async function makeActor(): Promise<Actor> {
    const [row] = await db
      .insert(users)
      .values({ email: `int-partner-${randomUUID()}@example.test` })
      .returning({ id: users.id })
    if (!row) throw new Error('user insert failed')
    userIds.push(row.id)
    const token = newSessionToken()
    await db
      .insert(sessions)
      .values({ tokenHash: hashSessionToken(token), userId: row.id, expiresAt: new Date(Date.now() + 86_400_000) })
    return { id: row.id, cookie: `${SESSION_COOKIE}=${token}` }
  }

  const headers = (actor?: Actor) => (actor ? { cookie: actor.cookie } : {})
  const create = (actor: Actor | undefined, name: unknown = 'My shop') =>
    app.inject({ method: 'POST', url: '/api/partners/keys', headers: headers(actor), payload: { name } })
  const list = async (actor: Actor) => {
    const res = await app.inject({ method: 'GET', url: '/api/partners/keys', headers: headers(actor) })
    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    return partnerKeyListResponseSchema.parse(res.json()).keys
  }
  const revoke = (actor: Actor | undefined, id: string) =>
    app.inject({ method: 'DELETE', url: `/api/partners/keys/${id}`, headers: headers(actor) })

  beforeAll(async () => {
    app = await createIntApp([MailModule, AuthModule, SharesStorageModule, SharesModule, PartnersModule])
  })

  afterAll(async () => {
    if (userIds.length) await db.delete(users).where(inArray(users.id, userIds))
    await app.close()
    await testDb.close()
  })

  it('refuses an anonymous caller on all three routes', async () => {
    const statuses = [
      (await app.inject({ method: 'GET', url: '/api/partners/keys' })).statusCode,
      (await create(undefined)).statusCode,
      (await revoke(undefined, randomUUID())).statusCode
    ]
    expect(statuses).toEqual([401, 401, 401])
  })

  it('shows the key once and stores only its hash', async () => {
    const alice = await makeActor()
    const res = await create(alice, '  My shop  ')
    expect(res.statusCode).toBe(201)
    expect(res.headers['cache-control']).toBe('no-store')
    const created = partnerKeyCreatedResponseSchema.parse(res.json())
    expect(created).toMatchObject({ name: 'My shop', dailyQuota: 10_000, revokedAt: null })
    expect(created.key.startsWith(created.prefix)).toBe(true)

    const [row] = await db.select().from(partnerApiKeys).where(eq(partnerApiKeys.id, created.id))
    expect(row?.keyHash).toBe(hashPartnerKey(created.key))
    expect(JSON.stringify(row)).not.toContain(created.key)

    const listed = await list(alice)
    expect(listed.map(k => k.id)).toEqual([created.id])
    expect(JSON.stringify(listed)).not.toContain(created.key)
  })

  it('rejects a missing or blank name with 400', async () => {
    const alice = await makeActor()
    expect((await create(alice, '   ')).statusCode).toBe(400)
    expect((await create(alice, 7)).statusCode).toBe(400)
  })

  it("keeps one user's keys out of another's list and reach", async () => {
    const alice = await makeActor()
    const bob = await makeActor()
    const created = partnerKeyCreatedResponseSchema.parse((await create(alice)).json())

    expect(await list(bob)).toEqual([])
    expect((await revoke(bob, created.id)).statusCode).toBe(404)
    expect((await list(alice))[0]?.revokedAt).toBeNull()
  })

  it('revokes once, keeps the row and its first revocation time', async () => {
    const alice = await makeActor()
    const created = partnerKeyCreatedResponseSchema.parse((await create(alice)).json())

    expect((await revoke(alice, created.id)).statusCode).toBe(204)
    const first = (await list(alice))[0]?.revokedAt
    expect(first).toEqual(expect.any(String))
    expect((await revoke(alice, created.id)).statusCode).toBe(204)
    expect((await list(alice))[0]?.revokedAt).toBe(first)

    expect((await revoke(alice, randomUUID())).statusCode).toBe(404)
    expect((await revoke(alice, 'not-a-uuid')).statusCode).toBe(400)
  })

  it('holds the cap against parallel creates, and a revoked key frees a slot', async () => {
    const alice = await makeActor()
    const results = await Promise.all(Array.from({ length: PARTNER_KEYS_MAX_ACTIVE + 3 }, () => create(alice)))
    const statuses = results.map(r => r.statusCode).sort()
    expect(statuses).toEqual([...Array<number>(PARTNER_KEYS_MAX_ACTIVE).fill(201), 409, 409, 409])
    expect(results.find(r => r.statusCode === 409)?.json()).toMatchObject({ message: PARTNER_KEY_LIMIT_REACHED })

    const [oldest] = (await list(alice)).slice(-1)
    if (!oldest) throw new Error('no key listed')
    await revoke(alice, oldest.id)
    expect((await create(alice)).statusCode).toBe(201)
    // Active keys come first, the revoked one last.
    expect((await list(alice)).at(-1)?.id).toBe(oldest.id)
  })

  it('removes keys and usage with the account', async () => {
    const alice = await makeActor()
    const created = partnerKeyCreatedResponseSchema.parse((await create(alice)).json())
    await db.insert(apiKeyUsage).values({ keyId: created.id, day: '2026-12-29', count: 3 })

    await db.delete(users).where(eq(users.id, alice.id))

    expect(await db.select().from(partnerApiKeys).where(eq(partnerApiKeys.id, created.id))).toEqual([])
    expect(await db.select().from(apiKeyUsage).where(eq(apiKeyUsage.keyId, created.id))).toEqual([])
  })
})
