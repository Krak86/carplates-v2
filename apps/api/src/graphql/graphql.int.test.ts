import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { AuthModule } from '../auth/auth.module.js'
import { CatalogModule } from '../catalog/catalog.module.js'
import { MailModule } from '../mail/mail.module.js'
import { SharesModule, SharesStorageModule } from '../shares/shares.module.js'
import { createIntApp } from '../test/int-app.js'
import { GraphqlModule } from './graphql.module.js'

// `loadEnv` caches on first call (a module may read it at import), so the flag is set before any import runs.
const previous = vi.hoisted(() => {
  const old = process.env.GRAPHQL_ENABLED
  process.env.GRAPHQL_ENABLED = 'true'
  return old
})

describe('POST /api/graphql (real Nest app + Postgres)', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    app = await createIntApp([MailModule, AuthModule, SharesStorageModule, SharesModule, CatalogModule, GraphqlModule])
  })

  afterAll(async () => {
    await app.close()
    if (previous === undefined) delete process.env.GRAPHQL_ENABLED
    else process.env.GRAPHQL_ENABLED = previous
  })

  it('serves the makes query from the catalog service', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/graphql',
      payload: { query: '{ makes { id name } }' }
    })
    expect(res.statusCode).toBe(200)
    const body = res.json<{ data: { makes: unknown[] }; errors?: unknown }>()
    expect(body.errors).toBeUndefined()
    expect(Array.isArray(body.data.makes)).toBe(true)
  })

  it('wires plateLookup, regionStats and make to the real services', async () => {
    const gql = async <T>(query: string) => {
      const res = await app.inject({ method: 'POST', url: '/api/graphql', payload: { query } })
      expect(res.statusCode).toBe(200)
      const body = res.json<{ data: T; errors?: unknown }>()
      expect(body.errors).toBeUndefined()
      return body.data
    }
    const data = await gql<{ plateLookup: unknown; regionStats: unknown[]; make: unknown }>(
      '{ plateLookup(plate: "ZZ0000ZZ") { plate } regionStats { region fleet } make(id: "nope") { id models { recalls { code } } } }'
    )
    expect(data.plateLookup).toBeNull()
    expect(Array.isArray(data.regionStats)).toBe(true)
    expect(data.make).toBeNull()
  })

  it('answers JSON with the status and headers Apollo chose through the Nest controller, with no landing page', async () => {
    const ok = await app.inject({ method: 'POST', url: '/api/graphql', payload: { query: '{ makes { id } }' } })
    expect(ok.headers['content-type']).toContain('application/json')
    // A browser navigation (Accept: text/html) must not get Apollo's landing page.
    const page = await app.inject({ method: 'GET', url: '/api/graphql', headers: { accept: 'text/html' } })
    expect(page.body).not.toContain('<html')
    const bad = await app.inject({ method: 'POST', url: '/api/graphql', payload: { query: '{ nope }' } })
    expect(bad.statusCode).toBe(400)
  })

  it('refuses a fan-out over every make before running it', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/graphql',
      payload: { query: '{ makes { models { recalls { code } } } }' }
    })
    expect(res.statusCode).toBe(400)
    expect(res.body).toContain('too expensive')
  })

  it('throttles a flood to 429 (last: it spends the IP budget)', async () => {
    const codes: number[] = []
    for (let i = 0; i < 70; i++) {
      const res = await app.inject({ method: 'POST', url: '/api/graphql', payload: { query: '{ __typename }' } })
      codes.push(res.statusCode)
    }
    expect(codes).toContain(429)
    expect(codes[0]).toBe(200)
  })
})
