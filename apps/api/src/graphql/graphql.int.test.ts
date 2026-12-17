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
})
