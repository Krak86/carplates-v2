import { UnauthorizedException } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminGuard, SessionGuard } from '../auth/session.guard.js'
import { ChatQualityController } from './chat-quality.controller.js'
import { ChatQualityService } from './chat-quality.service.js'

const service = { quality: vi.fn(async () => ({ days: 30, totals: {}, byDay: [], errorsByDay: [], downvoted: [] })) }

/** Stands in for SessionGuard: user id + role come from headers, no header = signed out. */
const fakeSession = {
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string>; sessionUser?: unknown }>()
    const id = req.headers['x-test-user']
    if (!id) throw new UnauthorizedException('Sign-in required')
    req.sessionUser = { id, role: req.headers['x-test-role'] ?? 'user' }
    return true
  }
}

describe('ChatQualityController over HTTP', () => {
  let app: NestFastifyApplication
  const admin = { 'x-test-user': 'admin-1', 'x-test-role': 'admin' }
  const get = (url: string, headers?: Record<string, string>) => app.inject({ method: 'GET', url, headers })

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ChatQualityController],
      providers: [
        { provide: ChatQualityService, useValue: service },
        AdminGuard,
        { provide: SessionGuard, useValue: fakeSession }
      ]
    }).compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter())
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
  })
  afterAll(async () => app.close())
  beforeEach(() => vi.clearAllMocks())

  it('401 when signed out, 403 for a non-admin, nothing read', async () => {
    expect((await get('/api/admin/chat-quality')).statusCode).toBe(401)
    expect((await get('/api/admin/chat-quality', { 'x-test-user': 'u1', 'x-test-role': 'user' })).statusCode).toBe(403)
    expect(service.quality).not.toHaveBeenCalled()
  })

  it('serves an admin no-store with the default window', async () => {
    const res = await get('/api/admin/chat-quality', admin)
    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(service.quality).toHaveBeenCalledWith({ days: 30 })
  })

  it('parses days and rejects values outside 1-90', async () => {
    expect((await get('/api/admin/chat-quality?days=7', admin)).statusCode).toBe(200)
    expect(service.quality).toHaveBeenCalledWith({ days: 7 })
    for (const days of ['0', '91', 'x', '1.5']) {
      expect((await get(`/api/admin/chat-quality?days=${days}`, admin)).statusCode).toBe(400)
    }
  })
})
