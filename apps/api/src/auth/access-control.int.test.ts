/**
 * Logic-bug regression tests (security wiki step 24c): what ZAP and the probe script cannot know.
 * Real Postgres, real guards, real queries: removing the `userId` scope from a share query, or the sudo check from
 * `SudoGuard`, must fail here. Never touches anything but `carplates_test` (see `test/int-app.ts`).
 */
import { randomUUID } from 'node:crypto'

import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { sessions, sharedPhotos, users } from '@carplates/db'
import { REAUTH_REQUIRED, SUDO_WINDOW_MINUTES } from '@carplates/shared'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { MailModule } from '../mail/mail.module.js'
import { SharesModule, SharesStorageModule } from '../shares/shares.module.js'
import { hashShareToken, newShareToken } from '../shares/helpers.js'
import { createIntApp, openTestDb } from '../test/int-app.js'
import { AuthModule } from './auth.module.js'
import { SESSION_COOKIE, hashSessionToken, newSessionToken, sessionCookie } from './session-cookie.js'

const MIN_MS = 60_000
const DAY_MS = 24 * 60 * MIN_MS

type Actor = { id: string; cookie: string }

describe('access control (Postgres)', () => {
  const testDb = openTestDb()
  const { db } = testDb
  let app: NestFastifyApplication
  const userIds: string[] = []

  let alice: Actor
  let bob: Actor
  /** Bob's session, signed in 30 min ago: outside the sudo window. */
  let bobStale: Actor
  let aliceShareId: string
  let aliceToken: string

  async function makeUser(label: string): Promise<string> {
    const [row] = await db
      .insert(users)
      .values({ email: `int-${label}-${randomUUID()}@example.test`, name: `int ${label}` })
      .returning({ id: users.id })
    if (!row) throw new Error('user insert failed')
    userIds.push(row.id)
    return row.id
  }

  async function makeSession(userId: string, authAgoMin = 0): Promise<Actor> {
    const token = newSessionToken()
    await db.insert(sessions).values({
      tokenHash: hashSessionToken(token),
      userId,
      expiresAt: new Date(Date.now() + DAY_MS),
      authAt: new Date(Date.now() - authAgoMin * MIN_MS)
    })
    return { id: userId, cookie: `${SESSION_COOKIE}=${token}` }
  }

  async function makeShare(userId: string, over: Partial<typeof sharedPhotos.$inferInsert> = {}) {
    const token = newShareToken()
    const [row] = await db
      .insert(sharedPhotos)
      .values({
        userId,
        tokenHash: hashShareToken(token),
        objectKey: `shares/int-${randomUUID()}.jpg`,
        originalKey: `shares/int-${randomUUID()}.orig`,
        plate: 'AA1234BC',
        candidates: [],
        bytes: 1000,
        expiresAt: new Date(Date.now() + DAY_MS),
        ...over
      })
      .returning({ id: sharedPhotos.id })
    if (!row) throw new Error('share insert failed')
    return { id: row.id, token }
  }

  const call = (method: 'GET' | 'POST' | 'DELETE', url: string, actor?: Actor) =>
    app.inject({ method, url, ...(actor && { headers: { cookie: actor.cookie } }) })

  beforeAll(async () => {
    app = await createIntApp([MailModule, AuthModule, SharesStorageModule, SharesModule])
    const aliceId = await makeUser('alice')
    const bobId = await makeUser('bob')
    alice = await makeSession(aliceId)
    bob = await makeSession(bobId)
    bobStale = await makeSession(bobId, SUDO_WINDOW_MINUTES + 20)
    ;({ id: aliceShareId, token: aliceToken } = await makeShare(aliceId))
  })

  afterAll(async () => {
    await app.close()
    // Sessions and shares first: no FKs guaranteed, and a failed run must not leave rows behind.
    await db.delete(sharedPhotos).where(inArray(sharedPhotos.userId, userIds))
    await db.delete(sessions).where(inArray(sessions.userId, userIds))
    await db.delete(users).where(inArray(users.id, userIds))
    await testDb.close()
  })

  describe('owner routes without a session', () => {
    it.each([
      ['GET', '/api/shares'],
      ['POST', '/api/shares'],
      ['DELETE', `/api/shares/${randomUUID()}`],
      ['GET', `/api/shares/${randomUUID()}/preview`],
      ['GET', '/api/auth/sessions'],
      ['GET', '/api/auth/methods'],
      ['POST', '/api/auth/sessions/revoke-others'],
      ['DELETE', '/api/auth/me']
    ] as const)('%s %s is 401', async (method, url) => {
      expect((await call(method, url)).statusCode).toBe(401)
    })

    it('a malformed or unknown session cookie is 401, not a crash', async () => {
      for (const cookie of [`${SESSION_COOKIE}=short`, `${SESSION_COOKIE}=${newSessionToken()}`]) {
        const res = await app.inject({ method: 'GET', url: '/api/shares', headers: { cookie } })
        expect(res.statusCode).toBe(401)
      }
    })
  })

  describe('IDOR on shares (user B vs user A)', () => {
    it("B's list does not contain A's share, A's list does", async () => {
      const mine = (await call('GET', '/api/shares', alice)).json() as { shares: { id: string }[] }
      expect(mine.shares.map(s => s.id)).toContain(aliceShareId)
      const theirs = (await call('GET', '/api/shares', bob)).json() as { shares: { id: string }[] }
      expect(theirs.shares.map(s => s.id)).not.toContain(aliceShareId)
    })

    it("B cannot read A's photo by share id (404)", async () => {
      expect((await call('GET', `/api/shares/${aliceShareId}/preview`, bob)).statusCode).toBe(404)
    })

    it("B cannot delete A's share (404) and the row survives", async () => {
      expect((await call('DELETE', `/api/shares/${aliceShareId}`, bob)).statusCode).toBe(404)
      const rows = await db.select().from(sharedPhotos).where(eq(sharedPhotos.id, aliceShareId))
      expect(rows).toHaveLength(1)
      expect(rows[0]?.revokedAt).toBeNull()
    })

    it("B cannot drop A's original (row keeps its originalKey)", async () => {
      await call('DELETE', `/api/shares/${aliceShareId}/original`, bob)
      const [row] = await db.select().from(sharedPhotos).where(eq(sharedPhotos.id, aliceShareId))
      expect(row?.originalKey).toMatch(/\.orig$/)
    })

    it("A's own routes still work (the scope is not just denying everyone)", async () => {
      const own = await makeShare(alice.id)
      expect((await call('DELETE', `/api/shares/${own.id}`, alice)).statusCode).toBe(204)
      expect((await call('GET', `/api/shares/${own.token}`)).statusCode).toBe(410)
    })

    it("B cannot revoke A's session by id (A stays signed in)", async () => {
      const [aliceSession] = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, alice.id))
      if (!aliceSession) throw new Error('alice session missing')
      await call('DELETE', `/api/auth/sessions/${aliceSession.id}`, bob)
      expect((await call('GET', '/api/auth/sessions', alice)).statusCode).toBe(200)
    })

    it("B's session list shows only B's own sessions", async () => {
      const res = (await call('GET', '/api/auth/sessions', bob)).json() as { sessions: unknown[] }
      expect(res.sessions).toHaveLength(2)
    })
  })

  describe('share tokens (capability URLs)', () => {
    it('a live token works without any session', async () => {
      const res = await call('GET', `/api/shares/${aliceToken}`)
      expect(res.statusCode).toBe(200)
      expect(res.json().plate).toBe('AA1234BC')
    })

    it('random, sequential, malformed and empty-looking tokens are all 410', async () => {
      const guesses = [
        newShareToken(),
        'A'.repeat(22),
        '0'.repeat(22),
        '1234567890123456789012',
        'short',
        `${aliceToken}x`,
        aliceToken.slice(0, -1)
      ]
      for (const token of guesses) {
        expect((await call('GET', `/api/shares/${token}`)).statusCode, token).toBe(410)
        expect((await call('GET', `/api/shares/${token}/image`)).statusCode, token).toBe(410)
      }
    })

    it('an expired share and a revoked share are 410 like an unknown one', async () => {
      const expired = await makeShare(alice.id, { expiresAt: new Date(Date.now() - MIN_MS) })
      const revoked = await makeShare(alice.id, { revokedAt: new Date() })
      expect((await call('GET', `/api/shares/${expired.token}`)).statusCode).toBe(410)
      expect((await call('GET', `/api/shares/${revoked.token}`)).statusCode).toBe(410)
    })

    it('the stored hash is not the token (a DB leak does not leak links)', async () => {
      const [row] = await db.select().from(sharedPhotos).where(eq(sharedPhotos.id, aliceShareId))
      expect(row?.tokenHash).not.toBe(aliceToken)
      expect(row?.tokenHash).toBe(hashShareToken(aliceToken))
    })
  })

  describe('sudo mode', () => {
    const sudoRoutes = [
      ['DELETE', '/api/auth/methods/google'],
      ['DELETE', '/api/auth/me']
    ] as const

    it.each(sudoRoutes)('%s %s refuses a session signed in too long ago (403 REAUTH_REQUIRED)', async (method, url) => {
      const res = await call(method, url, bobStale)
      expect(res.statusCode).toBe(403)
      expect(JSON.stringify(res.json())).toContain(REAUTH_REQUIRED)
    })

    it('the refused delete-account did not schedule a deletion', async () => {
      const [row] = await db.select().from(users).where(eq(users.id, bob.id))
      expect(row?.deletionScheduledAt).toBeNull()
    })

    it('a fresh session passes the sudo guard (the stale one is refused by the guard, not by the route)', async () => {
      const res = await call('DELETE', '/api/auth/methods/google', bob)
      expect(res.statusCode).not.toBe(403)
      expect(res.statusCode).not.toBe(401)
    })
  })

  describe('session cookie flags', () => {
    it('clearing the cookie (delete account, fresh session) sets HttpOnly + SameSite=Lax', async () => {
      const carol = await makeSession(await makeUser('carol'))
      const res = await call('DELETE', '/api/auth/me', carol)
      expect(res.statusCode).toBe(200)
      const header = res.headers['set-cookie']
      const cookie = (Array.isArray(header) ? header : [header]).find(c => c?.startsWith(`${SESSION_COOKIE}=`))
      expect(cookie).toBeDefined()
      expect(cookie).toContain('HttpOnly')
      expect(cookie).toContain('SameSite=Lax')
      expect(cookie).toContain('Path=/')
      expect(cookie).toContain('Max-Age=0')
    })

    it('the production variant adds Secure, the local one does not', () => {
      const token = newSessionToken()
      expect(sessionCookie(token, 3600, true)).toMatch(/; Secure$/)
      expect(sessionCookie(token, 3600, true)).toContain('HttpOnly')
      expect(sessionCookie(token, 3600, true)).toContain('SameSite=Lax')
      expect(sessionCookie(token, 3600, false)).not.toContain('Secure')
    })
  })
})
