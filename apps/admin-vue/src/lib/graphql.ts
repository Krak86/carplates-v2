import type { TypedDocumentNode } from '@graphql-typed-document-node/core'
import { print } from 'graphql'
import { z } from 'zod'

import { GRAPHQL_URL } from '@/lib/urls'

export type GraphqlErrorKind = 'network' | 'status' | 'schema' | 'graphql'

/** Why a GraphQL call failed. `status` is the HTTP status whenever an answer arrived. The message never carries response content. */
export class GraphqlError extends Error {
  constructor(
    readonly kind: GraphqlErrorKind,
    message: string,
    readonly status?: number
  ) {
    super(message)
    this.name = 'GraphqlError'
  }
}

/** The GraphQL-over-HTTP envelope; `data` is checked against the caller's schema afterwards. */
const envelopeSchema = z.object({
  data: z.unknown().nullish(),
  errors: z.array(z.object({ message: z.string() })).nullish()
})

const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError'

/**
 * Runs one codegen document with a plain `fetch` (no GraphQL client: Vue Query owns caching). `schema` must produce the document's
 * result type, so a field added to the document without a Zod change fails the type check; the response is validated at runtime.
 */
export async function fetchGraphql<TData, TVars extends Record<string, unknown>>(
  document: TypedDocumentNode<TData, TVars>,
  schema: z.ZodType<TData>,
  variables?: TVars,
  signal?: AbortSignal
): Promise<TData> {
  let response: Response
  try {
    response = await fetch(GRAPHQL_URL, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: print(document), variables }),
      signal
    })
  } catch (error) {
    // A cancelled query must stay an abort for Vue Query, not turn into a failure.
    if (isAbort(error)) throw error
    throw new GraphqlError('network', 'The API did not answer')
  }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new GraphqlError(response.ok ? 'schema' : 'status', 'The API did not answer with JSON', response.status)
  }
  const envelope = envelopeSchema.safeParse(body)
  if (!response.ok && !envelope.success)
    throw new GraphqlError('status', `The API answered ${response.status}`, response.status)
  if (!envelope.success) throw new GraphqlError('schema', 'The API answer is not a GraphQL response', response.status)
  if (envelope.data.errors?.length) throw new GraphqlError('graphql', 'The API refused the query', response.status)
  if (!response.ok) throw new GraphqlError('status', `The API answered ${response.status}`, response.status)

  const data = schema.safeParse(envelope.data.data)
  if (!data.success)
    throw new GraphqlError('schema', 'The API answer does not match the expected shape', response.status)
  return data.data
}
