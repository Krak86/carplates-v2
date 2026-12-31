import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { nhtsaComplaintStats, nhtsaRecallModels, nhtsaRecalls } from '@carplates/db'
import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createIntApp, openTestDb } from '../test/int-app.js'
import { NhtsaModule } from './nhtsa.module.js'

// Made-up make and campaign numbers, so rows of a real ingest are never touched.
const MAKE = 'zzitest'
const vehicle = { makeKey: MAKE, modelKey: 'mazda6', modelYear: 2015 }

describe('nhtsa recalls and complaints over Postgres', () => {
  let app: NestFastifyApplication
  const conn = openTestDb()

  const cleanup = async (): Promise<void> => {
    await conn.db.delete(nhtsaRecalls).where(like(nhtsaRecalls.campaignNo, 'ZZITEST%'))
    await conn.db.delete(nhtsaComplaintStats).where(eq(nhtsaComplaintStats.makeKey, MAKE))
  }

  beforeAll(async () => {
    app = await createIntApp([NhtsaModule])
    await cleanup()
    await conn.db.insert(nhtsaRecalls).values([
      { campaignNo: 'ZZITEST1', reportedAt: '2015-03-13', summary: 'older' },
      { campaignNo: 'ZZITEST2', reportedAt: '2020-01-02', summary: 'newer', parkIt: true }
    ])
    await conn.db.insert(nhtsaRecallModels).values([
      { ...vehicle, campaignNo: 'ZZITEST1', component: 'STEERING' },
      { ...vehicle, campaignNo: 'ZZITEST2' }
    ])
    await conn.db.insert(nhtsaComplaintStats).values({
      ...vehicle,
      total: 3,
      crashes: 1,
      fires: 0,
      injuries: 2,
      deaths: 0,
      latestFiled: '2026-09-04',
      components: [{ name: 'STEERING', count: 2 }]
    })
  })

  afterAll(async () => {
    await cleanup()
    await conn.close()
    await app.close()
  })

  const get = async (path: string) => {
    const res = await app.inject({ method: 'GET', url: `/api/nhtsa/${path}` })
    return { status: res.statusCode, body: res.json<unknown>() }
  }

  it('lists campaigns newest first under the spelling that matched', async () => {
    const res = await get('recalls?make=ZZITEST&model=Mazda6&year=2015')
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      matchedModel: 'Mazda6',
      total: 2,
      recalls: [
        { code: 'ZZITEST2', parkIt: true },
        { code: 'ZZITEST1', component: 'STEERING', publishedAt: '2015-03-13' }
      ]
    })
  })

  it('answers complaint counts, and an empty answer for another year', async () => {
    const hit = await get('complaints?make=ZZITEST&model=Mazda6&year=2015')
    expect(hit.body).toMatchObject({ total: 3, crashes: 1, injuries: 2, latestFiled: '2026-09-04' })
    const miss = await get('complaints?make=ZZITEST&model=Mazda6&year=1999')
    expect(miss.body).toMatchObject({ matchedModel: null, total: 0, components: [] })
  })

  it('rejects an over-long model', async () => {
    expect((await get(`recalls?make=ZZITEST&model=${'x'.repeat(101)}&year=2015`)).status).toBe(400)
  })
})
