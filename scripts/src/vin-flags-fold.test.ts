import { describe, expect, it } from 'vitest'

import { VinFlagAccumulator, vinRowFlags } from './vin-flags-fold.js'

// 10th char (index 9): 'F' = 2015 / 1985; 'A' = 2010 / 1980.
const vinWithYearChar = (c: string): string => `1HGCM8263${c}A123456`

describe('vinRowFlags', () => {
  it('flags a WMI maker that differs from the registered make', () => {
    const r = vinRowFlags({ vin: 'KMHXX00XXXX000000', makeYear: 2015, makeSlug: 'toyota' })
    expect(r.wmiChecked).toBe(true)
    expect(r.flags).toContain('wmi_brand')
    expect(vinRowFlags({ vin: 'KMHXX00XXXX000000', makeYear: 2015, makeSlug: 'hyundai' }).flags).not.toContain(
      'wmi_brand'
    )
  })

  it('does not check an unlisted WMI or a row without a make', () => {
    expect(vinRowFlags({ vin: 'ZZZXX00XXXX000000', makeYear: 1999, makeSlug: 'audi' }).wmiChecked).toBe(false)
    expect(vinRowFlags({ vin: 'KMHXX00XXXX000000', makeYear: 2015, makeSlug: null }).wmiChecked).toBe(false)
  })

  it('flags the year character only for a North American WMI and a gap over one year', () => {
    expect(vinRowFlags({ vin: vinWithYearChar('F'), makeYear: 2015, makeSlug: 'honda' }).flags).toEqual([])
    expect(vinRowFlags({ vin: vinWithYearChar('F'), makeYear: 2016, makeSlug: 'honda' }).flags).toEqual([])
    const bad = vinRowFlags({ vin: vinWithYearChar('F'), makeYear: 2005, makeSlug: 'honda' })
    expect(bad.yearChecked).toBe(true)
    expect(bad.flags).toEqual(['year_char'])
    expect(vinRowFlags({ vin: 'WVWZZZ1JZ' + 'F' + 'W000001', makeYear: 2005, makeSlug: 'vw' }).yearChecked).toBe(false)
  })
})

describe('VinFlagAccumulator', () => {
  it('counts a VIN once per flag and merges flags of one VIN', () => {
    const acc = new VinFlagAccumulator()
    const vin = vinWithYearChar('F')
    acc.add({ vin, makeYear: 2005, makeSlug: 'honda' })
    acc.add({ vin, makeYear: 2005, makeSlug: 'honda' })
    acc.addMultiPlate([vin, 'WVWZZZ1JZXW000001'], 500)
    const totals = Object.fromEntries(acc.totals().map(t => [t.flag, t]))
    expect(totals.year_char).toEqual({ flag: 'year_char', flagged: 1, checked: 2 })
    expect(totals.multi_plate).toEqual({ flag: 'multi_plate', flagged: 2, checked: 500 })
    expect(acc.rows().find(r => r.vin === vin)?.flags).toEqual(['multi_plate', 'year_char'])
  })
})
