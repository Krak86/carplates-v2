/**
 * `EmailChallengeService.start` against real Postgres: a repeat or parallel start inside the resend cooldown must not
 * supersede the open challenge or mail again. Only touches `carplates_test` (see `test/int-app.ts`).
 */
import { randomUUID } from 'node:crypto'

import { emailChallenges } from '@carplates/db'
import { EMAIL_RESEND_SECONDS } from '@carplates/shared'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import type { DbService } from '../db/db.service.js'
import type { MailService } from '../mail/mail.service.js'
import { openTestDb } from '../test/int-app.js'

import { EmailChallengeService } from './email-challenge.service.js'

describe('email challenge start (Postgres)', () => {
  const testDb = openTestDb()
  const { db } = testDb
  const send = vi.fn(async () => undefined)
  let service: EmailChallengeService
  const emails: string[] = []

  const input = (email: string) => ({
    email,
    purpose: 'sign_in' as const,
    userId: null,
    lang: 'en' as const,
    device: 'test'
  })
  const freshEmail = (): string => {
    const email = `int-challenge-${randomUUID()}@example.test`
    emails.push(email)
    return email
  }

  beforeAll(() => {
    service = new EmailChallengeService({ db } as unknown as DbService, { send } as unknown as MailService)
  })
  afterAll(async () => {
    for (const email of emails) await db.delete(emailChallenges).where(eq(emailChallenges.email, email))
    await testDb.close()
  })

  it('answers a repeat start inside the cooldown with the same challenge and mails once', async () => {
    send.mockClear()
    const email = freshEmail()
    const first = await service.start(input(email))
    const second = await service.start(input(email))
    expect(second.challengeId).toBe(first.challengeId)
    expect(second.resendAfterSeconds).toBeGreaterThan(0)
    expect(second.resendAfterSeconds).toBeLessThanOrEqual(EMAIL_RESEND_SECONDS)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('serializes parallel starts: one challenge, one mail', async () => {
    send.mockClear()
    const email = freshEmail()
    const results = await Promise.all([1, 2, 3, 4].map(() => service.start(input(email))))
    expect(new Set(results.map(r => r.challengeId)).size).toBe(1)
    expect(send).toHaveBeenCalledTimes(1)
    const rows = await db.select().from(emailChallenges).where(eq(emailChallenges.email, email))
    expect(rows).toHaveLength(1)
  })

  it('after the cooldown a new start supersedes the old challenge and mails again', async () => {
    send.mockClear()
    const email = freshEmail()
    const first = await service.start(input(email))
    await db
      .update(emailChallenges)
      .set({ createdAt: sql`now() - interval '2 minutes'` })
      .where(eq(emailChallenges.id, first.challengeId))
    const second = await service.start(input(email))
    expect(second.challengeId).not.toBe(first.challengeId)
    expect(send).toHaveBeenCalledTimes(2)
    const [old] = await db.select().from(emailChallenges).where(eq(emailChallenges.id, first.challengeId))
    expect(old?.consumedAt).not.toBeNull()
  })
})
