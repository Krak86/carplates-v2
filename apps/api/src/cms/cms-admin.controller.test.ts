import { UnauthorizedException } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminGuard, SessionGuard } from '@/auth/session.guard.js'

import { CmsAdminController } from './cms-admin.controller.js'
import { CmsDraftsService } from './cms-drafts.service.js'

const drafts = {
  list: vi.fn(async () => ({ data: [], meta: { pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 } } }))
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

describe('CmsAdminController over HTTP', () => {
  let app: NestFastifyApplication
  const admin = { 'x-test-user': 'admin-1', 'x-test-role': 'admin' }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [CmsAdminController],
      providers: [
        { provide: CmsDraftsService, useValue: drafts },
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

  it('401 when signed out and 403 for a non-admin, without touching the CMS', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/admin/cms/articles' })).statusCode).toBe(401)
    const user = { 'x-test-user': 'u1', 'x-test-role': 'user' }
    expect((await app.inject({ method: 'GET', url: '/api/admin/cms/articles', headers: user })).statusCode).toBe(403)
    expect(drafts.list).not.toHaveBeenCalled()
  })

  it('serves an admin with no-store and the parsed defaults (draft, page 1, 25)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/admin/cms/data-stories', headers: admin })
    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(drafts.list).toHaveBeenCalledWith('data-stories', { status: 'draft', page: 1, pageSize: 25 })
  })

  it('passes a parsed status and pagination through', async () => {
    await app.inject({ method: 'GET', url: '/api/admin/cms/faqs?status=published&page=3&pageSize=1', headers: admin })
    expect(drafts.list).toHaveBeenCalledWith('faqs', { status: 'published', page: 3, pageSize: 1 })
  })

  it('rejects an unknown content type and bad params with 400 (never a Strapi path of the caller choosing)', async () => {
    for (const path of [
      '/api/admin/cms/users',
      '/api/admin/cms/..%2Fadmin',
      '/api/admin/cms/articles?status=archived',
      '/api/admin/cms/articles?pageSize=101',
      '/api/admin/cms/articles?pageSize=0',
      '/api/admin/cms/articles?page=0',
      '/api/admin/cms/articles?page=abc'
    ]) {
      const res = await app.inject({ method: 'GET', url: path, headers: admin })
      expect(res.statusCode, path).toBe(400)
    }
    expect(drafts.list).not.toHaveBeenCalled()
  })
})
