import { describe, expect, it } from 'vitest'

import { VIN_FLAGS, vinFlagsFieldSchema, vinFlagsStatsResponseSchema } from './vinFlags.js'

describe('vinFlags contract', () => {
  it('accepts a body without the field, with null or with flags', () => {
    expect(vinFlagsFieldSchema.safeParse({}).success).toBe(true)
    expect(vinFlagsFieldSchema.safeParse({ vinFlags: null }).data?.vinFlags).toBeNull()
    expect(vinFlagsFieldSchema.safeParse({ vinFlags: ['wmi_brand'] }).data?.vinFlags).toEqual(['wmi_brand'])
  })

  it('rejects an unknown flag', () => {
    expect(vinFlagsFieldSchema.safeParse({ vinFlags: ['fake_vin'] }).success).toBe(false)
  })

  it('parses the totals response', () => {
    const body = { asOf: '2026-12-14', totals: VIN_FLAGS.map(flag => ({ flag, flagged: 1, checked: 10 })) }
    expect(vinFlagsStatsResponseSchema.parse(body).totals).toHaveLength(VIN_FLAGS.length)
  })
})
