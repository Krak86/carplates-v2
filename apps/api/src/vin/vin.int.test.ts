import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { createIntApp } from '../test/int-app.js'

describe('VIN lookup (Postgres)', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    // NHTSA is external: make it fail so the registry-only answer path is what is tested.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline')))
    )
    const { VinModule } = await import('./vin.module.js')
    app = await createIntApp([VinModule])
  })
  afterAll(async () => {
    await app.close()
    vi.unstubAllGlobals()
  })

  it('answers a seeded VIN from the registry when NHTSA is down', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/vin/jt1be32k900000001' })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.vin).toBe('JT1BE32K900000001')
    expect(body.registry.actions.length).toBeGreaterThanOrEqual(1)
    expect(body.registry.plate).toBeTruthy()
  })

  it('rejects a malformed VIN with 400', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/vin/NOTAVINNOTAVIN1234' })
    expect(res.statusCode).toBe(400)
  })
})
