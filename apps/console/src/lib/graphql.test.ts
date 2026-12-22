import { gql } from '@apollo/client'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { createApolloClient, runMutation, runQuery } from '@/lib/graphql'

const config = { apiUrl: 'https://carsua.app', serviceToken: 't'.repeat(32) }
const query = gql`
  query DataStatus {
    dataStatus {
      total
    }
  }
`
const schema = z.object({ dataStatus: z.object({ total: z.number() }) })

const gqlResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

function setup(respond: () => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => respond())
  return { fetchMock, client: createApolloClient(config, fetchMock as typeof fetch) }
}

const lastCall = (fetchMock: ReturnType<typeof setup>['fetchMock']) => {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  return { url: String(url), init, headers: new Headers(init.headers) }
}

describe('createApolloClient + runQuery', () => {
  it('POSTs to /api/graphql with the token, and returns Zod-parsed data', async () => {
    const { fetchMock, client } = setup(() => gqlResponse({ data: { dataStatus: { total: 7 } } }))
    expect(await runQuery(client, { query, schema })).toEqual({ dataStatus: { total: 7 } })
    const { url, init, headers } = lastCall(fetchMock)
    expect(url).toBe('https://carsua.app/api/graphql')
    expect(init.method).toBe('POST')
    expect(headers.get('x-service-token')).toBe(config.serviceToken)
    expect(headers.has('x-acting-email')).toBe(false)
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('adds the acting email for one operation only', async () => {
    const { fetchMock, client } = setup(() => gqlResponse({ data: { dataStatus: { total: 1 } } }))
    await runQuery(client, { query, schema, actingEmail: 'admin@example.com' })
    expect(lastCall(fetchMock).headers.get('x-acting-email')).toBe('admin@example.com')
    expect(lastCall(fetchMock).headers.get('x-service-token')).toBe(config.serviceToken)
    await runQuery(client, { query, schema })
    expect(lastCall(fetchMock).headers.has('x-acting-email')).toBe(false)
  })

  it('does not cache between operations', async () => {
    const { fetchMock, client } = setup(() => gqlResponse({ data: { dataStatus: { total: 1 } } }))
    await runQuery(client, { query, schema })
    await runQuery(client, { query, schema })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('refuses a malformed acting email before any request', async () => {
    const { fetchMock, client } = setup(() => gqlResponse({ data: null }))
    await expect(runQuery(client, { query, schema, actingEmail: 'nope' })).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws ApiError on a GraphQL error, an HTTP error or a body that fails the schema', async () => {
    const cases = [
      () => gqlResponse({ errors: [{ message: 'Unauthorized' }], data: null }),
      () => gqlResponse({ errors: [{ message: 'boom' }] }, 500),
      () => gqlResponse({ data: { dataStatus: { total: 'many' } } })
    ]
    for (const respond of cases) {
      const { client } = setup(respond)
      await expect(runQuery(client, { query, schema })).rejects.toMatchObject({ name: 'ApiError' })
    }
  })

  it('throws ApiError when the network fails, without leaking the cause', async () => {
    const { client } = setup(() => {
      throw new TypeError(`fetch failed ${config.serviceToken}`)
    })
    const error = await runQuery(client, { query, schema }).catch(e => e)
    expect(error).toMatchObject({ name: 'ApiError', message: 'GraphQL request failed' })
  })
})

describe('runMutation', () => {
  const mutation = gql`
    mutation Review($title: String!) {
      reviewWikiCandidate(title: $title) {
        decision
      }
    }
  `
  const mutationSchema = z.object({ reviewWikiCandidate: z.object({ decision: z.string() }) })
  const ok = () => gqlResponse({ data: { reviewWikiCandidate: { decision: 'REJECTED' } } })

  it('POSTs the mutation with the token and the acting email, and returns Zod-parsed data', async () => {
    const { fetchMock, client } = setup(ok)
    const data = await runMutation(client, {
      mutation,
      schema: mutationSchema,
      variables: { title: 'File:A.jpg' },
      actingEmail: 'admin@example.com'
    })
    expect(data).toEqual({ reviewWikiCandidate: { decision: 'REJECTED' } })
    const { init, headers } = lastCall(fetchMock)
    expect(headers.get('x-service-token')).toBe(config.serviceToken)
    expect(headers.get('x-acting-email')).toBe('admin@example.com')
    expect(JSON.parse(String(init.body))).toMatchObject({ variables: { title: 'File:A.jpg' } })
  })

  it('refuses a malformed acting email before any request', async () => {
    const { fetchMock, client } = setup(ok)
    await expect(runMutation(client, { mutation, schema: mutationSchema, actingEmail: 'nope' })).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws ApiError on a GraphQL error or a body that fails the schema', async () => {
    const cases = [
      () => gqlResponse({ errors: [{ message: 'No such candidate' }], data: null }),
      () => gqlResponse({ data: { reviewWikiCandidate: { decision: 1 } } })
    ]
    for (const respond of cases) {
      const { client } = setup(respond)
      await expect(
        runMutation(client, { mutation, schema: mutationSchema, actingEmail: 'admin@example.com' })
      ).rejects.toMatchObject({ name: 'ApiError' })
    }
  })
})
