import type { AddressInfo } from 'node:net'
import { WsAdapter } from '@nestjs/platform-ws'
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import type { ServerMessage } from '@carplates/shared'

import { AdminGuard } from '../auth/session.guard.js'
import { RaceModule } from './race.module.js'

let app: NestFastifyApplication | undefined

afterEach(async () => {
  await app?.close()
  app = undefined
})

/** The real stack: Nest + Fastify + `WsAdapter` on an ephemeral port, a real `ws` client, in-memory store. */
async function boot(): Promise<string> {
  const moduleRef = await Test.createTestingModule({ imports: [RaceModule] })
    .overrideGuard(AdminGuard)
    .useValue({ canActivate: () => true })
    .compile()
  app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter())
  app.useWebSocketAdapter(new WsAdapter(app))
  await app.listen({ port: 0, host: '127.0.0.1' })
  const { port } = app.getHttpServer().address() as AddressInfo
  return `ws://127.0.0.1:${port}/api/race/ws`
}

function open(url: string): Promise<{ ws: WebSocket; messages: ServerMessage[] }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url)
    const messages: ServerMessage[] = []
    ws.on('message', data => messages.push(JSON.parse(data.toString()) as ServerMessage))
    ws.on('open', () => resolve({ ws, messages }))
    ws.on('error', reject)
  })
}

const until = async (check: () => boolean): Promise<void> => {
  for (let i = 0; i < 100 && !check(); i++) await new Promise(r => setTimeout(r, 20))
  expect(check()).toBe(true)
}

describe('race gateway wiring', () => {
  it('answers hello with welcome + lobby, and ping with pong, on /api/race/ws', async () => {
    const url = await boot()
    const { ws, messages } = await open(url)
    ws.send(JSON.stringify({ t: 'hello', car: { body: 'sedan', color: 'red' } }))
    await until(() => messages.some(m => m.t === 'lobby'))
    expect(messages.map(m => m.t)).toEqual(['welcome', 'lobby'])
    ws.send(JSON.stringify({ t: 'ping' }))
    await until(() => messages.some(m => m.t === 'pong'))
    ws.close()
  })

  it('answers a malformed frame with bad-message and a frame before hello with not-joined', async () => {
    const url = await boot()
    const { ws, messages } = await open(url)
    ws.send('not json')
    ws.send(JSON.stringify({ t: 'reroll' }))
    await until(() => messages.length === 2)
    expect(messages).toEqual([
      { t: 'error', code: 'bad-message' },
      { t: 'error', code: 'not-joined' }
    ])
    ws.close()
  })

  it('does not upgrade other paths', async () => {
    const url = await boot()
    await expect(open(url.replace('/api/race/ws', '/api/other'))).rejects.toBeDefined()
  })
})
