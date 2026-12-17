import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { HttpAdapterHost } from '@nestjs/core'
import { ApolloServer } from '@apollo/server'
import type { FastifyInstance, FastifyRequest } from 'fastify'

import { AuthService } from '../auth/auth.service.js'
import { readSessionCookie } from '../auth/session-cookie.js'
import { CatalogService } from '../catalog/catalog.service.js'
import { loadEnv } from '../env.js'
import { handleGraphql } from './fastify-handler.js'
import { buildSchema } from './schema.js'
import type { GraphqlContext } from './schema.js'

export const GRAPHQL_PATH = '/api/graphql'

/** Owns the Apollo server and the `GET|POST /api/graphql` route; does nothing unless `GRAPHQL_ENABLED`. */
@Injectable()
export class GraphqlService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(GraphqlService.name)
  private server: ApolloServer<GraphqlContext> | null = null

  constructor(
    @Inject(HttpAdapterHost) private readonly adapterHost: HttpAdapterHost,
    @Inject(CatalogService) private readonly catalog: CatalogService,
    @Inject(AuthService) private readonly auth: AuthService
  ) {}

  async onModuleInit(): Promise<void> {
    const env = loadEnv()
    if (!env.GRAPHQL_ENABLED) return
    const server = new ApolloServer<GraphqlContext>({
      schema: buildSchema({ catalog: this.catalog }),
      introspection: env.NODE_ENV !== 'production'
    })
    await server.start()
    this.server = server
    const fastify = this.adapterHost.httpAdapter.getInstance<FastifyInstance>()
    const handler = (req: FastifyRequest, reply: Parameters<typeof handleGraphql>[2]): Promise<unknown> =>
      handleGraphql(server, req, reply, r => this.context(r))
    fastify.get(GRAPHQL_PATH, handler)
    fastify.post(GRAPHQL_PATH, handler)
    this.log.log(`GraphQL on ${GRAPHQL_PATH}`)
  }

  async onModuleDestroy(): Promise<void> {
    await this.server?.stop()
  }

  private async context(req: FastifyRequest): Promise<GraphqlContext> {
    const token = readSessionCookie(req.headers.cookie)
    const session = token ? await this.auth.resolveSession(token) : null
    return { sessionUser: session?.user ?? null }
  }
}
