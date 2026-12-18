/**
 * Telegram first login against real Postgres: a double-tapped first login (parallel requests for one Telegram id) must
 * create one account and succeed twice, not 500 on the `(provider, subject)` primary key. Only touches `carplates_test`
 * (see `test/int-app.ts`).
 */
import { randomUUID } from 'node:crypto'

import { authIdentities, users } from '@carplates/db'
import type { UserRow } from '@carplates/db'
import { and, eq, inArray } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import type { DbService } from '../db/db.service.js'
import type { MailService } from '../mail/mail.service.js'
import type { SharesCleanupService } from '../shares/shares-cleanup.service.js'
import { openTestDb } from '../test/int-app.js'

import { AuthService } from './auth.service.js'
import type { EmailChallengeService } from './email-challenge.service.js'
import type { TelegramIdentity } from './telegram-login.js'
import type { TurnstileService } from './turnstile.js'

type TelegramUpsert = { upsertTelegramUser: (identity: TelegramIdentity) => Promise<UserRow> }

describe('Telegram first login (Postgres)', () => {
  const testDb = openTestDb()
  const { db } = testDb
  const service = new AuthService(
    { db } as unknown as DbService,
    {} as EmailChallengeService,
    {} as TurnstileService,
    {} as MailService,
    {} as SharesCleanupService
  )
  const upsert = (identity: TelegramIdentity): Promise<UserRow> =>
    (service as unknown as TelegramUpsert).upsertTelegramUser(identity)
  const subjects: string[] = []
  const freshIdentity = (): TelegramIdentity => {
    const subject = String(Math.floor(Math.random() * 1e9) + 1e9)
    subjects.push(subject)
    return { subject, name: `int-${randomUUID()}`, picture: null }
  }

  afterAll(async () => {
    const linked = await db
      .select({ userId: authIdentities.userId })
      .from(authIdentities)
      .where(and(eq(authIdentities.provider, 'telegram'), inArray(authIdentities.subject, subjects)))
    const ids = linked.map(r => r.userId)
    if (ids.length > 0) await db.delete(users).where(inArray(users.id, ids)) // identities cascade
    await testDb.close()
  })

  it('parallel first logins for one Telegram id both succeed and share one account', async () => {
    const identity = freshIdentity()
    const results = await Promise.all([1, 2, 3, 4].map(() => upsert(identity)))
    expect(new Set(results.map(u => u.id)).size).toBe(1)
    const rows = await db
      .select()
      .from(authIdentities)
      .where(and(eq(authIdentities.provider, 'telegram'), eq(authIdentities.subject, identity.subject)))
    expect(rows).toHaveLength(1)
  })

  it('a repeat login reuses the account', async () => {
    const identity = freshIdentity()
    const first = await upsert(identity)
    const second = await upsert(identity)
    expect(second.id).toBe(first.id)
  })
})
