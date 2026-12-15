import { describe, expect, it } from 'vitest'

import type { DbService } from '../db/db.service.js'
import { lookupVinPattern } from './vin-pattern.js'

const dbWith = (rows: unknown[], seen: { where?: unknown } = {}): DbService =>
  ({
    db: {
      select: () => ({
        from: () => ({
          where: (cond: unknown) => {
            seen.where = cond
            return { limit: () => Promise.resolve(rows) }
          }
        })
      })
    }
  }) as unknown as DbService

describe('lookupVinPattern', () => {
  it('is null when the prefix is unknown', async () => {
    expect(await lookupVinPattern(dbWith([]), 'NMTBB0JE30R140388')).toBeNull()
  })

  it('maps the stored row to the contract (no table-only columns)', async () => {
    const row = {
      pattern: 'NMTBB0JE',
      n: 1466,
      brand: 'TOYOTA',
      model: 'COROLLA',
      modelShare: 1,
      fuel: 'БЕНЗИН',
      capacity: 1598,
      powerKw: 90,
      body: 'СЕДАН',
      kind: 'ЛЕГКОВИЙ',
      yearMin: 2014,
      yearMax: 2017,
      specShare: 0.69,
      asOf: '2026-12-15'
    }
    const got = await lookupVinPattern(dbWith([row]), 'nmtbb0je30r140388')
    expect(got).toMatchObject({ n: 1466, brand: 'TOYOTA', model: 'COROLLA', capacity: 1598, specShare: 0.69 })
    expect(got).not.toHaveProperty('pattern')
    expect(got).not.toHaveProperty('asOf')
  })
})
