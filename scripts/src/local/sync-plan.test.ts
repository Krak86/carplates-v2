import { describe, expect, it } from 'vitest'

import { HISTORY_STEPS } from './sources.js'
import { planFor, selectGroups } from './sync-plan.js'

describe('selectGroups', () => {
  it('defaults to everything but the crawlers', () => {
    expect(selectGroups([])).toEqual(['registry', 'feeds', 'external'])
  })

  it('takes --only in manifest order, whatever order it is typed in', () => {
    expect(selectGroups(['--only', 'scrape,feeds'])).toEqual(['feeds', 'scrape'])
  })

  it('--all adds the crawlers', () => {
    expect(selectGroups(['--all'])).toEqual(['registry', 'feeds', 'external', 'scrape'])
  })

  it('rejects an unknown group', () => {
    expect(() => selectGroups(['--only', 'feed'])).toThrow(/unknown "feed"/)
  })
})

describe('planFor', () => {
  it('lists the one-off backfills first, only with --history and only for the feeds group', () => {
    const plain = planFor(['feeds'], false).map(s => s.id)
    const history = planFor(['feeds'], true).map(s => s.id)
    expect(plain).not.toContain('auctions-history')
    expect(history.slice(0, 3)).toEqual(['auctions-history', 'prozorro-history', 'dream-history'])
    const backfills = new Set(HISTORY_STEPS.map(s => s.id))
    expect(planFor(['external'], true).some(s => backfills.has(s.id))).toBe(false)
  })

  it('never puts a crawler in the default plan', () => {
    expect(planFor(selectGroups([]), false).some(s => s.group === 'scrape')).toBe(false)
  })
})
