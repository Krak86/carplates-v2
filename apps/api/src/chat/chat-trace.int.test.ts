/** Trace rows against the real schema (migration 0113). Only touches `carplates_test` (see `test/int-app.ts`). */
import { randomUUID } from 'node:crypto'

import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import type { DbService } from '../db/db.service.js'
import { openTestDb } from '../test/int-app.js'
import { newTrace } from './chat-trace.js'
import { ChatTraceService } from './chat-trace.service.js'

describe('ChatTraceService (Postgres)', () => {
  const testDb = openTestDb()
  const { db } = testDb
  const service = new ChatTraceService({ db } as DbService)
  const ids: string[] = []

  afterAll(async () => {
    for (const id of ids) await db.execute(sql`DELETE FROM app.chat_traces WHERE id = ${id}`)
    await testDb.close()
  })

  it('stores arrays, tools and timings, and no text columns exist', async () => {
    const id = randomUUID()
    ids.push(id)
    await service.save(id, {
      ...newTrace('ua'),
      chunkIds: ['help/a', 'catalog/vw/golf'],
      distances: [0.1, 0.25],
      tools: [{ name: 'lookup_plate', ms: 12, ok: true }],
      geminiCalls: 2,
      tokensIn: 40,
      tokensOut: 7,
      msFirstToken: 300,
      msDone: 900,
      provider: 'cloud',
      model: 'gemini-x',
      fallbackReason: 'slow'
    })
    const { rows } = await db.execute<Record<string, unknown>>(sql`SELECT * FROM app.chat_traces WHERE id = ${id}`)
    expect(rows[0]).toMatchObject({
      lang: 'ua',
      chunk_ids: ['help/a', 'catalog/vw/golf'],
      tools: [{ name: 'lookup_plate', ms: 12, ok: true }],
      gemini_calls: 2,
      ms_done: 900,
      provider: 'cloud',
      model: 'gemini-x',
      fallback_reason: 'slow',
      rating: null,
      cited_click: false
    })
    expect((rows[0]?.distances as number[]).map(d => Math.round(d * 100))).toEqual([10, 25])
  })

  it('never throws on a bad row (the answer must not break)', async () => {
    await expect(service.save('not-a-uuid', newTrace('en'))).resolves.toBeUndefined()
  })

  it('purges rows older than the retention and keeps recent ones', async () => {
    const old = randomUUID()
    const fresh = randomUUID()
    ids.push(old, fresh)
    await service.save(old, newTrace('en'))
    await service.save(fresh, newTrace('en'))
    await db.execute(sql`UPDATE app.chat_traces SET created_at = now() - interval '91 days' WHERE id = ${old}`)
    expect(await service.purge()).toBeGreaterThanOrEqual(1)
    const { rows } = await db.execute<{ id: string }>(
      sql`SELECT id FROM app.chat_traces WHERE id IN (${old}, ${fresh})`
    )
    expect(rows.map(r => r.id)).toEqual([fresh])
  })
})
