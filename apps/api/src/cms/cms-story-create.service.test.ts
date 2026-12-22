import { BadGatewayException, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminStoryDraftRequest } from '@carplates/shared'

import { buildStoryCreateBody, CmsStoryCreateService } from './cms-story-create.service.js'

const env = vi.hoisted(() => ({}) as { CMS_URL?: string; CMS_STORY_CREATE_TOKEN?: string; CMS_DRAFTS_TOKEN?: string })
vi.mock(import('@/env.js'), async importOriginal => ({
  ...(await importOriginal<typeof import('@/env.js')>()),
  loadEnv: () => env as never
}))

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const request: AdminStoryDraftRequest = {
  title: 'Toyota in Ukraine',
  slug: 'toyota',
  summary: 'The biggest make.',
  brandSlug: 'toyota',
  stats: [{ label: 'Registered cars', value: '12,345', unit: 'cars' }]
}

describe('buildStoryCreateBody', () => {
  it('wraps the known fields in `data` and tags each stat with its component', () => {
    expect(buildStoryCreateBody(request)).toEqual({
      data: {
        title: 'Toyota in Ukraine',
        slug: 'toyota',
        summary: 'The biggest make.',
        brandSlug: 'toyota',
        blocks: [{ __component: 'blocks.stat', label: 'Registered cars', value: '12,345', unit: 'cars' }]
      }
    })
  })

  it('leaves out what was not given (no empty blocks array, no undefined keys)', () => {
    expect(buildStoryCreateBody({ title: 'T', slug: 't', stats: [] })).toEqual({ data: { title: 'T', slug: 't' } })
  })
})

describe('CmsStoryCreateService', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    env.CMS_URL = 'http://cms:1337'
    env.CMS_STORY_CREATE_TOKEN = 'create-only-token'
    env.CMS_DRAFTS_TOKEN = 'read-only-token'
  })
  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('answers 503 without a base URL or without the create token, and never calls out', async () => {
    for (const unset of ['CMS_URL', 'CMS_STORY_CREATE_TOKEN'] as const) {
      env.CMS_URL = 'http://cms:1337'
      env.CMS_STORY_CREATE_TOKEN = 'create-only-token'
      env[unset] = undefined
      await expect(new CmsStoryCreateService().create(request)).rejects.toBeInstanceOf(ServiceUnavailableException)
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not fall back to the drafts token', async () => {
    env.CMS_STORY_CREATE_TOKEN = undefined
    await expect(new CmsStoryCreateService().create(request)).rejects.toBeInstanceOf(ServiceUnavailableException)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('POSTs a draft in the default locale to the fixed path with the create token, and returns the document id only', async () => {
    fetchMock.mockResolvedValue(
      json({ data: { id: 5, documentId: 'doc123', title: 'Toyota in Ukraine' }, meta: {} }, 201)
    )
    await expect(new CmsStoryCreateService().create(request)).resolves.toEqual({ documentId: 'doc123' })

    const [target, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
    expect(target.origin + target.pathname).toBe('http://cms:1337/api/data-stories')
    expect(target.searchParams.get('locale')).toBe('uk')
    expect(target.searchParams.get('status')).toBe('draft')
    expect(target.href).not.toContain('create-only-token')
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer create-only-token',
      'Content-Type': 'application/json'
    })
    expect(JSON.parse(init.body as string)).toEqual(buildStoryCreateBody(request))
  })

  it('answers 422 when Strapi rejects the story (a taken slug), without echoing Strapi content', async () => {
    fetchMock.mockResolvedValue(
      json({ error: { status: 400, message: 'This attribute must be unique: create-only-token' } }, 400)
    )
    const err = await new CmsStoryCreateService().create(request).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(UnprocessableEntityException)
    expect(JSON.stringify((err as UnprocessableEntityException).getResponse())).not.toContain('unique')
  })

  it('answers 502 for a refused token, a network failure and a malformed answer', async () => {
    const bad: Array<() => void> = [
      () => fetchMock.mockResolvedValueOnce(json({ error: { message: 'Forbidden: create-only-token' } }, 403)),
      () => fetchMock.mockRejectedValueOnce(new TypeError('connect ECONNREFUSED 10.0.0.1:1337')),
      () => fetchMock.mockResolvedValueOnce(json({ data: { id: 5 } }))
    ]
    for (const arrange of bad) {
      arrange()
      const err = await new CmsStoryCreateService().create(request).catch((e: unknown) => e)
      expect(err).toBeInstanceOf(BadGatewayException)
      expect(JSON.stringify((err as BadGatewayException).getResponse())).not.toContain('create-only-token')
    }
  })
})
