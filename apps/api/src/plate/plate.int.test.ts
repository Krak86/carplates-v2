import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { normalizePlate } from '@carplates/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createIntApp } from '../test/int-app.js'
import { PlateModule } from './plate.module.js'

describe('plate lookup (Postgres)', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    app = await createIntApp([PlateModule])
  })
  afterAll(async () => {
    await app.close()
  })

  const get = (path: string) => app.inject({ method: 'GET', url: path })

  it('finds the fixed seed row by its normalized Cyrillic key', async () => {
    const res = await get(`/api/plate/${encodeURIComponent('ВЕ7116АА')}`)
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.plate).toBe(normalizePlate('ВЕ7116АА'))
    expect(body.current.brand).toBe('TOYOTA')
    expect(body.current.vin).toBe('JT1BE32K900000001')
  })

  it('treats Latin look-alikes, spaces and case as the same plate', async () => {
    const cyr = (await get(`/api/plate/${encodeURIComponent('АА1234ВС')}`)).json()
    const lat = await get(`/api/plate/${encodeURIComponent('aa 1234 bc')}`)
    expect(lat.statusCode).toBe(200)
    expect(lat.json().plate).toBe(cyr.plate)
    expect(lat.json().current.brand).toBe('VOLKSWAGEN')
  })

  it('returns the 3-action history of КА0001АА, newest first', async () => {
    const res = await get(`/api/plate/${encodeURIComponent('КА0001АА')}/history`)
    expect(res.statusCode).toBe(200)
    const { actions } = res.json()
    expect(actions).toHaveLength(3)
    expect(actions.map((a: { dReg: string }) => a.dReg)).toEqual(['2021-06-21', '2017-09-03', '2013-04-12'])
  })

  it('404s an unknown plate', async () => {
    const res = await get(`/api/plate/${encodeURIComponent('ХХ0000ХХ')}`)
    expect(res.statusCode).toBe(404)
  })
})
