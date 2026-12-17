import { catalogLookupSchema } from '@carplates/shared'
import { describe, expect, it, vi } from 'vitest'

import type { DbService } from '../db/db.service.js'

import type { CatalogModel } from '@carplates/shared'
import { CatalogService, attachBases } from './catalog.service.js'

/** The snapshot read: model rows, alias rows, make rows, then the distinct pronounced slugs (selectDistinct). */
function setup(pronounced: string[]) {
  const model = {
    makeSlug: 'bmw',
    modelSlug: 'x5',
    makeName: 'BMW',
    modelName: 'X5',
    n: 10,
    yearMin: 2000,
    yearMax: 2025,
    topRawBrand: 'BMW',
    topRawModel: 'X5',
    kindGroup: 'car',
    indexable: true,
    rank: 1,
    stats: {}
  }
  const results = [[model], [], []]
  const select = vi.fn().mockImplementation(() => ({ from: () => Promise.resolve(results.shift() ?? []) }))
  const selectDistinct = vi.fn().mockImplementation(() => ({
    from: () => Promise.resolve(pronounced.map(slug => ({ slug })))
  }))
  return new CatalogService({ db: { select, selectDistinct } } as unknown as DbService)
}

describe('CatalogService.lookup pronounce', () => {
  it('names the make slug when the brand has a pronunciation, even without a model page', async () => {
    const res = await setup(['bmw']).lookup('BMW', 'Z4')
    expect(catalogLookupSchema.safeParse(res).error?.issues).toBeUndefined()
    expect(res).toEqual({ page: null, pronounce: 'bmw' })
  })

  it('is null for a make without pronunciation rows', async () => {
    const res = await setup([]).lookup('BMW', 'Z4')
    expect(res.pronounce).toBeNull()
  })
})

describe('attachBases', () => {
  const page = (make: string, model: string, makeName: string, modelName: string, topBrand: string, topModel: string) =>
    [`${make}/${model}`, { make, model, makeName, modelName, topBrand, topModel }] as const
  const models = () =>
    new Map(
      [
        page('hyundai', 'i30', 'Hyundai', 'i30', 'HYUNDAI', 'I30'),
        page('sks', 'hi30', 'СКС', 'HI30', 'СКС', 'HI30-ПС'),
        page('sks', 'rds', 'СКС', 'RDS', 'СКС', 'RDS-02РП')
      ].map(([k, v]) => [k, v as unknown as CatalogModel])
    )

  it('sets the base page and name of a mapped upfitter model', () => {
    const m = models()
    attachBases(m)
    expect(m.get('sks/hi30')?.base).toEqual({ make: 'hyundai', model: 'i30', name: 'Hyundai i30' })
    expect(m.get('hyundai/i30')?.base).toBeUndefined()
  })

  it('is null when the base car has no catalog page', () => {
    const m = models()
    m.delete('hyundai/i30')
    attachBases(m)
    expect(m.get('sks/hi30')?.base).toBeNull()
  })
})
