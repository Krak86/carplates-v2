/** `PATCH /api/chat/answers/:id` against the real schema (migration 0113). Only touches `carplates_test` (see `test/int-app.ts`). */
import { randomUUID } from 'node:crypto'

import { Module } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createIntApp, openTestDb } from '../test/int-app.js'
import { CHAT_PROVIDER } from './chat-provider.js'
import { newTrace } from './chat-trace.js'
import { ChatTraceService } from './chat-trace.service.js'
import { ChatController } from './chat.controller.js'
import { ChatService } from './chat.service.js'
import { FakeChatProvider } from './fake-chat.provider.js'

@Module({
  controllers: [ChatController],
  providers: [ChatService, ChatTraceService, { provide: CHAT_PROVIDER, useValue: new FakeChatProvider() }]
})
class ChatFeedbackTestModule {}

describe('chat feedback (Postgres)', () => {
  const testDb = openTestDb()
  const { db } = testDb
  const ids: string[] = []
  let app: NestFastifyApplication
  let traces: ChatTraceService

  const row = async (id: string) => {
    const { rows } = await db.execute<Record<string, unknown>>(sql`SELECT * FROM app.chat_traces WHERE id = ${id}`)
    return rows[0]
  }
  const patch = (id: string, payload: object) =>
    app.inject({ method: 'PATCH', url: `/api/chat/answers/${id}`, payload })
  const fresh = async (): Promise<string> => {
    const id = randomUUID()
    ids.push(id)
    await traces.save(id, { ...newTrace('ua'), chunkIds: ['help/a'], tokensIn: 7, msDone: 250 })
    return id
  }

  beforeAll(async () => {
    app = await createIntApp([ChatFeedbackTestModule])
    traces = app.get(ChatTraceService)
  })
  afterAll(async () => {
    for (const id of ids) await db.execute(sql`DELETE FROM app.chat_traces WHERE id = ${id}`)
    await app.close()
    await testDb.close()
  })

  it('stores rating and reason, and leaves every other column as it was', async () => {
    const id = await fresh()
    const before = await row(id)
    expect((await patch(id, { rating: 'down' })).statusCode).toBe(204)
    expect(await row(id)).toMatchObject({ rating: 'down', reason: null })
    expect((await patch(id, { rating: 'down', reason: 'wrong' })).statusCode).toBe(204)
    const after = await row(id)
    expect(after).toMatchObject({ rating: 'down', reason: 'wrong', cited_click: false })
    const { rating: _r, reason: _s, ...rest } = after as Record<string, unknown>
    const { rating: _r0, reason: _s0, ...restBefore } = before as Record<string, unknown>
    expect(rest).toEqual(restBefore)
  })

  it('a thumbs-up replaces a thumbs-down and clears its reason', async () => {
    const id = await fresh()
    await patch(id, { rating: 'down', reason: 'unhelpful' })
    await patch(id, { rating: 'up' })
    expect(await row(id)).toMatchObject({ rating: 'up', reason: null })
  })

  it('a citation click keeps the rating, and never turns off again', async () => {
    const id = await fresh()
    await patch(id, { rating: 'up' })
    expect((await patch(id, { cited_click: true })).statusCode).toBe(204)
    expect((await patch(id, { cited_click: false })).statusCode).toBe(204)
    expect(await row(id)).toMatchObject({ rating: 'up', cited_click: true })
  })

  it('404 for an unknown or malformed id, and nothing is created', async () => {
    const unknown = randomUUID()
    expect((await patch(unknown, { rating: 'up' })).statusCode).toBe(404)
    expect((await patch('nope', { rating: 'up' })).statusCode).toBe(404)
    expect(await row(unknown)).toBeUndefined()
  })

  it('400 for a body the schema refuses, and the row is untouched', async () => {
    const id = await fresh()
    expect((await patch(id, { rating: 'down', reason: 'rude' })).statusCode).toBe(400)
    expect((await patch(id, { rating: 'up', note: 'free text' })).statusCode).toBe(400)
    expect(await row(id)).toMatchObject({ rating: null, reason: null })
  })
})
