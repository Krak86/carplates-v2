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

const MISS_QUERY = { label: 'all', minHits: 1, sort: 'seen', limit: 100 } as const

/** select().from().leftJoin().where().orderBy().limit() resolving to `rows`; update().set().where().returning() to `updated`. */
function missDb(rows: unknown[], updated: unknown[] = []) {
  const sets: unknown[] = []
  const limit = async (): Promise<unknown[]> => rows
  const select = { from: () => ({ leftJoin: () => ({ where: () => ({ orderBy: () => ({ limit }) }) }) }) }
  const update = () => ({
    set: (values: unknown) => {
      sets.push(values)
      return { where: () => ({ returning: async () => updated }) }
    }
  })
  const db = { select: () => select, update, transaction: async (fn: (tx: unknown) => unknown) => fn({ update }) }
  return { dbService: { db } as unknown as DbService, sets }
}

const missService = (dbService: DbService): AdminVectorsService =>
  new AdminVectorsService(dbService, {} as EmbedderService, {} as SemanticSearchService)

describe('AdminVectorsService.misses', () => {
  it('returns ISO dates, the triage state and no identifiers', async () => {
    const lastSeen = new Date('2026-12-01T10:00:00Z')
    const row = {
      queryNorm: 'zzz',
      lang: 'ua',
      hits: 3,
      bestScore: 0.2,
      lastSeen,
      triageLabel: 'needs_chunk',
      triagedAt: new Date('2026-12-02T10:00:00Z'),
      promotedAt: null,
      promoteExpect: null,
      nearestDocId: 'help/ua/search'
    }
    const res = await missService(missDb([row]).dbService).misses(MISS_QUERY)
    expect(res.misses).toEqual([
      { ...row, lastSeen: '2026-12-01T10:00:00.000Z', triagedAt: '2026-12-02T10:00:00.000Z', promotedAt: null }
    ])
  })
})

describe('AdminVectorsService.setLabels', () => {
  it('runs one update per distinct label and sums the rows', async () => {
    const { dbService, sets } = missDb([], [{ queryNorm: 'a' }])
    const res = await missService(dbService).setLabels({
      items: [
        { queryNorm: 'a', lang: 'en', label: 'ignore' },
        { queryNorm: 'b', lang: 'en', label: 'ignore' },
        { queryNorm: 'c', lang: 'en', label: null }
      ]
    })
    expect(sets).toHaveLength(2)
    expect(res.updated).toBe(2)
  })

  it('drops the export mark for a label that cannot be promoted, keeps it for one that can', async () => {
    const { dbService, sets } = missDb([], [{ queryNorm: 'a' }])
    await missService(dbService).setLabels({ items: [{ queryNorm: 'a', lang: 'en', label: 'ignore' }] })
    await missService(dbService).setLabels({ items: [{ queryNorm: 'a', lang: 'en', label: 'real_fault' }] })
    expect(sets[0]).toMatchObject({ triageLabel: 'ignore', promotedAt: null, promoteExpect: null })
    expect(sets[1]).toMatchObject({ triageLabel: 'real_fault' })
    expect(sets[1]).not.toHaveProperty('promotedAt')
  })
})

describe('AdminVectorsService.promote', () => {
  it('marks a row, or clears the mark with null', async () => {
    const { dbService, sets } = missDb([], [{ queryNorm: 'a' }])
    const svc = missService(dbService)
    expect(await svc.promote({ queryNorm: 'a', lang: 'en', expect: 'help/en/search' })).toEqual({ updated: 1 })
    await svc.promote({ queryNorm: 'a', lang: 'en', expect: null })
    expect(sets[0]).toMatchObject({ promoteExpect: 'help/en/search' })
    expect(sets[1]).toEqual({ promotedAt: null, promoteExpect: null })
  })
})
