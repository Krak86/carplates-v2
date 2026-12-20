import { describe, expect, it, vi } from 'vitest'

import { fetchBrands, fetchRegionStats, mergeRegionStats } from './carsua-api.ts'

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const summary = (make: string, n: number, indexable = true) => ({
  make,
  makeName: make.toUpperCase(),
  n,
  modelCount: 2,
  topBrand: make.toUpperCase(),
  indexable
})

describe('fetchBrands', () => {
  it('takes the biggest indexable makes and one detail call each', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith('/api/catalog/makes')) {
        return json({
          makes: [summary('bmw', 30), summary('hidden', 20, false), summary('audi', 10), summary('seat', 5)]
        })
      }
      const make = decodeURIComponent(url.split('/').pop() ?? '')
      return json({
        ...summary(make, 1),
        models: Array.from({ length: 15 }, (_, i) => ({
          model: `m${i}`,
          modelName: `M${i}`,
          n: 15 - i,
          yearMin: 2000,
          yearMax: null
        }))
      })
    })
    const out = await fetchBrands({ baseUrl: 'https://api.example', fetchImpl, sleep: () => Promise.resolve() }, 2)
    expect(out.map(b => b.make)).toEqual(['bmw', 'audi'])
    expect(out[0]?.models).toHaveLength(12)
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  it('fails on a malformed answer instead of building from it', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ makes: [{ make: 1 }] }))
    await expect(
      fetchBrands({ baseUrl: 'https://api.example', fetchImpl, sleep: () => Promise.resolve() }, 5)
    ).rejects.toThrow()
  })
})

describe('region stats', () => {
  const brands = {
    regions: [
      { region: 'Львівська область', fleet: 100, brands: [{ brand: 'VOLKSWAGEN', n: 40 }] },
      { region: 'Невідома область', fleet: 5, brands: [] }
    ]
  }
  const facets = {
    regions: [
      {
        region: 'Львівська область',
        fleet: 100,
        models: [{ value: 'VOLKSWAGEN PASSAT', n: 10 }],
        fuels: [{ value: 'petrol', n: 60 }],
        origins: [{ value: 'DE', n: 50 }]
      }
    ]
  }

  it('merges both endpoints per region, with the short id and localized names', () => {
    const [row, ...rest] = mergeRegionStats(brands, facets)
    expect(rest).toEqual([])
    expect(row).toMatchObject({
      region: 'lviv',
      name: 'Львівська область',
      names: { uk: 'Львівська область', ru: 'Львовская область', en: 'Lviv Oblast' },
      fleet: 100
    })
    expect(row?.models[0]?.value).toBe('VOLKSWAGEN PASSAT')
  })

  it('reads both endpoints', async () => {
    const fetchImpl = vi.fn(async (url: string) => json(url.endsWith('region-brands') ? brands : facets))
    const out = await fetchRegionStats({ baseUrl: 'https://api.example', fetchImpl, sleep: () => Promise.resolve() })
    expect(out.map(r => r.region)).toEqual(['lviv'])
  })
})
