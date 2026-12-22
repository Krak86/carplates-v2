import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { HttpAdapterHost } from '@nestjs/core'
import { ThrottlerStorage } from '@nestjs/throttler'
import { ApolloServer } from '@apollo/server'
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled'
import { jobRuns, listPendingWikiCandidates, reviewWikiCandidate } from '@carplates/db'
import { desc, eq } from 'drizzle-orm'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { AuthService } from '../auth/auth.service.js'
import { readSessionCookie } from '../auth/session-cookie.js'
import { readActingEmail } from '../common/acting-email.js'
import { CaRecallsService } from '../ca-recalls/ca-recalls.service.js'
import { CatalogService } from '../catalog/catalog.service.js'
import { GRAPHQL_THROTTLE } from '../common/throttle.js'
import { DataStatusService } from '../data-status/data-status.service.js'
import { DbService } from '../db/db.service.js'
import { serviceTokenMatches } from '../common/service-token.guard.js'
import { MailQueueService } from '../mail/mail-queue.service.js'
import { loadEnv } from '../env.js'
import { PlateService } from '../plate/plate.service.js'
import { StatsService } from '../stats/stats.service.js'
import { formatGraphqlError } from './errors.js'
import { handleGraphql } from './fastify-handler.js'
import { insertJobRequest, listJobRequests } from './job-requests.js'
import { queryLimitsRule } from './limits.js'
import { createLoaders } from './loaders.js'
import { buildSchema } from './schema.js'
import type { GraphqlContext, SchemaDeps } from './schema.js'

/** Owns the Apollo server and the `GET|POST /api/graphql` Fastify route (no `@Res()` in Nest, so no controller). Does nothing unless `GRAPHQL_ENABLED`. */
@Injectable()
export class GraphqlService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(GraphqlService.name)
  private server: ApolloServer<GraphqlContext> | null = null

  constructor(
    @Inject(HttpAdapterHost) private readonly adapterHost: HttpAdapterHost,
    @Inject(ThrottlerStorage) private readonly throttle: ThrottlerStorage,
    @Inject(DbService) private readonly db: DbService,
    @Inject(DataStatusService) private readonly dataStatus: DataStatusService,
    @Inject(MailQueueService) private readonly mailQueue: MailQueueService,
    @Inject(CatalogService) private readonly catalog: CatalogService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PlateService) private readonly plate: PlateService,
    @Inject(StatsService) private readonly stats: StatsService,
    @Inject(CaRecallsService) private readonly recalls: CaRecallsService
  ) {}

  async onModuleInit(): Promise<void> {
    const env = loadEnv()
    if (!env.GRAPHQL_ENABLED) return
    const server = new ApolloServer<GraphqlContext>({
      schema: buildSchema(this.deps()),
      introspection: env.NODE_ENV !== 'production',
      validationRules: [queryLimitsRule],
      // No stack traces in any environment: a public endpoint.
      includeStacktraceInErrorResponses: false,
      formatError: formatGraphqlError,
      // The default landing page in development embeds Apollo Sandbox (third-party scripts, blocked by our CSP anyway).
      plugins: [ApolloServerPluginLandingPageDisabled()]
    })
    await server.start()
    this.server = server
    const fastify = this.adapterHost.httpAdapter.getInstance<FastifyInstance>()
    const opts = { preHandler: (req: FastifyRequest, reply: FastifyReply): Promise<void> => this.limit(req, reply) }
    fastify.get('/api/graphql', opts, (req: FastifyRequest, reply: FastifyReply) => this.handle(req, reply))
    fastify.post('/api/graphql', opts, (req: FastifyRequest, reply: FastifyReply) => this.handle(req, reply))
    this.log.log('GraphQL on /api/graphql')
  }

  async onModuleDestroy(): Promise<void> {
    await this.server?.stop()
  }

  /** Route-level throttle (a bare Fastify route is outside Nest's guards): same storage and per-IP key as `AppThrottlerGuard`. */
  private async limit(req: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { limit, ttl } = GRAPHQL_THROTTLE.medium
    const rec = await this.throttle.increment(`graphql:${req.ip}`, ttl, limit, 0, 'graphql')
    if (rec.totalHits > limit) {
      void reply.header('Retry-After', String(rec.timeToExpire)).status(429)
      return reply.send({ errors: [{ message: 'Too many requests' }] })
    }
  }

  private handle(req: FastifyRequest, reply: FastifyReply): Promise<string> {
    if (!this.server) throw new Error('GraphQL is not enabled')
    return handleGraphql(this.server, req, reply, r => this.context(r))
  }

  private deps(): SchemaDeps {
    return {
      catalog: this.catalog,
      plate: this.plate,
      stats: this.stats,
      recalls: this.recalls,
      admin: {
        dataStatus: () => this.dataStatus.get(),
        queueStatus: () => this.mailQueue.status(),
        jobRuns: (job, limit) =>
          this.db.db
            .select()
            .from(jobRuns)
            .where(job ? eq(jobRuns.job, job) : undefined)
            .orderBy(desc(jobRuns.startedAt))
            .limit(limit),
        requestJob: async (job, requestedBy) => {
          const row = await insertJobRequest(this.db.db, job, requestedBy)
          // Audit line: who queued what, and when (the row has the time too).
          this.log.log(`job request: ${job} by ${requestedBy} -> ${row ? `#${String(row.id)}` : 'already active'}`)
          return row
        },
        jobRequests: limit => listJobRequests(this.db.db, limit),
        wikiCandidateQueue: limit => listPendingWikiCandidates(this.db.db, limit),
        reviewWikiCandidate: async (key, decision, reviewedBy) => {
          const row = await reviewWikiCandidate(this.db.db, key, decision, reviewedBy)
          // Audit line: who decided what, and when (the row has the time too).
          this.log.log(
            `wiki review: ${decision} ${key.brand}/${key.model}/${key.title} by ${reviewedBy} -> ${row ? 'stored' : 'unknown candidate'}`
          )
          return row
        }
      }
    }
  }

  private async context(req: FastifyRequest): Promise<GraphqlContext> {
    const token = readSessionCookie(req.headers.cookie)
    const session = token ? await this.auth.resolveSession(token) : null
    const sessionUser = session?.user ?? null
    const viaServiceToken = serviceTokenMatches(req.headers['x-service-token'], loadEnv().CONSOLE_SERVICE_TOKEN)
    const isAdmin = sessionUser?.role === 'admin' || viaServiceToken
    const actingEmail = readActingEmail(req.headers['x-acting-email'], viaServiceToken)
    return { sessionUser, loaders: createLoaders(this.deps()), isAdmin, actingEmail }
  }
}
