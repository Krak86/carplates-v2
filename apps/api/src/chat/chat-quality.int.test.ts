/** `ChatQualityService` against the real schema (migration 0113). Only touches `carplates_test` (see `test/int-app.ts`). */
import { randomUUID } from 'node:crypto'

import { Module } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createIntApp, openTestDb } from '../test/int-app.js'
import { ChatQualityService } from './chat-quality.service.js'

@Module({ providers: [ChatQualityService] })
class ChatQualityTestModule {}

type Seed = {
  daysAgo?: number
  lang?: string
  chunkIds?: string[]
  tools?: unknown[]
  errorCode?: string | null
  msFirstToken?: number | null
  msDone?: number | null
  rating?: 'up' | 'down' | null
  reason?: string | null
  citedClick?: boolean
  provider?: 'local' | 'cloud' | null
  fallbackReason?: string | null
}

describe('chat quality (Postgres)', () => {
  const testDb = openTestDb()
  const { db } = testDb
  let app: NestFastifyApplication
  let service: ChatQualityService

  const seed = async (s: Seed): Promise<string> => {
    const id = randomUUID()
    const chunks = JSON.stringify(s.chunkIds ?? [])
    await db.execute(sql`
      INSERT INTO app.chat_traces (id, day, lang, chunk_ids, tools, error_code, ms_first_token, ms_done, rating, reason, cited_click,
        provider, fallback_reason)
      VALUES (${id}, CURRENT_DATE - ${s.daysAgo ?? 0}::int, ${s.lang ?? 'ua'},
        ARRAY(SELECT jsonb_array_elements_text(${chunks}::jsonb)), ${JSON.stringify(s.tools ?? [])}::jsonb,
        ${s.errorCode ?? null}, ${s.msFirstToken ?? null}, ${s.msDone ?? null}, ${s.rating ?? null}, ${s.reason ?? null},
        ${s.citedClick ?? false}, ${s.provider ?? null}, ${s.fallbackReason ?? null})`)
    return id
  }

  beforeAll(async () => {
    app = await createIntApp([ChatQualityTestModule])
    service = app.get(ChatQualityService)
    // The test DB is dedicated to the specs, and this file is the only reader of the whole table.
    await db.execute(sql`DELETE FROM app.chat_traces`)
  })
  afterAll(async () => {
    await db.execute(sql`DELETE FROM app.chat_traces`)
    await app.close()
    await testDb.close()
  })

  it('is all zeros and null percentiles on an empty table', async () => {
    const res = await service.quality({ days: 30 })
    expect(res.totals).toMatchObject({ answers: 0, rated: 0, toolCalls: 0, p50FirstToken: null, p95Done: null })
    expect([res.byDay, res.errorsByDay, res.downvoted]).toEqual([[], [], []])
  })

  it('aggregates ratings, percentiles, tool errors, clicks and down-votes inside the window only', async () => {
    const down = await seed({
      lang: 'en',
      chunkIds: ['help/a', 'catalog/b'],
      tools: [
        { name: 'plate', ms: 40, ok: true },
        { name: 'vin', ms: 90, ok: false }
      ],
      msFirstToken: 100,
      msDone: 1000,
      rating: 'down',
      reason: 'wrong',
      provider: 'local'
    })
    await seed({
      chunkIds: ['help/a'],
      msFirstToken: 300,
      msDone: 2000,
      rating: 'up',
      citedClick: true,
      provider: 'cloud',
      fallbackReason: 'slow'
    })
    await seed({ msFirstToken: 500, msDone: 3000, errorCode: 'unavailable' })
    await seed({ daysAgo: 1, errorCode: 'unavailable', rating: 'down' })
    await seed({ daysAgo: 40, rating: 'down', msFirstToken: 99999 })

    const res = await service.quality({ days: 30 })
    expect(res.totals).toMatchObject({
      answers: 4,
      rated: 3,
      up: 1,
      down: 2,
      errors: 2,
      withSources: 2,
      citedClicks: 1,
      toolCalls: 2,
      toolErrors: 1,
      p50FirstToken: 300,
      p95FirstToken: 480,
      p50Done: 2000
    })
    expect(res.byDay.map(d => [d.answers, d.up, d.down, d.errors])).toEqual([
      [3, 1, 1, 1],
      [1, 0, 1, 1]
    ])
    expect(res.errorsByDay.map(e => [e.code, e.count])).toEqual([
      ['unavailable', 1],
      ['unavailable', 1]
    ])
    expect(res.downvoted).toHaveLength(2)
    expect(res.downvoted.find(d => d.id === down)).toMatchObject({
      lang: 'en',
      reason: 'wrong',
      chunkIds: ['help/a', 'catalog/b'],
      msFirstToken: 100,
      msDone: 1000,
      tools: [
        { name: 'plate', ms: 40, ok: true },
        { name: 'vin', ms: 90, ok: false }
      ]
    })

    expect(res.byProvider).toEqual([
      { provider: null, answers: 2, p50FirstToken: 500 },
      { provider: 'cloud', answers: 1, p50FirstToken: 300 },
      { provider: 'local', answers: 1, p50FirstToken: 100 }
    ])
    expect(res.fallbacks).toEqual([{ reason: 'slow', count: 1 }])

    const week = await service.quality({ days: 1 })
    expect(week.totals.answers).toBe(3)
    expect((await service.quality({ days: 90 })).totals.answers).toBe(5)
  })
})
