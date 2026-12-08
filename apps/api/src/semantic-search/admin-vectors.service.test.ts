import { SEMANTIC_MISS_DISTANCE } from '@carplates/shared'
import { describe, expect, it, vi } from 'vitest'

import type { DbService } from '../db/db.service.js'
import { AdminVectorsService } from './admin-vectors.service.js'
import type { EmbedderService } from './embedder.service.js'
import type { ChunkMatch } from './helpers.js'
import type { SemanticSearchService } from './semantic-search.service.js'

const chunk = (id: number, distance: number): ChunkMatch => ({
  id,
  docId: `help/${id}`,
  source: 'help',
  title: `Doc ${id}`,
  url: null,
  content: `Content ${id}`,
  model: 'm1',
  distance
})

/** Drizzle's fluent select chain (with or without `where`), resolving to `rows` at `.limit()`. */
const fakeDb = (rows: unknown[]): DbService => {
  const ordered = { orderBy: () => ({ limit: async () => rows }) }
  return { db: { select: () => ({ from: () => ({ ...ordered, where: () => ordered }) }) } } as unknown as DbService
}

function service(chunks: ChunkMatch[], ilikeRows: unknown[] = []): AdminVectorsService {
  const embedder = { embedQuery: vi.fn(async () => [0.1]) } as unknown as EmbedderService
  const semantic = { nearestChunks: vi.fn(async () => chunks) } as unknown as SemanticSearchService
  return new AdminVectorsService(fakeDb(ilikeRows), embedder, semantic)
}

const query = { q: 'abc', lang: 'en', limit: 2 } as const

describe('AdminVectorsService.inspect', () => {
  it('ranks raw chunks by distance, keeps every chunk of a document, the stored model and the unrounded distance', async () => {
    const res = await service([chunk(1, 0.2), chunk(2, 0.1234567), chunk(3, 0.15)]).inspect(query)
    expect(res.hits.map(h => [h.rank, h.chunkId, h.distance, h.model])).toEqual([
      [1, 2, 0.1234567, 'm1'],
      [2, 3, 0.15, 'm1']
    ])
    expect(res.missDistance).toBe(SEMANTIC_MISS_DISTANCE)
    expect(res.wouldMiss).toBe(false)
  })

  it('flags a miss when the best hit is past the cutoff or there is none', async () => {
    expect((await service([chunk(1, 0.22)]).inspect(query)).wouldMiss).toBe(true)
    expect((await service([chunk(1, 0.19)]).inspect(query)).wouldMiss).toBe(false)
    expect((await service([]).inspect(query)).wouldMiss).toBe(true)
  })

  it('adds the ILIKE list with a snippet instead of the full content', async () => {
    const res = await service(
      [],
      [{ chunkId: 9, docId: 'help/9', source: 'help', title: 'T', url: null, content: 'abc  def' }]
    ).inspect(query)
    expect(res.ilike).toEqual([
      { chunkId: 9, docId: 'help/9', source: 'help', title: 'T', url: null, snippet: 'abc def' }
    ])
  })
})

describe('AdminVectorsService.misses', () => {
  it('returns ISO dates and no other columns', async () => {
    const lastSeen = new Date('2026-12-01T10:00:00Z')
    const row = { queryNorm: 'zzz', lang: 'ua', hits: 3, bestScore: 0.2, lastSeen }
    const res = await new AdminVectorsService(
      fakeDb([row]) as never,
      {} as EmbedderService,
      {} as SemanticSearchService
    ).misses()
    expect(res.misses).toEqual([{ ...row, lastSeen: '2026-12-01T10:00:00.000Z' }])
  })
})
