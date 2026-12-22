import { print } from 'graphql'
import { describe, expect, it } from 'vitest'

import { DASHBOARD_QUERY, DASHBOARD_VARIABLES, dashboardSchema } from '@/lib/dashboard'

const valid = {
  dataStatus: {
    registry: { firstDate: '2020-01-01', lastDate: '2026-12-01' },
    sources: [{ id: 'registry', latest: '2026-12-01', count: 16_700_000, gaps: 0 }],
    jobs: [{ job: 'news', lastStatus: 'ok', lastStartedAt: '2026-12-22T03:00:00Z', lastOkAt: '2026-12-22T03:01:00Z' }]
  },
  ingestRuns: [
    {
      id: 7,
      job: 'news',
      status: 'failed',
      startedAt: '2026-12-22T03:00:00Z',
      finishedAt: null,
      exitCode: 1,
      error: 'boom'
    }
  ],
  jobRequests: [
    {
      id: 1,
      job: 'DERIVED_REFRESH',
      status: 'queued',
      requestedAt: '2026-12-22T04:00:00Z',
      requestedBy: 'a@b.c',
      claimedAt: null,
      finishedAt: null
    }
  ]
}

describe('dashboardSchema', () => {
  it('accepts the API shape, nulls included', () => {
    expect(dashboardSchema.safeParse(valid).success).toBe(true)
  })
  it('refuses a null admin query (a refused token), not an empty dashboard', () => {
    expect(dashboardSchema.safeParse({ ...valid, dataStatus: null }).success).toBe(false)
    expect(dashboardSchema.safeParse({ ...valid, ingestRuns: null }).success).toBe(false)
    expect(dashboardSchema.safeParse({ ...valid, jobRequests: null }).success).toBe(false)
  })
  it('refuses a wrong field type', () => {
    const bad = { ...valid, ingestRuns: [{ ...valid.ingestRuns[0], id: '7' }] }
    expect(dashboardSchema.safeParse(bad).success).toBe(false)
  })
})

describe('DASHBOARD_QUERY', () => {
  it('is one named operation over the three admin queries', () => {
    const text = print(DASHBOARD_QUERY)
    expect(text).toContain('query ConsoleDashboard')
    for (const field of ['dataStatus', 'ingestRuns', 'jobRequests']) expect(text).toContain(field)
    expect(DASHBOARD_VARIABLES.runs).toBeLessThanOrEqual(200)
    expect(DASHBOARD_VARIABLES.requests).toBeLessThanOrEqual(100)
  })
})
