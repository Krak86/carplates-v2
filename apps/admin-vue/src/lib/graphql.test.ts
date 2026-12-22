import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { MakesDocument } from '@/graphql/generated'
import type { MakesQuery } from '@/graphql/generated'
import { GraphqlError, fetchGraphql } from '@/lib/graphql'
import { makesQuerySchema } from '@/lib/makes'
import { stubFetch } from '@/test/cms'
import { jsonResponse } from '@/test/session'

afterEach(() => {
  vi.unstubAllGlobals()
})

const data: MakesQuery = { makes: [{ id: 'bmw', name: 'BMW', cars: 10, modelCount: 3 }] }
const run = () => fetchGraphql(MakesDocument, makesQuerySchema)

describe('fetchGraphql', () => {
  it('posts the printed document to /api/graphql and returns the validated data', async () => {
    const mock = stubFetch(() => jsonResponse({ data }))
    await expect(run()).resolves.toEqual(data)
    const [url, init] = mock.mock.calls[0] ?? []
    expect(url).toBe('/api/graphql')
    expect(init?.method).toBe('POST')
    expect(init?.credentials).toBe('same-origin')
    const sent = JSON.parse(init?.body as string) as { query: string }
    expect(sent.query).toContain('query Makes')
    expect(sent.query).toContain('modelCount')
  })

  it.each([
    ['a network failure', () => Promise.reject(new TypeError('offline')), 'network', undefined],
    ['an HTTP error without a body', () => Promise.resolve(new Response('nope', { status: 502 })), 'status', 502],
    [
      'an HTTP error with a GraphQL body',
      () => Promise.resolve(jsonResponse({ errors: [{ message: 'x' }] }, 500)),
      'graphql',
      500
    ],
    [
      'GraphQL errors on a 200',
      () => Promise.resolve(jsonResponse({ data: null, errors: [{ message: 'x' }] })),
      'graphql',
      200
    ],
    ['data of another shape', () => Promise.resolve(jsonResponse({ data: { makes: [{ id: 1 }] } })), 'schema', 200],
    ['a body that is not JSON', () => Promise.resolve(new Response('<html>', { status: 200 })), 'schema', 200]
  ])('fails with a GraphqlError on %s', async (_name, answer, kind, status) => {
    vi.stubGlobal('fetch', vi.fn(answer))
    const error = await run().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(GraphqlError)
    expect(error).toMatchObject({ kind, status })
  })

  it('lets an abort through unchanged', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new DOMException('aborted', 'AbortError')))
    )
    await expect(run()).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('does not put response content in the error message', async () => {
    stubFetch(() => jsonResponse({ data: { makes: [{ secret: 'token-123' }] } }))
    const error = await run().catch((e: unknown) => e)
    expect((error as Error).message).not.toContain('token-123')
    expect(z.string().safeParse((error as Error).message).success).toBe(true)
  })
})
