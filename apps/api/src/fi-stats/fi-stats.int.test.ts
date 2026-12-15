import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { fiVehicleStats, fuelRealWorld } from '@carplates/db'
import type { FiVehicleStatsInsert, FuelRealWorldInsert } from '@carplates/db'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { FuelModule } from '../fuel/fuel.module.js'
import { createIntApp, openTestDb } from '../test/int-app.js'
import { FiStatsModule } from './fi-stats.module.js'

const MAKE = 'zzitest'
const base = {
  kind: 'car',
  make: 'ZZITEST',
  model: 'Alpha',
  makeKey: MAKE,
  modelKey: 'alpha',
  sourceDate: '2026-09-30'
}

const fi = (firstUseYear: number, fuel: string, n: number, extra: Partial<FiVehicleStatsInsert> = {}) =>
  ({
    ...base,
    firstUseYear,
    fuel,
    n,
    kmN: n,
    kmP25: 100_000,
    kmP50: 150_000,
    kmP75: 200_000,
    powerKwMedian: 85,
    powerKwN: n,
    massKgMedian: 1300,
    seatsMedian: 5,
    colours: [
      ['8', n / 2],
      ['9', n / 4]
    ],
    coloursN: n,
    ...extra
  }) satisfies FiVehicleStatsInsert

const rw = (modelYear: number, powertrain: string, n: number, extra: Partial<FuelRealWorldInsert> = {}) =>
  ({
    make: 'ZZITEST',
    model: 'Alpha',
    makeKey: MAKE,
    modelKey: 'alpha',
    modelYear,
    fuelCategory: 'petrol',
    powertrain,
    n,
    rwL100P50: 7.2,
    officialL100P50: 6,
    gapPctP50: 20,
    ...extra
  }) satisfies FuelRealWorldInsert

describe('fi-stats and fuel real-world over Postgres', () => {
  let app: NestFastifyApplication
  const conn = openTestDb()

  beforeAll(async () => {
    app = await createIntApp([FiStatsModule, FuelModule])
    await conn.db.delete(fiVehicleStats).where(eq(fiVehicleStats.makeKey, MAKE))
    await conn.db.delete(fuelRealWorld).where(eq(fuelRealWorld.makeKey, MAKE))
    await conn.db
      .insert(fiVehicleStats)
      .values([
        fi(2005, 'petrol', 120),
        fi(2015, 'petrol', 900),
        fi(2022, 'petrol', 400),
        fi(2024, 'petrol', 300, { kmP25: 5000, kmP50: 8000, kmP75: 12_000 }),
        fi(2015, 'diesel', 2000),
        fi(2018, 'phev', 40, { kmN: 10, kmP25: null, kmP50: null, kmP75: null })
      ])
    await conn.db
      .insert(fuelRealWorld)
      .values([
        rw(2022, 'ice', 500),
        rw(2022, 'phev', 80, { rwL100P50: 4.9, rwKwh100P50: 18, edsPctP50: 40, gapPctP50: null })
      ])
  })
  afterAll(async () => {
    await conn.db.delete(fiVehicleStats).where(inArray(fiVehicleStats.makeKey, [MAKE]))
    await conn.db.delete(fuelRealWorld).where(inArray(fuelRealWorld.makeKey, [MAKE]))
    await app.close()
    await conn.close()
  })

  const fiGet = (qs: string) => app.inject({ method: 'GET', url: `/api/fi-stats?${qs}` })

  it('returns mileage by age, shares and specs for a petrol car', async () => {
    const res = await fiGet('brand=ZZITEST&model=Alpha&year=2015&fuel=%D0%91%D0%95%D0%9D%D0%97%D0%98%D0%9D')
    expect(res.statusCode).toBe(200)
    const { match } = res.json()
    expect(match.fuel).toBe('petrol')
    expect(match.year).toBe(2015)
    expect(match.exactYear).toBe(true)
    expect(match.mileage).toEqual({ kmN: 900, p25: 100_000, p50: 150_000, p75: 200_000 })
    expect(match.byYear.map((y: { year: number }) => y.year)).toEqual([2005, 2015, 2022, 2024])
    expect(match.colours).toEqual([
      { key: '8', share: 0.5 },
      { key: '9', share: 0.25 }
    ])
    expect(match.specs.powerKw).toBe(85)
    expect(match.specs.lengthCm).toBeNull()
  })

  it('serves an old (2005) car and flags a too-recent year as unreliable', async () => {
    const old = (await fiGet('brand=ZZITEST&model=Alpha&year=2005&fuel=%D0%91%D0%95%D0%9D%D0%97%D0%98%D0%9D')).json()
    expect(old.match.year).toBe(2005)
    expect(old.match.small).toBe(false)
    const recent = (await fiGet('brand=ZZITEST&model=Alpha&year=2024&fuel=%D0%91%D0%95%D0%9D%D0%97%D0%98%D0%9D')).json()
    expect(recent.match.mileage).toBeNull()
    const byYear = recent.match.byYear as { year: number; kmReliable: boolean }[]
    expect(byYear.find(y => y.year === 2022)?.kmReliable).toBe(true)
    expect(byYear.find(y => y.year === 2024)?.kmReliable).toBe(false)
  })

  it('picks the diesel class by the registry fuel and the best-sampled one without it', async () => {
    const diesel = (
      await fiGet('brand=ZZITEST&model=Alpha&year=2015&fuel=%D0%94%D0%98%D0%97%D0%95%D0%9B%D0%AC%D0%9D%D0%95')
    ).json()
    expect(diesel.match.fuel).toBe('diesel')
    const none = (await fiGet('brand=ZZITEST&model=Alpha&year=2015')).json()
    expect(none.match.fuel).toBe('diesel') // 2000 cars beat petrol's 1420
  })

  it('hides figures a PHEV has too few readings for', async () => {
    const res = await fiGet(
      'brand=ZZITEST&model=Alpha&year=2018&fuel=%D0%95%D0%9B%D0%95%D0%9A%D0%A2%D0%A0%D0%9E+%D0%90%D0%91%D0%9E+%D0%91%D0%95%D0%9D%D0%97%D0%98%D0%9D'
    )
    expect(res.json().match.fuel).toBe('phev')
    expect(res.json().match.mileage).toBeNull()
  })

  it('misses (match null) for an unknown model, a far year and a non-car kind', async () => {
    expect((await fiGet('brand=ZZITEST&model=Nothing&year=2015')).json().match).toBeNull()
    expect((await fiGet('brand=ZZITEST&model=Alpha&year=1980')).json().match).toBeNull()
    expect(
      (await fiGet('brand=ZZITEST&model=Alpha&year=2015&kind=%D0%9C%D0%9E%D0%A2%D0%9E%D0%A6%D0%98%D0%9A%D0%9B')).json()
        .match
    ).toBeNull()
  })

  it('rejects a missing or malformed query with 400', async () => {
    expect((await fiGet('brand=ZZITEST&model=Alpha')).statusCode).toBe(400)
    expect((await fiGet('brand=ZZITEST&model=Alpha&year=abc')).statusCode).toBe(400)
  })

  it('serves the per-year OBFCM rows of a model, a PHEV without a gap, and an empty list on a miss', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/fuel/real-world?make=ZZITEST&model=Alpha' })
    expect(res.statusCode).toBe(200)
    const { rows } = res.json()
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ year: 2022, powertrain: 'ice', n: 500, gapPctP50: 20, small: false })
    expect(rows[1]).toMatchObject({ powertrain: 'phev', edsPctP50: 40, gapPctP50: null })
    const miss = await app.inject({ method: 'GET', url: '/api/fuel/real-world?make=ZZITEST&model=Beta' })
    expect(miss.json().rows).toEqual([])
    expect((await app.inject({ method: 'GET', url: '/api/fuel/real-world?make=ZZITEST' })).statusCode).toBe(400)
  })

  it('serves the OBFCM and Finnish roll-ups', async () => {
    const real = await app.inject({ method: 'GET', url: '/api/fuel/real-world/overview' })
    expect(real.statusCode).toBe(200)
    expect(real.headers['cache-control']).toContain('max-age')
    expect(real.json().groups.length).toBeGreaterThan(0)
    const finland = await app.inject({ method: 'GET', url: '/api/fi-stats/overview' })
    expect(finland.statusCode).toBe(200)
    const body = finland.json()
    expect(body.sourceYear).toBeGreaterThan(2000)
    expect(body.cars).toBeGreaterThanOrEqual(3760)
    expect(body.ageBuckets).toHaveLength(5)
  })

  it('the fuel endpoint carries the OBFCM block: own-year ICE with a gap, PHEV with the electric share, a miss hidden', async () => {
    const get = (qs: string) => app.inject({ method: 'GET', url: `/api/fuel?${qs}` })
    const ice = (await get('make=ZZITEST&model=Alpha&year=2022&fuel=%D0%91%D0%95%D0%9D%D0%97%D0%98%D0%9D')).json()
    expect(ice.realWorld).toMatchObject({ scope: 'year', powertrain: 'ice', n: 500, gapPctP50: 20 })
    const phev = (
      await get(
        'make=ZZITEST&model=Alpha&year=2022&fuel=%D0%95%D0%9B%D0%95%D0%9A%D0%A2%D0%A0%D0%9E+%D0%90%D0%91%D0%9E+%D0%91%D0%95%D0%9D%D0%97%D0%98%D0%9D'
      )
    ).json()
    expect(phev.realWorld).toMatchObject({ scope: 'year', powertrain: 'phev', edsPctP50: 40, rwKwh100P50: 18 })
    expect(phev.realWorld.gapPctP50).toBeNull()
    const old = (await get('make=ZZITEST&model=Alpha&year=2005&fuel=%D0%91%D0%95%D0%9D%D0%97%D0%98%D0%9D')).json()
    expect(old.realWorld).toMatchObject({ scope: 'model', yearFrom: 2022, yearTo: 2022 })
    const ev = (await get('make=ZZITEST&model=Alpha&year=2022&fuel=%D0%95%D0%9B%D0%95%D0%9A%D0%A2%D0%A0%D0%9E')).json()
    expect(ev.realWorld).toBeNull()
    const miss = (await get('make=ZZITEST&model=Beta&year=2022')).json()
    expect(miss.realWorld).toBeNull()
  })
})
