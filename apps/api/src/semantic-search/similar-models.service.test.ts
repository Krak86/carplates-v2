import { describe, expect, it, vi } from 'vitest'

import type { DbService } from '../db/db.service.js'
import type { ChunkMatch } from './helpers.js'
import type { SemanticSearchService } from './semantic-search.service.js'
import { SimilarModelsService } from './similar-models.service.js'

const chunk = (docId: string, distance: number): ChunkMatch => ({
  id: 1,
  docId,
  source: 'catalog',
  title: docId,
  url: null,
  content: '',
  model: 'm1',
  distance
})

/** Drizzle's fluent select chain, resolving to `rows` at `.limit()`. */
const fakeDb = (rows: unknown[]): DbService =>
  ({
    db: { select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit: async () => rows }) }) }) }) }
  }) as unknown as DbService

const query = { make: 'vw', model: 'golf', lang: 'en', limit: 3 } as const

describe('SimilarModelsService', () => {
  it('queries the catalog source with the stored vector of the model and shapes the neighbours', async () => {
    const nearestChunks = vi.fn(async () => [
      chunk('catalog/vw/golf', 0),
      chunk('catalog/audi/a3', 0.1),
      chunk('catalog/vw', 0.12)
    ])
    const service = new SimilarModelsService(fakeDb([{ embedding: [0.5, 0.5] }]), {
      nearestChunks
    } as unknown as SemanticSearchService)
    const res = await service.similar(query)
    expect(nearestChunks).toHaveBeenCalledWith([0.5, 0.5], expect.objectContaining({ lang: 'en', source: 'catalog' }))
    expect(res).toEqual({
      make: 'vw',
      model: 'golf',
      lang: 'en',
      models: [{ make: 'audi', model: 'a3', title: 'catalog/audi/a3', distance: 0.1 }]
    })
  })

  it('answers an empty list, without a vector search, when the model has no indexed document', async () => {
    const nearestChunks = vi.fn()
    const service = new SimilarModelsService(fakeDb([]), { nearestChunks } as unknown as SemanticSearchService)
    expect((await service.similar(query)).models).toEqual([])
    expect(nearestChunks).not.toHaveBeenCalled()
  })
})
