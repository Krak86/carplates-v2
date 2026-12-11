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
  misses: vi.fn(async () => ({ misses: [] })),
  setLabels: vi.fn(async () => ({ updated: 1 })),
  promote: vi.fn(async () => ({ updated: 1 }))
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
    expect(vectors.misses).toHaveBeenCalledWith({ label: 'all', minHits: 1, sort: 'seen', limit: 100 })
  })

  it('parses the triage filters, rejects a bad one', async () => {
    const ok = await app.inject({
      method: 'GET',
      url: '/api/admin/vectors/misses?label=unlabeled&lang=ua&minHits=3&sort=hits',
      headers: admin
    })
    expect(ok.statusCode).toBe(200)
    expect(vectors.misses).toHaveBeenCalledWith({
      label: 'unlabeled',
      lang: 'ua',
      minHits: 3,
      sort: 'hits',
      limit: 100
    })
    expect(
      (await app.inject({ method: 'GET', url: '/api/admin/vectors/misses?label=nope', headers: admin })).statusCode
    ).toBe(400)
  })

  it('guards and validates the label and promote writes', async () => {
    const body = { items: [{ queryNorm: 'q', lang: 'en', label: 'ignore' }] }
    const put = (url: string, payload: unknown, headers?: Record<string, string>) =>
      app.inject({ method: 'PUT', url, payload: payload as object, headers })
    expect((await put('/api/admin/vectors/misses/labels', body)).statusCode).toBe(401)
    expect(
      (await put('/api/admin/vectors/misses/labels', body, { 'x-test-user': 'u', 'x-test-role': 'user' })).statusCode
    ).toBe(403)
    const ok = await put('/api/admin/vectors/misses/labels', body, admin)
    expect(ok.statusCode).toBe(200)
    expect(ok.headers['cache-control']).toBe('no-store')
    expect(vectors.setLabels).toHaveBeenCalledWith(body)
    expect((await put('/api/admin/vectors/misses/labels', { items: [] }, admin)).statusCode).toBe(400)
    expect(
      (await put('/api/admin/vectors/misses/labels', { items: [{ ...body.items[0], label: 'x' }] }, admin)).statusCode
    ).toBe(400)
    const promote = { queryNorm: 'q', lang: 'en', expect: 'help/en/search' }
    expect((await put('/api/admin/vectors/misses/promote', promote, admin)).statusCode).toBe(200)
    expect(vectors.promote).toHaveBeenCalledWith(promote)
    expect((await put('/api/admin/vectors/misses/promote', { ...promote, expect: '' }, admin)).statusCode).toBe(400)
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
