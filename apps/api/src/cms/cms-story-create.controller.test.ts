import { UnauthorizedException } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminGuard, SessionGuard } from '@/auth/session.guard.js'

import { CmsStoryCreateController } from './cms-story-create.controller.js'
import { CmsStoryCreateService } from './cms-story-create.service.js'

const stories = { create: vi.fn(async () => ({ documentId: 'doc123' })) }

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

const URL_PATH = '/api/admin/cms/data-stories'
const body = { title: 'Toyota in Ukraine', slug: 'toyota', brandSlug: 'toyota' }

describe('CmsStoryCreateController over HTTP', () => {
  let app: NestFastifyApplication
  const admin = { 'x-test-user': 'admin-1', 'x-test-role': 'admin' }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [CmsStoryCreateController],
      providers: [
        { provide: CmsStoryCreateService, useValue: stories },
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
    expect((await app.inject({ method: 'POST', url: URL_PATH, payload: body })).statusCode).toBe(401)
    const user = { 'x-test-user': 'u1', 'x-test-role': 'user' }
    expect((await app.inject({ method: 'POST', url: URL_PATH, payload: body, headers: user })).statusCode).toBe(403)
    expect(stories.create).not.toHaveBeenCalled()
  })

  it('creates for an admin: 201, no-store, the parsed body reaches the service', async () => {
    const res = await app.inject({ method: 'POST', url: URL_PATH, payload: body, headers: admin })
    expect(res.statusCode).toBe(201)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.json()).toEqual({ documentId: 'doc123' })
    expect(stories.create).toHaveBeenCalledWith(body)
  })

  it('400 for unknown fields and out-of-range values, never reaching the CMS', async () => {
    for (const payload of [
      {},
      { ...body, locale: 'en' },
      { ...body, status: 'published' },
      { ...body, slug: '../admin' },
      { ...body, slug: 'Upper' },
      { ...body, title: 'x'.repeat(161) },
      { ...body, summary: 'x'.repeat(401) },
      { ...body, brandSlug: 'not a slug' }
    ]) {
      const res = await app.inject({ method: 'POST', url: URL_PATH, payload, headers: admin })
      expect(res.statusCode, JSON.stringify(payload)).toBe(400)
    }
    expect(stories.create).not.toHaveBeenCalled()
  })
})
