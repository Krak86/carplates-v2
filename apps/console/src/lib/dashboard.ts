import { gql } from '@apollo/client'
import { z } from 'zod'

/** The `cacheTag` of the dashboard data: a Server Action that changes jobs or sources calls `revalidateTag(STATS_TAG)`. */
export const STATS_TAG = 'stats'

/** How many rows of each log the dashboard asks for (the API caps `ingestRuns` at 200 and `jobRequests` at 100). */
export const INGEST_RUNS_LIMIT = 12
export const JOB_REQUESTS_LIMIT = 8

/** One operation for the whole page: a single round trip, all three admin queries (`packages/graphql/schema.graphql`). */
export const DASHBOARD_QUERY = gql`
  query ConsoleDashboard($runs: Int!, $requests: Int!) {
    dataStatus {
      registry {
        firstDate
        lastDate
      }
      sources {
        id
        latest
        count
        gaps
      }
      jobs {
        job
        lastStatus
        lastStartedAt
        lastOkAt
      }
    }
    ingestRuns(limit: $runs) {
      id
      job
      status
      startedAt
      finishedAt
      exitCode
      error
    }
    jobRequests(limit: $requests) {
      id
      job
      status
      requestedAt
      requestedBy
      claimedAt
      finishedAt
    }
  }
`

export const DASHBOARD_VARIABLES = { runs: INGEST_RUNS_LIMIT, requests: JOB_REQUESTS_LIMIT }

const sourceSchema = z.object({
  id: z.string(),
  latest: z.string().nullable(),
  count: z.number().nullable(),
  gaps: z.number()
})

const jobStatusSchema = z.object({
  job: z.string(),
  lastStatus: z.string(),
  lastStartedAt: z.string(),
  lastOkAt: z.string().nullable()
})

const ingestRunSchema = z.object({
  id: z.number(),
  job: z.string(),
  status: z.string(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  exitCode: z.number().nullable(),
  error: z.string().nullable()
})

const jobRequestSchema = z.object({
  id: z.number(),
  job: z.string(),
  status: z.string(),
  requestedAt: z.string(),
  requestedBy: z.string(),
  claimedAt: z.string().nullable(),
  finishedAt: z.string().nullable()
})

/**
 * What the dashboard needs from the API. The three queries are admin-only and nullable in the schema; the service token
 * is the admin scope, so a `null` means the token was refused and the page shows an error instead of an empty dashboard.
 */
export const dashboardSchema = z.object({
  dataStatus: z.object({
    registry: z.object({ firstDate: z.string().nullable(), lastDate: z.string().nullable() }),
    sources: z.array(sourceSchema),
    jobs: z.array(jobStatusSchema)
  }),
  ingestRuns: z.array(ingestRunSchema),
  jobRequests: z.array(jobRequestSchema)
})

export type Dashboard = z.infer<typeof dashboardSchema>
export type IngestRun = Dashboard['ingestRuns'][number]
