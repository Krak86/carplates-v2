import { NotFoundException } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'

import type { RealWorldStatsService } from '../fuel/real-world-stats.service.js'
import type { AuctionsStatsService } from '../auctions/auctions-stats.service.js'
import type { PlateService } from '../plate/plate.service.js'
import type { StatsService } from '../stats/stats.service.js'
import type { VinService } from '../vin/vin.service.js'
import { ChatTools } from './chat-tools.js'

const registration = {
  plate: 'АА1234ВВ',
  person: 'P',
  regAddrKoatuu: '123',
  operCode: 1,
  operName: 'Registration',
  dReg: '2024-01-02',
  depCode: '1',
  dep: 'Dep',
  brand: 'VOLKSWAGEN',
  model: 'GOLF',
  vin: null,
  makeYear: 2015,
  color: 'BLACK',
  kind: 'car',
  body: 'hatchback',
  purpose: null,
  fuel: 'petrol',
  capacity: 1400,
  powerKwt: null,
  ownWeight: null,
  totalWeight: null,
  plateInferred: false
}

function make(
  over: {
    plates?: Partial<PlateService>
    stats?: Partial<StatsService>
    auctions?: Partial<AuctionsStatsService>
    realWorld?: Partial<RealWorldStatsService>
  } = {}
) {
  const plates = { lookup: vi.fn(), history: vi.fn(), ...over.plates } as unknown as PlateService
  const stats = { top: vi.fn(), field: vi.fn(), regionBrands: vi.fn(), ...over.stats } as unknown as StatsService
  const auctions = { stats: vi.fn(), ...over.auctions } as unknown as AuctionsStatsService
  const realWorld = { years: vi.fn(), ...over.realWorld } as unknown as RealWorldStatsService
  const tools = new ChatTools(plates, {} as VinService, stats, auctions, realWorld)
  return { tools, plates, stats, auctions, realWorld }
}

describe('ChatTools', () => {
  it('lookup_plate normalizes the plate, drops personal fields and links the plate page', async () => {
    const { tools, plates } = make({
      plates: {
        lookup: vi.fn(async () => ({
          plate: 'АА1234ВВ',
          region: 'Kyiv',
          current: registration,
          historyCount: 3,
          ownersCount: 2
        }))
      } as unknown as Partial<PlateService>
    })
    const result = await tools.run('lookup_plate', { plate: 'aa1234bb' })
    expect(plates.lookup).toHaveBeenCalledWith('АА1234ВВ')
    expect(result.data).toMatchObject({ brand: 'VOLKSWAGEN', year: 2015, ownersCount: 2, region: 'Kyiv' })
    expect(JSON.stringify(result.data)).not.toContain('Dep')
    expect(JSON.stringify(result.data)).not.toContain('"person"')
    expect(result.source?.url).toBe(`/${encodeURIComponent('АА1234ВВ')}`)
  })

  it('answers not_found for a 404 and invalid_plate for junk, and rethrows real failures', async () => {
    const notFound = make({
      plates: { lookup: vi.fn().mockRejectedValue(new NotFoundException()) } as unknown as Partial<PlateService>
    })
    expect((await notFound.tools.run('lookup_plate', { plate: 'AA1234BB' })).data).toEqual({ error: 'not_found' })
    expect((await notFound.tools.run('lookup_plate', { plate: 'hello' })).data).toEqual({ error: 'invalid_plate' })
    expect((await notFound.tools.run('lookup_plate', null)).data).toEqual({ error: 'invalid_plate' })

    const broken = make({
      plates: { history: vi.fn().mockRejectedValue(new Error('db')) } as unknown as Partial<PlateService>
    })
    await expect(broken.tools.run('plate_history', { plate: 'AA1234BB' })).rejects.toThrow('db')
  })

  it('plate_history caps the rows', async () => {
    const actions = Array.from({ length: 40 }, () => registration)
    const { tools } = make({
      plates: {
        history: vi.fn(async () => ({ plate: 'АА1234ВВ', region: null, actions }))
      } as unknown as Partial<PlateService>
    })
    const data = (await tools.run('plate_history', { plate: 'AA1234BB' })).data as { total: number; shown: number }
    expect(data).toMatchObject({ total: 40, shown: 15 })
  })

  it('stats_top reads the leaderboards, the rollups and the per-region brands', async () => {
    const metrics = { totalRows: 5, distinctVins: 5 }
    const { tools } = make({
      stats: {
        top: vi.fn(async () => ({
          byBrand: [{ value: 'TOYOTA', distinctPlates: 9, ...metrics }],
          byColor: [],
          byRegion: [],
          topModels: [{ brand: 'VW', model: 'GOLF', distinctPlates: 4, ...metrics }]
        })),
        field: vi.fn(async () => [
          { value: null, distinctPlates: 99, ...metrics },
          { value: 'petrol', distinctPlates: 1, ...metrics },
          { value: 'diesel', distinctPlates: 7, ...metrics }
        ]),
        regionBrands: vi.fn(async () => ({
          regions: [{ region: 'Kyiv city', fleet: 100, brands: [{ brand: 'TOYOTA', n: 10 }] }]
        }))
      } as unknown as Partial<StatsService>
    })
    expect((await tools.run('stats_top', { dimension: 'brand' })).data).toMatchObject({
      rows: [{ value: 'TOYOTA', plates: 9 }]
    })
    expect((await tools.run('stats_top', { dimension: 'model' })).data).toMatchObject({
      rows: [{ value: 'VW GOLF', plates: 4 }]
    })
    expect((await tools.run('stats_top', { dimension: 'fuel' })).data).toMatchObject({
      rows: [
        { value: 'diesel', plates: 7 },
        { value: 'petrol', plates: 1 }
      ]
    })
    expect((await tools.run('stats_top', { dimension: 'brand', region: 'kyiv' })).data).toMatchObject({
      region: 'Kyiv city',
      rows: [{ value: 'TOYOTA', count: 10 }]
    })
    expect((await tools.run('stats_top', { dimension: 'brand', region: 'Mars' })).data).toEqual({ error: 'not_found' })
    expect((await tools.run('stats_top', { dimension: 'wheels' })).data).toEqual({ error: 'invalid_arguments' })
  })

  it('compare_cars links the page with the cars it can describe', async () => {
    const { tools } = make()
    const both = await tools.run('compare_cars', {
      a: { make: 'Kia', model: 'Ceed', year: 2018 },
      b: { make: 'Kia', model: 'Sportage', year: 2019 }
    })
    expect(both.source?.url).toBe('/compare?a=m:kia/ceed/2018&b=m:kia/sportage/2019')
    const vague = await tools.run('compare_cars', { a: { make: 'Kia', model: 'Ceed' }, b: null })
    expect(vague.source?.url).toBe('/compare')
    expect(vague.data).toMatchObject({ carsPreloaded: 0 })
  })

  it('real_world_fuel returns the per-year OBFCM rows with a catalog link, and not_found on a miss', async () => {
    const { tools } = make({
      realWorld: {
        years: vi.fn(async (mk: string, md: string) => ({
          make: mk,
          model: md,
          rows:
            md === 'corolla'
              ? [
                  {
                    year: 2022,
                    fuelCategory: 'petrol',
                    powertrain: 'ice',
                    n: 900,
                    small: false,
                    rwL100P50: 6.7,
                    rwKwh100P50: null,
                    officialL100P50: 5.9,
                    gapPctP50: 14,
                    edsPctP50: null
                  }
                ]
              : []
        }))
      } as unknown as Partial<RealWorldStatsService>
    })
    const hit = await tools.run('real_world_fuel', { make: 'Toyota', model: 'corolla' })
    expect(hit.data).toMatchObject({ rows: [{ year: 2022, realL100: 6.7, gapPercent: 14 }] })
    expect(hit.source?.url).toBe('/cars/toyota/corolla')
    expect((await tools.run('real_world_fuel', { make: 'Toyota', model: 'nope' })).data).toEqual({ error: 'not_found' })
    expect((await tools.run('real_world_fuel', {})).data).toEqual({ error: 'invalid_arguments' })
  })

  it('auction_top sorts by lots, caps to 10 and carries the data date', async () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({
      label: `L${i}`,
      lots: i,
      sold: 0,
      open: 0,
      avgDeltaPercent: null,
      medianSale: null
    }))
    const { tools } = make({
      auctions: {
        stats: vi.fn(async () => ({
          summary: { lots: 100, sold: 40, medianSale: 5000 },
          byMake: rows,
          byRegion: [],
          byYear: [],
          byMonth: [],
          checkedAt: '2026-12-09T00:00:00.000Z'
        }))
      } as unknown as Partial<AuctionsStatsService>
    })
    const data = (await tools.run('auction_top', { dimension: 'make' })).data as {
      asOf: string
      rows: { value: string }[]
    }
    expect(data.asOf).toBe('2026-12-09T00:00:00.000Z')
    expect(data.rows).toHaveLength(10)
    expect(data.rows[0]?.value).toBe('L13')
  })

  it('answers unknown_tool for a name it does not have, and times out a slow tool', async () => {
    const { tools } = make({
      stats: { top: vi.fn(() => new Promise(() => {})) } as unknown as Partial<StatsService>
    })
    expect((await tools.run('drop_table', {})).data).toEqual({ error: 'unknown_tool' })
    tools.timeoutMs = 20
    await expect(tools.run('stats_top', { dimension: 'brand' })).rejects.toThrow('tool timeout')
  })
})
