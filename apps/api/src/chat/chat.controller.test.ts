import { Test } from '@nestjs/testing'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { CHAT_PROVIDER } from './chat-provider.js'
import { ChatTraceService } from './chat-trace.service.js'
import { ChatController } from './chat.controller.js'
import { ChatService } from './chat.service.js'
import { FakeChatProvider } from './fake-chat.provider.js'

const body = (content: string) => ({ messages: [{ role: 'user', content }], lang: 'en' })

const KNOWN = '0b8f6a52-6c0a-4f0e-9d4e-2f7c1b1c9a11'

async function app(provider: FakeChatProvider | null): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [ChatController],
    providers: [
      ChatService,
      { provide: CHAT_PROVIDER, useValue: provider },
      {
        provide: ChatTraceService,
        useValue: { save: async () => undefined, feedback: async (id: string) => id === KNOWN }
      }
    ]
  }).compile()
  const nest = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter())
  await nest.init()
  await nest.getHttpAdapter().getInstance().ready()
  return nest
}

describe('ChatController (configured)', () => {
  let nest: NestFastifyApplication
  beforeAll(async () => {
    nest = await app(new FakeChatProvider())
  })
  afterAll(() => nest.close())

  it('status: enabled, private no-store, varies on the country', async () => {
    const res = await nest.inject({ method: 'GET', url: '/api/chat/status' })
    expect(res.json()).toEqual({ enabled: true })
    expect(res.headers['cache-control']).toBe('private, no-store')
    expect(res.headers.vary).toContain('CF-IPCountry')
  })

  it('status: region for a blocked country, same cache headers', async () => {
    const res = await nest.inject({ method: 'GET', url: '/api/chat/status', headers: { 'cf-ipcountry': 'DE' } })
    expect(res.json()).toEqual({ enabled: false, reason: 'region' })
    expect(res.headers['cache-control']).toBe('private, no-store')
  })

  it('POST streams SSE events ending with done', async () => {
    const res = await nest.inject({ method: 'POST', url: '/api/chat', payload: body('hello world') })
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('text/event-stream')
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.headers['x-accel-buffering']).toBe('no')
    expect(res.body).toContain('event: token\ndata: {"type":"token"')
    expect(res.body.trimEnd()).toMatch(/event: done\ndata: \{"type":"done"(,"answerId":"[0-9a-f-]{36}")?\}$/)
  })

  it('POST: a rate error mid-stream is an SSE error event, not an HTTP error', async () => {
    const res = await nest.inject({ method: 'POST', url: '/api/chat', payload: body('!rate') })
    expect(res.statusCode).toBe(200)
    expect(res.body).toBe('event: error\ndata: {"type":"error","code":"rate"}\n\n')
  })

  it('POST: 403 region for a blocked country, JSON body, no stream', async () => {
    const res = await nest.inject({
      method: 'POST',
      url: '/api/chat',
      payload: body('hi'),
      headers: { 'cf-ipcountry': 'FR' }
    })
    expect(res.statusCode).toBe(403)
    expect(res.json().message).toBe('region')
    expect(res.headers['content-type']).toContain('application/json')
  })

  it('POST: Ukraine and the unknown markers are served', async () => {
    for (const c of ['UA', 'XX', 'T1']) {
      const res = await nest.inject({
        method: 'POST',
        url: '/api/chat',
        payload: body('hi'),
        headers: { 'cf-ipcountry': c }
      })
      expect(res.statusCode).toBe(200)
    }
  })

  it('POST: 400 for a bad body (last message from the assistant)', async () => {
    const res = await nest.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { messages: [{ role: 'assistant', content: 'hi' }] }
    })
    expect(res.statusCode).toBe(400)
  })
})

describe('ChatController feedback (PATCH /api/chat/answers/:id)', () => {
  let nest: NestFastifyApplication
  beforeAll(async () => {
    nest = await app(new FakeChatProvider())
  })
  afterAll(() => nest.close())

  const patch = (id: string, payload: unknown) =>
    nest.inject({ method: 'PATCH', url: `/api/chat/answers/${id}`, payload: payload as object })

  it('204 with no body for a known answer', async () => {
    const res = await patch(KNOWN, { rating: 'down', reason: 'outdated' })
    expect(res.statusCode).toBe(204)
    expect(res.body).toBe('')
    expect(res.headers['cache-control']).toBe('no-store')
  })

  it('404 for an unknown id and for a malformed one, the same body', async () => {
    const unknown = await patch('11111111-1111-4111-8111-111111111111', { rating: 'up' })
    const malformed = await patch('nope', { rating: 'up' })
    expect(unknown.statusCode).toBe(404)
    expect(malformed.statusCode).toBe(404)
    expect(malformed.json().message).toBe(unknown.json().message)
  })

  it.each([
    ['empty body', {}],
    ['unknown rating', { rating: 'meh' }],
    ['unknown reason', { rating: 'down', reason: 'rude' }],
    ['reason without a thumbs-down', { rating: 'up', reason: 'wrong' }],
    ['free text key', { rating: 'down', comment: 'my plate is AA1234BB' }],
    ['cited_click not a boolean', { cited_click: 'yes' }]
  ])('400 for %s', async (_name, payload) => {
    expect((await patch(KNOWN, payload)).statusCode).toBe(400)
  })

  it('accepts a citation click on its own', async () => {
    expect((await patch(KNOWN, { cited_click: true })).statusCode).toBe(204)
  })
})

describe('ChatController (not configured)', () => {
  let nest: NestFastifyApplication
  beforeAll(async () => {
    nest = await app(null)
  })
  afterAll(() => nest.close())

  it('status says disabled and POST answers 503', async () => {
    const status = await nest.inject({ method: 'GET', url: '/api/chat/status' })
    expect(status.json()).toEqual({ enabled: false, reason: 'disabled' })
    const res = await nest.inject({ method: 'POST', url: '/api/chat', payload: body('hi') })
    expect(res.statusCode).toBe(503)
  })
})
