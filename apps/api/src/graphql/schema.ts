import SchemaBuilder from '@pothos/core'
import ScopeAuthPlugin from '@pothos/plugin-scope-auth'
import type {
  CaRecall,
  CaRecallsResponse,
  CatalogMake,
  CatalogMakeSummary,
  CatalogSibling,
  DataStatusResponse,
  MailQueueStatus,
  PlateLookupResponse,
  RegionBrandStatsResponse,
  SessionUser
} from '@carplates/shared'
import { WIKI_REVIEW_DECISIONS } from '@carplates/db'
import type { WikiPendingPage, WikiReview, WikiReviewDecision } from '@carplates/db'
import { normalizePlate, REQUESTABLE_JOBS } from '@carplates/shared'
import type { RequestableJob } from '@carplates/shared'
import { GraphQLError } from 'graphql'
import type { GraphQLSchema } from 'graphql'

import type { JobRequestRow } from './job-requests.js'
import type { Loaders } from './loaders.js'

/**
 * Per-request GraphQL context: the signed-in user (cookie session) or null, the request-scoped loaders, `isAdmin` (session
 * role `admin`, or a valid `x-service-token` for the Next console) and `actingEmail` (the admin the console acts for, read from
 * `x-acting-email` only when the service token was valid; audit label, grants nothing).
 */
export type GraphqlContext = {
  sessionUser: SessionUser | null
  loaders: Loaders
  isAdmin: boolean
  actingEmail: string | null
}

/** Who to record for an admin write: the session user, else the console's acting admin, else the bare service token. */
export function auditLabel(ctx: Pick<GraphqlContext, 'sessionUser' | 'actingEmail'>): string {
  return ctx.sessionUser?.email ?? ctx.actingEmail ?? 'service-token'
}

/** The admin-view key of a candidate photo (the table's primary key). */
export type WikiCandidateKey = { brand: string; model: string; title: string }

/** One row of `registry.job_runs`, the scheduled-ingest run log. */
export type JobRunRow = {
  id: number
  job: string
  startedAt: Date
  finishedAt: Date | null
  status: string
  exitCode: number | null
  error: string | null
}

/** The Nest services the schema reads, passed in so the schema stays buildable (and testable) without a Nest app. */
export type SchemaDeps = {
  catalog: {
    makes: () => Promise<CatalogMakeSummary[]>
    make: (slug: string) => Promise<CatalogMake | null>
  }
  plate: {
    /** Throws a `NotFoundException` for an unknown plate (the REST contract); the schema turns that into `null`. */
    lookup: (plate: string) => Promise<PlateLookupResponse>
  }
  stats: { regionBrands: () => Promise<RegionBrandStatsResponse> }
  admin: {
    dataStatus: () => Promise<DataStatusResponse>
    queueStatus: () => Promise<MailQueueStatus>
    jobRuns: (job: string | null, limit: number) => Promise<JobRunRow[]>
    /** Queues a manual run; `null` = that job is already queued or running. `requestedBy` is the audit label. */
    requestJob: (job: RequestableJob, requestedBy: string) => Promise<JobRequestRow | null>
    jobRequests: (limit: number) => Promise<JobRequestRow[]>
    /** The wiki photo candidates still waiting for a decision (`ok`, no review row), best first, and how many wait in all. */
    wikiCandidateQueue: (limit: number) => Promise<WikiPendingPage>
    /** Stores or changes one decision; `null` = that key is not an `ok` candidate. `reviewedBy` is the audit label. */
    reviewWikiCandidate: (
      key: WikiCandidateKey,
      decision: WikiReviewDecision,
      reviewedBy: string
    ) => Promise<WikiReview | null>
  }
  recalls: { recalls: (brand: string, model: string) => Promise<CaRecallsResponse> }
}

/** A model plus the display name of its make (the recall data is keyed on names, not slugs). */
type ModelNode = CatalogSibling & { makeName: string }
type RegionNode = RegionBrandStatsResponse['regions'][number]

function isNotFound(e: unknown): boolean {
  return (
    typeof e === 'object' && e !== null && 'getStatus' in e && (e as { getStatus: () => number }).getStatus() === 404
  )
}

/** Builds the schema. `printSchema(buildSchema(...))` is committed as `packages/graphql/schema.graphql`. */
export function buildSchema(deps: SchemaDeps): GraphQLSchema {
  const builder = new SchemaBuilder<{
    Context: GraphqlContext
    AuthScopes: { admin: boolean }
    DefaultFieldNullability: false
  }>({
    // Non-null unless a field says otherwise: a typed contract for codegen clients.
    defaultFieldNullability: false,
    plugins: [ScopeAuthPlugin],
    scopeAuth: { authScopes: (ctx): { admin: boolean } => ({ admin: ctx.isAdmin }) }
  })

  const RecallRef = builder.objectRef<CaRecall>('Recall')
  RecallRef.implement({
    description:
      'A Canadian safety recall campaign (Transport Canada, Open Government Licence - Canada). It says nothing about whether a particular car is affected.',
    fields: t => ({
      code: t.exposeString('code'),
      publishedAt: t.exposeString('publishedAt', { nullable: true, description: 'ISO date, if recorded.' }),
      system: t.exposeString('system', { nullable: true, description: 'Affected system, e.g. Brakes.' }),
      category: t.exposeString('category', { nullable: true }),
      text: t.exposeString('text', { nullable: true, description: "Transport Canada's own English wording." }),
      units: t.exposeInt('units', { nullable: true }),
      years: t.exposeIntList('years', { description: 'Model years the campaign covers (empty = not recorded).' })
    })
  })

  const ModelRef = builder.objectRef<ModelNode>('Model')
  ModelRef.implement({
    description: 'A model page of the catalog.',
    fields: t => ({
      id: t.exposeString('model', { description: 'URL slug, e.g. `3series`.' }),
      name: t.exposeString('modelName'),
      cars: t.exposeInt('n', { description: 'Current passenger cars of the model in the registry.' }),
      recalls: t.field({
        type: [RecallRef],
        description: 'Canadian recall campaigns for the model, newest first (at most 30).',
        resolve: (m, _args, ctx) => ctx.loaders.recalls.load({ brand: m.makeName, model: m.modelName })
      })
    })
  })

  const MakeRef = builder.objectRef<CatalogMakeSummary>('Make')
  MakeRef.implement({
    description: 'A car make of the catalog.',
    fields: t => ({
      id: t.exposeString('make', { description: 'URL slug, e.g. `bmw`.' }),
      name: t.exposeString('makeName'),
      cars: t.exposeInt('n', { description: 'Current passenger cars of the make in the registry.' }),
      modelCount: t.exposeInt('modelCount'),
      models: t.field({
        type: [ModelRef],
        resolve: async (make, _args, ctx) =>
          ((await ctx.loaders.make.load(make.make))?.models ?? []).map(m => ({ ...m, makeName: make.makeName }))
      })
    })
  })

  const BrandCountRef = builder.objectRef<{ brand: string; n: number }>('BrandCount')
  BrandCountRef.implement({
    fields: t => ({ brand: t.exposeString('brand'), cars: t.exposeInt('n') })
  })

  const RegionStatsRef = builder.objectRef<RegionNode>('RegionStats')
  RegionStatsRef.implement({
    description: 'The passenger-car fleet of one plate region and its biggest brands.',
    fields: t => ({
      region: t.exposeString('region'),
      fleet: t.exposeInt('fleet'),
      brands: t.field({ type: [BrandCountRef], resolve: r => r.brands })
    })
  })

  // Same fields the public REST lookup shows, minus the VIN and the owner type: the graph adds no new exposure.
  const PlateLookupRef = builder.objectRef<PlateLookupResponse>('PlateLookup')
  PlateLookupRef.implement({
    description: 'The latest known registration of a plate (the same data as `GET /api/plate/:plate`, without VIN).',
    fields: t => ({
      plate: t.exposeString('plate'),
      region: t.exposeString('region', { nullable: true }),
      brand: t.string({ nullable: true, resolve: p => p.current.brand }),
      model: t.string({ nullable: true, resolve: p => p.current.model }),
      makeYear: t.int({ nullable: true, resolve: p => p.current.makeYear }),
      color: t.string({ nullable: true, resolve: p => p.current.color }),
      fuel: t.string({ nullable: true, resolve: p => p.current.fuel }),
      historyCount: t.exposeInt('historyCount'),
      ownersCount: t.exposeInt('ownersCount'),
      everImported: t.boolean({ resolve: p => p.everImported ?? false })
    })
  })

  const JobRunRef = builder.objectRef<JobRunRow>('JobRun')
  JobRunRef.implement({
    description: 'One run of a scheduled ingest job (the cron run log).',
    fields: t => ({
      id: t.exposeInt('id'),
      job: t.exposeString('job'),
      startedAt: t.string({ resolve: r => r.startedAt.toISOString() }),
      finishedAt: t.string({ nullable: true, resolve: r => r.finishedAt?.toISOString() ?? null }),
      status: t.exposeString('status', { description: '`running`, `ok`, `failed` or `timeout`.' }),
      exitCode: t.exposeInt('exitCode', { nullable: true }),
      error: t.exposeString('error', { nullable: true })
    })
  })

  const JobNameEnum = builder.enumType('JobName', {
    description: 'A job an admin may queue by hand.',
    // GraphQL names cannot hold a hyphen: `derived-refresh` is exposed as `DERIVED_REFRESH` and resolves back to the job name.
    values: Object.fromEntries(
      REQUESTABLE_JOBS.map(j => [j.toUpperCase().replaceAll('-', '_'), { value: j }])
    ) as Record<string, { value: RequestableJob }>
  })

  const JobRequestRef = builder.objectRef<JobRequestRow>('JobRequest')
  JobRequestRef.implement({
    description: 'A manual job run requested from the admin UI; a VPS worker claims and runs it within a minute.',
    fields: t => ({
      id: t.exposeInt('id'),
      job: t.exposeString('job'),
      requestedBy: t.exposeString('requestedBy'),
      requestedAt: t.string({ resolve: r => r.requestedAt.toISOString() }),
      claimedAt: t.string({ nullable: true, resolve: r => r.claimedAt?.toISOString() ?? null }),
      finishedAt: t.string({ nullable: true, resolve: r => r.finishedAt?.toISOString() ?? null }),
      status: t.exposeString('status', { description: '`queued`, `running`, `done` or `failed`.' })
    })
  })

  const WikiCandidateRef = builder.objectRef<WikiPendingPage['candidates'][number]>('WikiCandidate')
  WikiCandidateRef.implement({
    description:
      'A Wikimedia Commons photo of a model that the scan accepted and no admin has reviewed yet. The key is (brand, model, title): brand and model are lower-cased registry names, title is the Commons file title.',
    fields: t => ({
      brand: t.exposeString('brand'),
      model: t.exposeString('model'),
      title: t.exposeString('title'),
      imageUrl: t.exposeString('imageUrl'),
      imageWidth: t.exposeInt('imageWidth'),
      imageHeight: t.exposeInt('imageHeight'),
      photoYear: t.exposeInt('photoYear', { nullable: true, description: 'Year read from the file title, if any.' }),
      attrAuthor: t.exposeString('attrAuthor', { nullable: true }),
      attrLicense: t.exposeString('attrLicense', { nullable: true }),
      attrLicenseUrl: t.exposeString('attrLicenseUrl', { nullable: true }),
      bucket: t.exposeString('bucket', {
        nullable: true,
        description: 'The photographed paint colour bucket, if detected.'
      }),
      quality: t.exposeFloat('quality', { description: 'Ranks photos of one colour (higher = better).' })
    })
  })

  const WikiCandidateQueueRef = builder.objectRef<WikiPendingPage>('WikiCandidateQueue')
  WikiCandidateQueueRef.implement({
    description: 'The review queue of wiki photo candidates.',
    fields: t => ({
      pending: t.exposeInt('pending', { description: 'How many candidates wait for a decision in all.' }),
      candidates: t.field({ type: [WikiCandidateRef], resolve: q => q.candidates })
    })
  })

  const WikiReviewDecisionEnum = builder.enumType('WikiReviewDecision', {
    description:
      'An admin decision on a wiki photo candidate. REJECTED hides the photo from the site; APPROVED only marks it reviewed.',
    values: Object.fromEntries(WIKI_REVIEW_DECISIONS.map(d => [d.toUpperCase(), { value: d }])) as Record<
      string,
      { value: WikiReviewDecision }
    >
  })

  const WikiReviewRef = builder.objectRef<WikiReview>('WikiReview')
  WikiReviewRef.implement({
    description: 'A stored decision on a wiki photo candidate.',
    fields: t => ({
      brand: t.exposeString('brand'),
      model: t.exposeString('model'),
      title: t.exposeString('title'),
      decision: t.field({ type: WikiReviewDecisionEnum, resolve: r => r.decision }),
      reviewedBy: t.exposeString('reviewedBy')
    })
  })

  const JobStatusRef = builder.objectRef<DataStatusResponse['jobs'][number]>('JobStatus')
  JobStatusRef.implement({
    fields: t => ({
      job: t.exposeString('job'),
      lastStatus: t.exposeString('lastStatus'),
      lastStartedAt: t.exposeString('lastStartedAt'),
      lastOkAt: t.exposeString('lastOkAt', { nullable: true })
    })
  })

  type SourceNode = { id: string; latest: string | null; count: number | null; gaps: number }
  const SourceStatusRef = builder.objectRef<SourceNode>('SourceStatus')
  SourceStatusRef.implement({
    description: 'One data source: newest record date, rows held, items needing manual attention.',
    fields: t => ({
      id: t.exposeString('id'),
      latest: t.exposeString('latest', { nullable: true }),
      count: t.exposeInt('count', { nullable: true }),
      gaps: t.exposeInt('gaps')
    })
  })

  const RegistrySpanRef = builder.objectRef<DataStatusResponse['registry']>('RegistrySpan')
  RegistrySpanRef.implement({
    description: 'The dates the registry data really covers (ISO).',
    fields: t => ({
      firstDate: t.exposeString('firstDate', { nullable: true }),
      lastDate: t.exposeString('lastDate', { nullable: true })
    })
  })

  const DataStatusRef = builder.objectRef<DataStatusResponse>('DataStatus')
  DataStatusRef.implement({
    description:
      'What the registry data covers and when each scheduled job last ran (admin view of `GET /api/data-status`).',
    fields: t => ({
      registry: t.field({ type: RegistrySpanRef, resolve: d => d.registry }),
      jobs: t.field({ type: [JobStatusRef], resolve: d => d.jobs }),
      sources: t.field({
        type: [SourceStatusRef],
        resolve: d =>
          [...new Set([...Object.keys(d.latest), ...Object.keys(d.counts), ...Object.keys(d.gaps)])].sort().map(id => ({
            id,
            latest: d.latest[id] ?? null,
            count: d.counts[id] ?? null,
            gaps: d.gaps[id] ?? 0
          }))
      })
    })
  })

  const FailedMailRef = builder.objectRef<MailQueueStatus['failed'][number]>('FailedMail')
  FailedMailRef.implement({
    description: 'A failed mail job; the recipient is masked.',
    fields: t => ({
      id: t.exposeString('id'),
      kind: t.exposeString('kind'),
      to: t.exposeString('to'),
      attempts: t.exposeInt('attempts'),
      reason: t.exposeString('reason'),
      failedAt: t.exposeString('failedAt', { nullable: true })
    })
  })

  const QueueStatsRef = builder.objectRef<MailQueueStatus>('QueueStats')
  QueueStatsRef.implement({
    description: 'The mail queue: counts plus the latest failures.',
    fields: t => ({
      enabled: t.exposeBoolean('enabled'),
      waiting: t.int({ resolve: q => q.counts.waiting }),
      active: t.int({ resolve: q => q.counts.active }),
      delayed: t.int({ resolve: q => q.counts.delayed }),
      failed: t.int({ resolve: q => q.counts.failed }),
      completed: t.int({ resolve: q => q.counts.completed }),
      failedJobs: t.field({ type: [FailedMailRef], resolve: q => q.failed })
    })
  })

  builder.queryType({
    fields: t => ({
      makes: t.field({
        type: [MakeRef],
        description: 'Every make, biggest first.',
        resolve: () => deps.catalog.makes()
      }),
      make: t.field({
        type: MakeRef,
        nullable: true,
        description: 'One make by its URL slug (`bmw`), or null.',
        args: { id: t.arg.string({ required: true }) },
        resolve: async (_root, { id }, ctx) => (await ctx.loaders.make.load(id.toLowerCase())) ?? null
      }),
      ingestRuns: t.field({
        type: [JobRunRef],
        authScopes: { admin: true },
        nullable: true,
        description: 'Admin. The newest runs of the scheduled ingest jobs, newest first.',
        args: {
          job: t.arg.string({ description: 'Only this job (e.g. `news`).' }),
          limit: t.arg.int({ defaultValue: 50, description: '1 to 200.' })
        },
        resolve: (_root, { job, limit }) => deps.admin.jobRuns(job ?? null, Math.min(Math.max(limit ?? 50, 1), 200))
      }),
      jobRequests: t.field({
        type: [JobRequestRef],
        authScopes: { admin: true },
        nullable: true,
        description: 'Admin. The newest manual job requests, newest first.',
        args: { limit: t.arg.int({ defaultValue: 20, description: '1 to 100.' }) },
        resolve: (_root, { limit }) => deps.admin.jobRequests(Math.min(Math.max(limit ?? 20, 1), 100))
      }),
      wikiCandidateQueue: t.field({
        type: WikiCandidateQueueRef,
        authScopes: { admin: true },
        nullable: true,
        description: 'Admin. The wiki photo candidates waiting for a decision, grouped by model, best first.',
        args: { limit: t.arg.int({ defaultValue: 24, description: '1 to 100.' }) },
        resolve: (_root, { limit }) => deps.admin.wikiCandidateQueue(Math.min(Math.max(limit ?? 24, 1), 100))
      }),
      dataStatus: t.field({
        type: DataStatusRef,
        authScopes: { admin: true },
        nullable: true,
        description: 'Admin. Registry span, job status and per-source counts.',
        resolve: () => deps.admin.dataStatus()
      }),
      queueStats: t.field({
        type: QueueStatsRef,
        authScopes: { admin: true },
        nullable: true,
        description: 'Admin. The mail queue.',
        resolve: () => deps.admin.queueStatus()
      }),
      plateLookup: t.field({
        type: PlateLookupRef,
        nullable: true,
        description:
          'The latest registration of a plate; the input goes through `normalizePlate` (Latin or Cyrillic, any case). Null when unknown.',
        args: { plate: t.arg.string({ required: true }) },
        resolve: async (_root, { plate }) => {
          const normalized = normalizePlate(plate)
          // Same cap as the REST route's param pipe.
          if (!normalized || normalized.length > 20) return null
          try {
            return await deps.plate.lookup(normalized)
          } catch (e) {
            if (isNotFound(e)) return null
            throw e
          }
        }
      }),
      regionStats: t.field({
        type: [RegionStatsRef],
        description: 'Fleet and top brands per plate region, biggest region first.',
        args: { region: t.arg.string({ description: 'Only this region (the name the stats use).' }) },
        resolve: async (_root, { region }) => {
          const { regions } = await deps.stats.regionBrands()
          return (region ? regions.filter(r => r.region === region) : regions).sort((a, b) => b.fleet - a.fleet)
        }
      })
    })
  })

  builder.mutationType({
    fields: t => ({
      refreshDerived: t.field({
        type: JobRequestRef,
        authScopes: { admin: true },
        description:
          'Admin. Queues a manual run of a job (only inserts a request row; the VPS worker runs it within a minute). Fails with ALREADY_QUEUED while the job is queued or running.',
        args: { job: t.arg({ type: JobNameEnum, required: true }) },
        resolve: async (_root, { job }, ctx) => {
          const row = await deps.admin.requestJob(job, auditLabel(ctx))
          if (!row) {
            throw new GraphQLError(`${job} is already queued or running`, { extensions: { code: 'ALREADY_QUEUED' } })
          }
          return row
        }
      }),
      reviewWikiCandidate: t.field({
        type: WikiReviewRef,
        authScopes: { admin: true },
        description:
          'Admin. Records (or changes) the decision on a wiki photo candidate. Fails with NOT_FOUND when the key is not a scanned candidate.',
        args: {
          brand: t.arg.string({ required: true }),
          model: t.arg.string({ required: true }),
          title: t.arg.string({ required: true }),
          decision: t.arg({ type: WikiReviewDecisionEnum, required: true })
        },
        resolve: async (_root, { brand, model, title, decision }, ctx) => {
          const row = await deps.admin.reviewWikiCandidate({ brand, model, title }, decision, auditLabel(ctx))
          if (!row) throw new GraphQLError('No such candidate', { extensions: { code: 'NOT_FOUND' } })
          return row
        }
      })
    })
  })

  return builder.toSchema()
}
