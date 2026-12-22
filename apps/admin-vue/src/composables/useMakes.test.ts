import { afterEach, describe, expect, it, vi } from 'vitest'

import { useMakes } from '@/composables/useMakes'
import { stubFetch } from '@/test/cms'
import { withQuery } from '@/test/query'
import { jsonResponse } from '@/test/session'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useMakes', () => {
  it('loads the makes through the GraphQL endpoint', async () => {
    const makes = [{ id: 'bmw', name: 'BMW', cars: 5, modelCount: 2 }]
    const fetchMock = stubFetch(() => jsonResponse({ data: { makes } }))
    const { result } = withQuery(() => useMakes())
    await vi.waitFor(() => {
      expect(result.data.value).toEqual(makes)
    })
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/graphql')
  })

  it('reports a schema failure as an error', async () => {
    stubFetch(() => jsonResponse({ data: { makes: 'nope' } }))
    const { result } = withQuery(() => useMakes())
    await vi.waitFor(() => {
      expect(result.isError.value).toBe(true)
    })
    expect(result.error.value).toMatchObject({ name: 'GraphqlError', kind: 'schema' })
  })
})
