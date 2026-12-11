import { describe, expect, it } from 'vitest'
import type { AdminVectorMiss } from '@carplates/shared'

import {
  advanceIndex,
  applyLabels,
  canPromote,
  defaultExpect,
  labelForKey,
  missKey,
  moveIndex,
  parseMissFilters,
  planLabel,
  pushUndo,
  rangeKeys,
  targetRows,
  UNDO_LIMIT
} from './triage'

const miss = (q: string, over: Partial<AdminVectorMiss> = {}): AdminVectorMiss => ({
  queryNorm: q,
  lang: 'en',
  hits: 1,
  bestScore: 0.2,
  lastSeen: '2026-12-11T10:00:00.000Z',
  triageLabel: null,
  ...over
})

const rows = [miss('a'), miss('b', { triageLabel: 'ignore' }), miss('c'), miss('d')]

describe('labelForKey', () => {
  it('maps 1-5 to the labels, 0 to clear, anything else to nothing', () => {
    expect(labelForKey('1')).toBe('off_topic')
    expect(labelForKey('5')).toBe('ignore')
    expect(labelForKey('0')).toBeNull()
    expect(labelForKey('6')).toBeUndefined()
    expect(labelForKey('a')).toBeUndefined()
  })
})

describe('moveIndex / rangeKeys / targetRows', () => {
  it('clamps the focus', () => {
    expect(moveIndex(0, -1, 4)).toBe(0)
    expect(moveIndex(3, 1, 4)).toBe(3)
    expect(moveIndex(5, 0, 0)).toBe(0)
  })
  it('selects a range in both directions', () => {
    expect(rangeKeys(rows, 1, 2)).toEqual(['en|b', 'en|c'])
    expect(rangeKeys(rows, 3, 2)).toEqual(['en|c', 'en|d'])
  })
  it('targets the selection in list order, else the focused row', () => {
    expect(targetRows(rows, new Set(['en|d', 'en|a']), 1).map(r => r.queryNorm)).toEqual(['a', 'd'])
    expect(targetRows(rows, new Set(), 2).map(r => r.queryNorm)).toEqual(['c'])
    expect(targetRows([], new Set(), 0)).toEqual([])
  })
})

describe('planLabel / applyLabels / undo', () => {
  it('skips rows that already carry the label and remembers the previous labels', () => {
    const plan = planLabel([rows[0]!, rows[1]!], 'ignore')
    expect(plan?.items).toEqual([{ queryNorm: 'a', lang: 'en', label: 'ignore' }])
    expect(plan?.undo.items).toEqual([{ queryNorm: 'a', lang: 'en', label: null }])
    expect(planLabel([rows[1]!], 'ignore')).toBeNull()
  })
  it('bulk label then undo restores every previous label', () => {
    const plan = planLabel(rows, 'needs_chunk')!
    const labelled = applyLabels(rows, plan.items)
    expect(labelled.map(r => r.triageLabel)).toEqual(['needs_chunk', 'needs_chunk', 'needs_chunk', 'needs_chunk'])
    expect(applyLabels(labelled, plan.undo.items).map(r => r.triageLabel)).toEqual([null, 'ignore', null, null])
  })
  it('drops the export mark when the new label cannot be promoted', () => {
    const promoted = [
      miss('x', { triageLabel: 'needs_chunk', promotedAt: '2026-12-11T10:00:00.000Z', promoteExpect: 'help/en/x' })
    ]
    expect(applyLabels(promoted, [{ queryNorm: 'x', lang: 'en', label: 'real_fault' }])[0]?.promoteExpect).toBe(
      'help/en/x'
    )
    expect(applyLabels(promoted, [{ queryNorm: 'x', lang: 'en', label: 'ignore' }])[0]).toMatchObject({
      promotedAt: null,
      promoteExpect: null
    })
  })
  it('keeps the last UNDO_LIMIT entries', () => {
    let stack: ReturnType<typeof pushUndo> = []
    for (let i = 0; i < UNDO_LIMIT + 5; i++)
      stack = pushUndo(stack, { items: [{ queryNorm: String(i), lang: 'en', label: null }] })
    expect(stack).toHaveLength(UNDO_LIMIT)
    expect(stack[0]?.items[0]?.queryNorm).toBe('5')
  })
})

describe('advanceIndex', () => {
  it('jumps to the next unlabeled row, else one step, else stays on the last row', () => {
    expect(advanceIndex(rows, 0)).toBe(2)
    expect(advanceIndex(rows, 2)).toBe(3)
    expect(advanceIndex(rows, 3)).toBe(3)
  })
})

describe('promotion defaults', () => {
  it('only promotable labels qualify; off-topic defaults to miss, others to the nearest document', () => {
    expect(canPromote(miss('a'))).toBe(false)
    expect(canPromote(miss('a', { triageLabel: 'ignore' }))).toBe(false)
    expect(canPromote(miss('a', { triageLabel: 'needs_chunk' }))).toBe(true)
    expect(defaultExpect(miss('a', { triageLabel: 'off_topic' }))).toBe('miss')
    expect(defaultExpect(miss('a', { triageLabel: 'needs_chunk', nearestDocId: 'help/en/search' }))).toBe(
      'help/en/search'
    )
    expect(defaultExpect(miss('a', { triageLabel: 'needs_chunk' }))).toBe('')
  })
})

describe('parseMissFilters', () => {
  it('defaults to unlabeled and falls back on junk', () => {
    expect(parseMissFilters(new URLSearchParams())).toEqual({
      label: 'unlabeled',
      lang: undefined,
      minHits: 1,
      sort: 'seen'
    })
    const f = parseMissFilters(new URLSearchParams('mlabel=nope&mlang=xx&mhits=-3&msort=hits'))
    expect(f).toEqual({ label: 'unlabeled', lang: undefined, minHits: 1, sort: 'hits' })
    expect(parseMissFilters(new URLSearchParams('mlabel=all&mlang=ua&mhits=3'))).toMatchObject({
      label: 'all',
      lang: 'ua',
      minHits: 3
    })
  })
  it('keys a row by language and query', () => {
    expect(missKey(miss('q'))).toBe('en|q')
  })
})
