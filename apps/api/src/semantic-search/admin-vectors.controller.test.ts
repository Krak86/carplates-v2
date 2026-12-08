import { UnauthorizedException } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminGuard, SessionGuard } from '../auth/session.guard.js'
import { AdminVectorsController } from './admin-vectors.controller.js'
import { AdminVectorsService } from './admin-vectors.service.js'

const vectors = {
  inspect: vi.fn(async () => ({ hits: [], ilike: [] })),
  misses: vi.fn(async () => ({ misses: [] }))
}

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

describe('AdminVectorsController over HTTP', () => {
  let app: NestFastifyApplication
  const admin = { 'x-test-user': 'admin-1', 'x-test-role': 'admin' }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminVectorsController],
      providers: [
        { provide: AdminVectorsService, useValue: vectors },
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

  it('401 when signed out and 403 for a non-admin, without embedding or reading', async () => {
    for (const url of ['/api/admin/vectors?q=abc&lang=en', '/api/admin/vectors/misses']) {
      expect((await app.inject({ method: 'GET', url })).statusCode).toBe(401)
      const user = { 'x-test-user': 'u1', 'x-test-role': 'user' }
      expect((await app.inject({ method: 'GET', url, headers: user })).statusCode).toBe(403)
    }
    expect(vectors.inspect).not.toHaveBeenCalled()
    expect(vectors.misses).not.toHaveBeenCalled()
  })

  it('serves an admin with no-store and passes the parsed query', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/vectors?q=%20what%20%20is%20AA&lang=en&source=help&limit=5',
      headers: admin
    })
    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(vectors.inspect).toHaveBeenCalledWith({ q: 'what is AA', lang: 'en', source: 'help', limit: 5 })
    const misses = await app.inject({ method: 'GET', url: '/api/admin/vectors/misses', headers: admin })
    expect(misses.statusCode).toBe(200)
    expect(misses.headers['cache-control']).toBe('no-store')
  })

  it('rejects bad params with 400', async () => {
    for (const qs of [
      'lang=en',
      'q=a&lang=en',
      'q=abc',
      'q=abc&lang=de',
      'q=abc&lang=en&source=x',
      'q=abc&lang=en&limit=21'
    ]) {
      const res = await app.inject({ method: 'GET', url: `/api/admin/vectors?${qs}`, headers: admin })
      expect(res.statusCode, qs).toBe(400)
    }
    expect(vectors.inspect).not.toHaveBeenCalled()
  })
})
