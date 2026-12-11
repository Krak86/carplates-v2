/** `ChatUsageService` against the real schema (migrations 0107 + 0111). Only touches `carplates_test` (see `test/int-app.ts`). */
import { Module } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createIntApp, openTestDb } from '../test/int-app.js'
import { ChatUsageService } from './chat-usage.service.js'

@Module({ providers: [ChatUsageService] })
class ChatUsageTestModule {}

describe('AI usage (Postgres)', () => {
  const testDb = openTestDb()
  const { db } = testDb
  let app: NestFastifyApplication
  let service: ChatUsageService

  /** A row `daysAgo` days before the budget day (America/Los_Angeles), like `ChatBudgetService` writes. */
  const seed = (daysAgo: number, requests: number, errors: Record<string, number> = {}) =>
    db.execute(sql`
      INSERT INTO app.ai_usage (day, requests, messages, tool_calls, input_tokens, output_tokens, tokens, errors)
      VALUES ((now() AT TIME ZONE 'America/Los_Angeles')::date - ${daysAgo}::int, ${requests}, ${requests}, 1, 100, 20, 120,
        ${JSON.stringify(errors)}::jsonb)`)

  beforeAll(async () => {
    app = await createIntApp([ChatUsageTestModule])
    service = app.get(ChatUsageService)
    service.budget = 400
    await db.execute(sql`DELETE FROM app.ai_usage`)
  })
  afterAll(async () => {
    await db.execute(sql`DELETE FROM app.ai_usage`)
    await app.close()
    await testDb.close()
  })

  it('is empty on an empty table but still reports the budget and the budget day', async () => {
    const res = await service.usage({ days: 30 })
    expect(res.budget).toBe(400)
    expect(res.today).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(res.byDay).toEqual([])
    expect(res.totals.requests).toBe(0)
  })

  it('returns the days of the window newest first, sums them and leaves older rows out', async () => {
    await seed(0, 5, { rate: 2 })
    await seed(1, 7)
    await seed(40, 99)
    const res = await service.usage({ days: 7 })
    expect(res.byDay.map(d => d.requests)).toEqual([5, 7])
    expect(res.byDay[0]).toMatchObject({ day: res.today, errors: 2, errorsByCode: { rate: 2 } })
    expect(res.totals).toMatchObject({
      requests: 12,
      messages: 12,
      toolCalls: 2,
      inputTokens: 200,
      outputTokens: 40,
      errors: 2
    })
    expect((await service.usage({ days: 90 })).totals.requests).toBe(111)
  })
})
