import { APP_GUARD } from '@nestjs/core'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { ThrottlerModule } from '@nestjs/throttler'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppThrottlerGuard } from '../common/app-throttler.guard.js'
import { MCP_THROTTLE } from '../common/throttle.js'
import { McpController } from './mcp.controller.js'
import { McpService } from './mcp.service.js'

const flags = vi.hoisted(() => ({ mcpEnabled: true }))

vi.mock(import('../env.js'), async importOriginal => {
  const actual = await importOriginal<typeof import('../env.js')>()
  return {
    ...actual,
    loadEnv: () =>
      ({
        MCP_ENABLED: flags.mcpEnabled,
        PUBLIC_SITE_URL: 'https://carsua.app',
        NODE_ENV: 'test',
        THROTTLE_DISABLED: false
      }) as never
  }
})

const handle = vi.fn(() => Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result: {} })))
const rpc = { jsonrpc: '2.0', id: 1, method: 'ping' }

async function app(): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ThrottlerModule.forRoot({
        throttlers: [
          { name: 'medium', ttl: 60_000, limit: 150 },
          { name: 'long', ttl: 3_600_000, limit: 1_500 }
        ]
      })
    ],
    controllers: [McpController],
    providers: [
      { provide: McpService, useValue: { handle } },
      { provide: APP_GUARD, useClass: AppThrottlerGuard }
    ]
  }).compile()
  const nest = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter())
  await nest.init()
  await nest.getHttpAdapter().getInstance().ready()
  return nest
}

describe('McpController', () => {
  let nest: NestFastifyApplication | undefined
  afterEach(async () => {
    flags.mcpEnabled = true
    handle.mockClear()
    await nest?.close()
  })

  it('answers a JSON-RPC POST through the service', async () => {
    nest = await app()
    const res = await nest.inject({ method: 'POST', url: '/api/mcp', payload: rpc })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ jsonrpc: '2.0', id: 1, result: {} })
    expect(handle).toHaveBeenCalledTimes(1)
  })

  it('is 404 for POST, GET and DELETE when MCP_ENABLED is false, and never reaches the service', async () => {
    flags.mcpEnabled = false
    nest = await app()
    for (const method of ['POST', 'GET', 'DELETE'] as const) {
      const res = await nest.inject({ method, url: '/api/mcp', payload: method === 'POST' ? rpc : undefined })
      expect(res.statusCode).toBe(404)
    }
    expect(handle).not.toHaveBeenCalled()
  })

  it('answers GET with 405 (no server stream in stateless mode)', async () => {
    nest = await app()
    expect((await nest.inject({ method: 'GET', url: '/api/mcp' })).statusCode).toBe(405)
  })

  it('answers 429 once the per-minute MCP limit is spent', async () => {
    nest = await app()
    const { limit } = MCP_THROTTLE.medium
    for (let i = 0; i < limit; i++) {
      expect((await nest.inject({ method: 'POST', url: '/api/mcp', payload: rpc })).statusCode).toBe(200)
    }
    const res = await nest.inject({ method: 'POST', url: '/api/mcp', payload: rpc })
    expect(res.statusCode).toBe(429)
    expect(handle).toHaveBeenCalledTimes(limit)
  })
})
