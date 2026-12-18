import { ApolloServer } from '@apollo/server'
import { NotFoundException } from '@nestjs/common'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { afterEach, describe, expect, it } from 'vitest'

import { formatGraphqlError } from './errors.js'
import { handleGraphql } from './fastify-handler.js'
import { queryLimitsRule } from './limits.js'
import { createLoaders } from './loaders.js'
import { buildSchema } from './schema.js'
import type { GraphqlContext, SchemaDeps } from './schema.js'

const bmw = {
  make: 'bmw',
  makeName: 'BMW',
  n: 100,
  modelCount: 2,
  topBrand: 'BMW',
  indexable: true,
  models: [
    { model: '3series', modelName: '3 Series', n: 60, yearMin: 2000, yearMax: 2020 },
    { model: 'x5', modelName: 'X5', n: 40, yearMin: 2005, yearMax: 2021 }
  ]
}

/** Fake services that count how often the schema reaches them (the DataLoader test reads these). */
function makeDeps() {
  const calls = {
    make: 0,
    recalls: 0,
    plate: [] as string[],
    jobRuns: [] as { job: string | null; limit: number }[],
    requests: [] as { job: string; by: string }[],
    /** The fake queue holds one active request at a time, like the partial unique index. */
    active: false
  }
  const deps: SchemaDeps = {
    catalog: {
      makes: () =>
        Promise.resolve([
          { make: 'bmw', makeName: 'BMW', n: 100, modelCount: 2, topBrand: 'BMW', indexable: true },
          { make: 'audi', makeName: 'Audi', n: 50, modelCount: 1, topBrand: 'AUDI', indexable: true }
        ]),
      make: (slug: string) => {
        calls.make++
        return Promise.resolve(slug === 'bmw' ? bmw : null)
      }
    },
    plate: {
      lookup: plate => {
        calls.plate.push(plate)
        if (plate !== 'АА1234ВВ') throw new NotFoundException('nope')
        return Promise.resolve({
          plate,
          region: 'Київ',
          current: {
            plate,
            person: 'P',
            regAddrKoatuu: null,
            operCode: 1,
            operName: 'x',
            dReg: null,
            depCode: null,
            dep: null,
            brand: 'BMW',
            model: 'X5',
            vin: 'WBAXXXXXXXXXXXXXX',
            makeYear: 2015,
            color: 'BLACK',
            kind: null,
            body: null,
            purpose: null,
            fuel: 'DIESEL',
            capacity: null,
            powerKwt: null,
            ownWeight: null,
            totalWeight: null,
            plateInferred: false
          },
          historyCount: 3,
          ownersCount: 2
        })
      }
    },
    stats: {
      regionBrands: () =>
        Promise.resolve({
          regions: [
            { region: 'Львів', fleet: 10, brands: [{ brand: 'BMW', n: 4 }] },
            { region: 'Київ', fleet: 99, brands: [{ brand: 'AUDI', n: 7 }] }
          ]
        })
    },
    admin: {
      dataStatus: () =>
        Promise.resolve({
          registry: { firstDate: '2013-01-01', lastDate: '2026-12-01' },
          jobs: [
            { job: 'news', lastStatus: 'ok', lastStartedAt: '2026-12-17T04:00:00Z', lastOkAt: '2026-12-17T04:01:00Z' }
          ],
          latest: { wanted: '2026-12-16' },
          counts: { wanted: 5 },
          gaps: {}
        }),
      queueStatus: () =>
        Promise.resolve({
          enabled: true,
          counts: { waiting: 1, active: 0, delayed: 0, failed: 1, completed: 9 },
          failed: [{ id: '1', kind: 'code' as const, to: 'a***@x.com', attempts: 3, reason: 'boom', failedAt: null }]
        }),
      requestJob: (job, by) => {
        if (calls.active) return Promise.resolve(null)
        calls.active = true
        calls.requests.push({ job, by })
        return Promise.resolve({
          id: 3,
          job,
          requestedBy: by,
          requestedAt: new Date('2026-12-18T10:00:00Z'),
          claimedAt: null,
          finishedAt: null,
          status: 'queued'
        })
      },
      jobRequests: () => Promise.resolve([]),
      jobRuns: (job, limit) => {
        calls.jobRuns.push({ job, limit })
        return Promise.resolve([
          {
            id: 7,
            job: 'news',
            startedAt: new Date('2026-12-17T04:00:00Z'),
            finishedAt: null,
            status: 'running',
            exitCode: null,
            error: null
          }
        ])
      }
    },
    recalls: {
      recalls: (brand, model) => {
        calls.recalls++
        return Promise.resolve({
          brand,
          model,
          year: null,
          match: {
            makeName: brand,
            modelName: model,
            how: 'exact' as const,
            crossMake: false,
            total: 1,
            recalls: [
              {
                code: '2019090',
                publishedAt: '2019-03-01',
                notification: null,
                category: 'SUV',
                system: 'Brakes',
                manufacturerNo: null,
                text: 'Issue: x',
                units: 12,
                years: [2018]
              }
            ]
          }
        })
      }
    }
  }
  return { deps, calls }
}

let app: FastifyInstance | null = null
let server: ApolloServer<GraphqlContext> | null = null

let admin = false

async function start(deps: SchemaDeps = makeDeps().deps, limits = true): Promise<FastifyInstance> {
  server = new ApolloServer<GraphqlContext>({
    schema: buildSchema(deps),
    validationRules: limits ? [queryLimitsRule] : [],
    includeStacktraceInErrorResponses: false,
    formatError: formatGraphqlError
  })
  await server.start()
  const fastify = Fastify()
  const route = (req: Parameters<typeof handleGraphql>[1], reply: Parameters<typeof handleGraphql>[2]) =>
    handleGraphql(server!, req, reply, () =>
      Promise.resolve({ sessionUser: null, loaders: createLoaders(deps), isAdmin: admin })
    )
  fastify.get('/api/graphql', route)
  fastify.post('/api/graphql', route)
  await fastify.ready()
  app = fastify
  return fastify
}

afterEach(async () => {
  admin = false
  await app?.close()
  await server?.stop()
  app = null
  server = null
})

async function query<T>(fastify: FastifyInstance, q: string): Promise<{ data: T; errors?: unknown }> {
  const res = await fastify.inject({ method: 'POST', url: '/api/graphql', payload: { query: q } })
  return res.json()
}

describe('handleGraphql', () => {
  it('answers a POST query with the catalog makes and their models', async () => {
    const fastify = await start()
    const res = await fastify.inject({
      method: 'POST',
      url: '/api/graphql',
      payload: { query: '{ makes { id name models { id name } } }' }
    })
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('application/json')
    const body = res.json<{ data: { makes: { id: string; models: { id: string }[] }[] } }>()
    expect(body.data.makes.map(m => m.id)).toEqual(['bmw', 'audi'])
    expect(body.data.makes[0]?.models.map(m => m.id)).toEqual(['3series', 'x5'])
    expect(body.data.makes[1]?.models).toEqual([])
  })

  it('answers a GET query from the query string', async () => {
    const fastify = await start()
    const res = await fastify.inject({
      method: 'GET',
      url: '/api/graphql?query=' + encodeURIComponent('{ makes { name } }'),
      // Apollo's CSRF prevention requires a preflighted-only header on GET.
      headers: { 'apollo-require-preflight': 'true' }
    })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ data: { makes: [{ name: 'BMW' }, { name: 'Audi' }] } })
  })

  it('reports a validation error as a 400', async () => {
    const fastify = await start()
    const res = await fastify.inject({ method: 'POST', url: '/api/graphql', payload: { query: '{ nope }' } })
    expect(res.statusCode).toBe(400)
  })
})

describe('plateLookup', () => {
  it('normalizes the input (Latin, lowercase, spaces) before the lookup and hides the VIN', async () => {
    const { deps, calls } = makeDeps()
    const fastify = await start(deps)
    const body = await query<{ plateLookup: Record<string, unknown> }>(
      fastify,
      '{ plateLookup(plate: "aa 1234 bb") { plate region brand model makeYear ownersCount everImported } }'
    )
    expect(calls.plate).toEqual(['АА1234ВВ'])
    expect(body.data.plateLookup).toEqual({
      plate: 'АА1234ВВ',
      region: 'Київ',
      brand: 'BMW',
      model: 'X5',
      makeYear: 2015,
      ownersCount: 2,
      everImported: false
    })
    const vin = await fastify.inject({
      method: 'POST',
      url: '/api/graphql',
      payload: { query: '{ plateLookup(plate: "x") { vin } }' }
    })
    expect(vin.statusCode).toBe(400)
  })

  it('returns null for an unknown plate', async () => {
    const fastify = await start()
    const body = await query<{ plateLookup: null }>(fastify, '{ plateLookup(plate: "ZZ0000ZZ") { plate } }')
    expect(body.errors).toBeUndefined()
    expect(body.data.plateLookup).toBeNull()
  })
})

describe('regionStats', () => {
  it('lists regions biggest first and filters by name', async () => {
    const fastify = await start()
    const all = await query<{ regionStats: { region: string }[] }>(
      fastify,
      '{ regionStats { region fleet brands { brand cars } } }'
    )
    expect(all.data.regionStats.map(r => r.region)).toEqual(['Київ', 'Львів'])
    const one = await query<{ regionStats: { region: string }[] }>(
      fastify,
      '{ regionStats(region: "Львів") { region } }'
    )
    expect(one.data.regionStats).toEqual([{ region: 'Львів' }])
  })
})

describe('DataLoader', () => {
  it('reads each make and each model recall once per request, however often the query asks', async () => {
    const { deps, calls } = makeDeps()
    const fastify = await start(deps, false) // the fan-out below is exactly what the limits refuse
    const body = await query<{ a: { models: { recalls: { code: string }[] }[] }[] }>(
      fastify,
      `{
        a: makes { models { recalls { code } } }
        b: makes { models { recalls { code } } }
        c: makes { id models { name } }
      }`
    )
    expect(body.errors).toBeUndefined()
    expect(body.data.a[0]?.models[0]?.recalls[0]?.code).toBe('2019090')
    // Three selections x two makes x two models, but the backends were hit once per distinct key.
    expect(calls.make).toBe(2) // bmw + audi
    expect(calls.recalls).toBe(2) // 3 Series + X5
  })
})

describe('query limits', () => {
  it('refuses too many aliases', async () => {
    const fastify = await start()
    const q = `{ ${Array.from({ length: 16 }, (_, i) => `a${i}: makes { id }`).join(' ')} }`
    const res = await fastify.inject({ method: 'POST', url: '/api/graphql', payload: { query: q } })
    expect(res.statusCode).toBe(400)
    expect(res.json<{ errors: { message: string }[] }>().errors[0]?.message).toMatch(/aliases/)
  })

  it('refuses a fan-out over every make, allows the same under one make', async () => {
    const fastify = await start()
    const all = await fastify.inject({
      method: 'POST',
      url: '/api/graphql',
      payload: { query: '{ makes { models { recalls { code } } } }' }
    })
    expect(all.statusCode).toBe(400)
    const one = await query<{ make: { models: unknown[] } }>(
      fastify,
      '{ make(id: "BMW") { models { recalls { code } } } }'
    )
    expect(one.errors).toBeUndefined()
    expect(one.data.make.models).toHaveLength(2)
  })
})

describe('admin scope', () => {
  const adminQuery =
    '{ ingestRuns(limit: 500) { id job status startedAt } dataStatus { registry { lastDate } jobs { job } sources { id count } } queueStats { failed failedJobs { to } } }'

  it('refuses every admin field to a visitor, naming the field and running nothing', async () => {
    const { deps, calls } = makeDeps()
    const fastify = await start(deps)
    const body = await query<unknown>(fastify, adminQuery)
    const errors = body.errors as { path: string[]; message: string }[]
    expect(errors.map(e => e.path[0]).sort()).toEqual(['dataStatus', 'ingestRuns', 'queueStats'])
    expect(JSON.stringify(errors)).toContain('FORBIDDEN')
    expect(JSON.stringify(errors)).not.toContain('stacktrace')
    expect(calls.jobRuns).toEqual([])
  })

  it('serves them to an admin (session role or service token), clamping the limit', async () => {
    admin = true
    const { deps, calls } = makeDeps()
    const fastify = await start(deps)
    const body = await query<{
      ingestRuns: { id: number }[]
      dataStatus: { sources: unknown[] }
      queueStats: { failed: number }
    }>(fastify, adminQuery)
    expect(body.errors).toBeUndefined()
    expect(body.data.ingestRuns).toHaveLength(1)
    expect(body.data.dataStatus.sources).toEqual([{ id: 'wanted', count: 5 }])
    expect(body.data.queueStats.failed).toBe(1)
    expect(calls.jobRuns).toEqual([{ job: null, limit: 200 }])
  })
})

describe('refreshDerived', () => {
  const mutation = 'mutation { refreshDerived(job: DERIVED_REFRESH) { id job status requestedBy } }'

  it('refuses a visitor without queueing anything', async () => {
    const { deps, calls } = makeDeps()
    const fastify = await start(deps)
    const body = await query<unknown>(fastify, mutation)
    expect(JSON.stringify(body.errors)).toContain('FORBIDDEN')
    expect(calls.requests).toEqual([])
  })

  it('queues the job for an admin, labelled with the service token when there is no session', async () => {
    admin = true
    const { deps, calls } = makeDeps()
    const fastify = await start(deps)
    const body = await query<{ refreshDerived: { job: string; status: string; requestedBy: string } }>(
      fastify,
      mutation
    )
    expect(body.errors).toBeUndefined()
    expect(body.data.refreshDerived).toMatchObject({
      job: 'derived-refresh',
      status: 'queued',
      requestedBy: 'service-token'
    })
    expect(calls.requests).toEqual([{ job: 'derived-refresh', by: 'service-token' }])
  })

  it('answers ALREADY_QUEUED for a second click while the first is active', async () => {
    admin = true
    const fastify = await start()
    await query<unknown>(fastify, mutation)
    const second = await query<unknown>(fastify, mutation)
    expect(JSON.stringify(second.errors)).toContain('ALREADY_QUEUED')
  })

  it('accepts only the allowlisted job names', async () => {
    admin = true
    const { deps, calls } = makeDeps()
    const fastify = await start(deps)
    const res = await fastify.inject({
      method: 'POST',
      url: '/api/graphql',
      payload: { query: 'mutation { refreshDerived(job: CATALOG) { id } }' }
    })
    expect(res.statusCode).toBe(400)
    expect(calls.requests).toEqual([])
  })
})
