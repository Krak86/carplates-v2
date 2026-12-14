import { describe, expect, it } from 'vitest'

import type { DbService } from '../db/db.service.js'
import { knownFlags, lookupVinFlags } from './vin-flags.js'

describe('knownFlags', () => {
  it('keeps known flags and drops unknown ones', () => {
    expect(knownFlags(['wmi_brand', 'future_flag'])).toEqual(['wmi_brand'])
  })

  it('gives null for none', () => {
    expect(knownFlags([])).toBeNull()
    expect(knownFlags(null)).toBeNull()
    expect(knownFlags(['future_flag'])).toBeNull()
  })
})

describe('lookupVinFlags', () => {
  const dbWith = (rows: unknown[]): DbService =>
    ({
      db: { select: () => ({ from: () => ({ where: () => ({ limit: () => Promise.resolve(rows) }) }) }) }
    }) as unknown as DbService

  it('gives null without a VIN, without querying', async () => {
    expect(await lookupVinFlags({} as DbService, null)).toBeNull()
    expect(await lookupVinFlags({} as DbService, '')).toBeNull()
  })

  it('returns the stored known flags, null when the VIN has no row', async () => {
    expect(await lookupVinFlags(dbWith([{ flags: ['year_char', 'x'] }]), 'abc')).toEqual(['year_char'])
    expect(await lookupVinFlags(dbWith([]), 'abc')).toBeNull()
  })
})
