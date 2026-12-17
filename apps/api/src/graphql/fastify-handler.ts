import { HeaderMap } from '@apollo/server'
import type { ApolloServer } from '@apollo/server'
import type { FastifyReply, FastifyRequest } from 'fastify'

import type { GraphqlContext } from './schema.js'

/**
 * Apollo Server 6 ↔ Fastify, by hand (no `@as-integrations/fastify` for AS6 yet): request → `executeHTTPGraphQLRequest` → reply.
 * `contextFor` runs only for a request that gets as far as execution.
 */
export async function handleGraphql(
  server: ApolloServer<GraphqlContext>,
  req: FastifyRequest,
  reply: FastifyReply,
  contextFor: (req: FastifyRequest) => Promise<GraphqlContext>
): Promise<FastifyReply> {
  const headers = new HeaderMap()
  for (const [key, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value)
  }
  const url = new URL(req.url, 'http://localhost')

  const result = await server.executeHTTPGraphQLRequest({
    httpGraphQLRequest: {
      method: req.method.toUpperCase(),
      headers,
      search: url.search,
      body: req.body
    },
    context: () => contextFor(req)
  })

  for (const [key, value] of result.headers) void reply.header(key, value)
  void reply.status(result.status ?? 200)
  if (result.body.kind === 'complete') return reply.send(result.body.string)
  // Incremental delivery (@defer/@stream) is not enabled; fail loudly rather than stream by accident.
  return reply.status(500).send('Incremental delivery is not supported')
}
