import { describe, expect, it } from 'vitest'

import type { DbService } from '../db/db.service.js'
import { StatsService } from './stats.service.js'

function serviceWith(rows: unknown[]): StatsService {
  const dbService = { db: { select: () => ({ from: () => Promise.resolve(rows) }) } } as unknown as DbService
  return new StatsService(dbService, {} as never, {} as never)
}

describe('StatsService.vinFlagTotals', () => {
  it('maps the rollup rows and reports the newest as_of', async () => {
    const out = await serviceWith([
      { flag: 'multi_plate', flagged: 26, checked: 7_900_000, asOf: '2026-12-13' },
      { flag: 'year_char', flagged: 496, checked: 749_000, asOf: '2026-12-14' }
    ]).vinFlagTotals()
    expect(out.asOf).toBe('2026-12-14')
    expect(out.totals).toEqual([
      { flag: 'multi_plate', flagged: 26, checked: 7_900_000 },
      { flag: 'year_char', flagged: 496, checked: 749_000 }
    ])
  })

  it('is empty before the first refresh', async () => {
    expect(await serviceWith([]).vinFlagTotals()).toEqual({ asOf: null, totals: [] })
  })
})
