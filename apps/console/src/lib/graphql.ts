import 'server-only'

import { ApolloClient, HttpLink, InMemoryCache } from '@apollo/client'
import type { DocumentNode } from 'graphql'
import type { z } from 'zod'

import { actingHeaders, ApiError, graphqlUrl, serviceHeaders } from '@/lib/api'
import type { ApiConfig } from '@/lib/api'

const GRAPHQL_TIMEOUT_MS = 10_000

/** `fetch` that gives up after the timeout, also when Apollo passes its own abort signal. */
function withTimeout(fetchImpl: typeof fetch): typeof fetch {
  return (input, init) => {
    const timeout = AbortSignal.timeout(GRAPHQL_TIMEOUT_MS)
    return fetchImpl(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout })
  }
}

/**
 * The console's Apollo Client for one request: HTTP link to `/api/graphql` with the service token on every operation
 * (the API treats it as the admin scope). No cache between operations: the data is the admin's, fresh per request.
 */
export function createApolloClient(config: ApiConfig, fetchImpl: typeof fetch = fetch) {
  return new ApolloClient({
    cache: new InMemoryCache(),
    defaultOptions: { query: { fetchPolicy: 'no-cache' } },
    link: new HttpLink({
      uri: graphqlUrl(config.apiUrl),
      headers: serviceHeaders(config),
      fetch: withTimeout(fetchImpl)
    })
  })
}

export type GraphqlQuery<S extends z.ZodType> = {
  query: DocumentNode
  /** The shape of `data`: GraphQL responses cross a boundary like any other, so they are parsed. */
  schema: S
  variables?: Record<string, unknown>
  /** The signed-in admin behind the call (audit); leave out for shared reads (a `use cache` function has no session). */
  actingEmail?: string
}

/** Runs one query and returns `data` parsed by `schema`. Throws `ApiError` on a transport or GraphQL error, or a body that fails the schema. */
export async function runQuery<S extends z.ZodType>(
  client: ApolloClient,
  { query, schema, variables, actingEmail }: GraphqlQuery<S>
): Promise<z.output<S>> {
  const context = actingEmail === undefined ? undefined : { headers: actingHeaders(actingEmail) }
  let data: unknown
  try {
    const result = await client.query({ query, variables, context })
    if (result.error) throw result.error
    data = result.data
  } catch (error) {
    throw new ApiError(
      error instanceof Error && error.name === 'TimeoutError' ? 'request timed out' : 'GraphQL request failed'
    )
  }
  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new ApiError('unexpected response body')
  return parsed.data
}
