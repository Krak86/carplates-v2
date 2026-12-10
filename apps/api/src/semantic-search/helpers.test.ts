import { describe, expect, it } from 'vitest'

import {
  candidateCount,
  escapeLike,
  isMiss,
  scopeRecallLinks,
  scoreOf,
  sortByDistance,
  toHits,
  toSimilarModels,
  type ChunkMatch
} from './helpers.js'

const chunk = (over: Partial<ChunkMatch>): ChunkMatch => ({
  id: 1,
  docId: 'catalog/vw/golf',
  source: 'catalog',
  title: 'Volkswagen Golf',
  url: '/cars/vw/golf',
  content: 'The Volkswagen Golf model in the car catalog.',
  model: 'Xenova/multilingual-e5-small',
  distance: 0.12,
  ...over
})

describe('toHits', () => {
  it('keeps the nearest chunk per document, nearest first, and fixes an out-of-order scan', () => {
    const hits = toHits(
      [
        chunk({ id: 1, docId: 'a', distance: 0.2 }),
        chunk({ id: 2, docId: 'b', distance: 0.15 }),
        chunk({ id: 3, docId: 'a', distance: 0.11 })
      ],
      5
    )
    expect(hits.map(h => [h.docId, h.distance])).toEqual([
      ['a', 0.11],
      ['b', 0.15]
    ])
  })

  it('stops at the limit and rounds the distance', () => {
    const rows = ['a', 'b', 'c'].map((docId, i) => chunk({ docId, distance: 0.1234567 + i / 100 }))
    const hits = toHits(rows, 2)
    expect(hits).toHaveLength(2)
    expect(hits[0]?.distance).toBe(0.123)
  })

  it('cuts the snippet and keeps a null url', () => {
    const [hit] = toHits([chunk({ url: null, content: 'word '.repeat(200) })], 1)
    expect(hit?.url).toBeNull()
    expect(hit?.snippet.length).toBeLessThanOrEqual(223)
    expect(hit?.snippet.endsWith('...')).toBe(true)
  })
})

describe('scopeRecallLinks', () => {
  const hits = toHits(
    [
      chunk({ docId: 'recall/rdw/1', source: 'recall', url: '/cars/skoda/octavia?section=recalls' }),
      chunk({ docId: 'catalog/vw/golf', url: '/cars/vw/golf' })
    ],
    5
  )

  it('points a recall hit at the scoped model, leaves other sources alone', () => {
    const scoped = scopeRecallLinks(hits, 'volkswagen/golf')
    expect(scoped.find(h => h.source === 'recall')?.url).toBe('/cars/volkswagen/golf?section=recalls')
    expect(scoped.find(h => h.source === 'catalog')?.url).toBe('/cars/vw/golf')
  })

  it('is a no-op without forModel', () => {
    expect(scopeRecallLinks(hits, undefined)).toBe(hits)
  })
})

describe('isMiss / candidateCount / sortByDistance', () => {
  it('treats no hit and a hit past the cutoff as a miss', () => {
    expect(isMiss([])).toBe(true)
    expect(isMiss([chunk({ distance: 0.1521 })])).toBe(true)
    expect(isMiss([chunk({ distance: 0.152 })])).toBe(false)
    expect(isMiss([chunk({ distance: 0.11 })])).toBe(false)
  })

  it('over-fetches chunks but caps it', () => {
    expect(candidateCount(8)).toBe(32)
    expect(candidateCount(20)).toBe(80)
  })

  it('does not mutate its input', () => {
    const rows = [chunk({ distance: 0.3 }), chunk({ distance: 0.1 })]
    expect(sortByDistance(rows).map(r => r.distance)).toEqual([0.1, 0.3])
    expect(rows[0]?.distance).toBe(0.3)
  })
})

describe('source bonus', () => {
  it('ranks a help chunk above a recall chunk that is slightly closer, but keeps the raw distance in the hit', () => {
    const rows = [
      chunk({ id: 1, docId: 'recall/rdw/1', source: 'recall', distance: 0.171 }),
      chunk({ id: 2, docId: 'help/search', source: 'help', distance: 0.195 })
    ]
    expect(sortByDistance(rows).map(r => r.docId)).toEqual(['help/search', 'recall/rdw/1'])
    expect(toHits(rows, 2)[0]?.distance).toBe(0.195)
  })

  it('keeps the score for ranking only; the miss check uses the raw distance and the cutoff of the source', () => {
    expect(scoreOf(chunk({ source: 'help', distance: 0.2 }))).toBeCloseTo(0.17)
    expect(isMiss([chunk({ source: 'help', distance: 0.1912 })])).toBe(false)
    expect(isMiss([chunk({ source: 'help', distance: 0.23 })])).toBe(true)
    expect(isMiss([chunk({ source: 'catalog', distance: 0.16 })])).toBe(true)
  })

  it('is a match when any candidate passes its own source cutoff, even if the best-ranked one does not', () => {
    const rows = [chunk({ id: 1, source: 'help', distance: 0.22 }), chunk({ id: 2, source: 'catalog', distance: 0.15 })]
    expect(isMiss(rows)).toBe(false)
    expect(isMiss([rows[0]!])).toBe(true)
  })
})

describe('escapeLike', () => {
  it('makes %, _ and backslash literal', () => {
    expect(escapeLike('100%_a\\b')).toBe('100\\%\\_a\\\\b')
    expect(escapeLike('plain text')).toBe('plain text')
  })
})

describe('toSimilarModels', () => {
  const self = 'catalog/vw/golf'

  it('drops the model itself and make docs, keeps one per model, nearest first, at most limit', () => {
    const models = toSimilarModels(
      [
        chunk({ id: 1, docId: self, distance: 0 }),
        chunk({ id: 2, docId: 'catalog/vw', title: 'Volkswagen', distance: 0.05 }),
        chunk({ id: 3, docId: 'catalog/skoda/octavia', title: 'Skoda Octavia', distance: 0.1234 }),
        chunk({ id: 4, docId: 'catalog/skoda/octavia', title: 'Skoda Octavia', distance: 0.2 }),
        chunk({ id: 5, docId: 'catalog/audi/a3', title: 'Audi A3', distance: 0.09 }),
        chunk({ id: 6, docId: 'catalog/opel/astra', title: 'Opel Astra', distance: 0.15 })
      ],
      self,
      2
    )
    expect(models).toEqual([
      { make: 'audi', model: 'a3', title: 'Audi A3', distance: 0.09 },
      { make: 'skoda', model: 'octavia', title: 'Skoda Octavia', distance: 0.123 }
    ])
  })

  it('ignores other sources, odd doc ids and returns nothing for an empty list', () => {
    expect(
      toSimilarModels(
        [
          chunk({ docId: 'recall/rdw/1', source: 'recall' }),
          chunk({ docId: 'catalog/a/b/c' }),
          chunk({ docId: 'catalog//b' })
        ],
        self,
        5
      )
    ).toEqual([])
    expect(toSimilarModels([], self, 5)).toEqual([])
  })
})
