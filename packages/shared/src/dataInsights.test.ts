import { describe, expect, it } from 'vitest'

import {
  OWNERSHIP_AGE_BANDS,
  WMI_CATALOG_MAKE_ENTRIES,
  hasEnoughData,
  ownershipAgeBand,
  vinYearCandidates,
  vinYearMismatch,
  wmiCatalogMake,
  wmiMakeMismatch
} from './dataInsights.js'
import { brandSlug } from './brandLogo.js'

describe('ownershipAgeBand', () => {
  it('splits at 3 / 7 / 12 years', () => {
    expect([-1, 0, 3, 4, 7, 8, 12, 13, 40].map(ownershipAgeBand)).toEqual([
      '0-3',
      '0-3',
      '0-3',
      '4-7',
      '4-7',
      '8-12',
      '8-12',
      '13+',
      '13+'
    ])
  })

  it('is null when the age is unknown', () => {
    expect(ownershipAgeBand(null)).toBeNull()
    expect(ownershipAgeBand(undefined)).toBeNull()
    expect(ownershipAgeBand(Number.NaN)).toBeNull()
  })

  it('lists the bands in order', () => {
    expect(OWNERSHIP_AGE_BANDS).toEqual(['0-3', '4-7', '8-12', '13+'])
  })
})

describe('hasEnoughData', () => {
  it('gates on the minimum', () => {
    expect(hasEnoughData(199, 200)).toBe(false)
    expect(hasEnoughData(200, 200)).toBe(true)
    expect(hasEnoughData(null, 5)).toBe(false)
  })
})

describe('vinYearCandidates', () => {
  // 10th character = index 9
  it('decodes the year character in both 30-year cycles', () => {
    expect(vinYearCandidates('1HGCM82633A004352')).toEqual([2003, 2033]) // 10th "3"
    expect(vinYearCandidates('5YJSA1E26HF000337')).toEqual([1987, 2017]) // 10th "H"
    expect(vinYearCandidates('1HGCM82633A004352'.replace(/^(.{9})./, '$1A'))).toEqual([1980, 2010])
    expect(vinYearCandidates('1HGCM82633A004352'.replace(/^(.{9})./, '$1Y'))).toEqual([2000, 2030])
    expect(vinYearCandidates('1HGCM82633A004352'.replace(/^(.{9})./, '$11'))).toEqual([2001, 2031])
  })

  it('is null for a non-17-char VIN or a code outside the table', () => {
    expect(vinYearCandidates('1HGCM8263')).toBeNull()
    expect(vinYearCandidates('1HGCM82630A004352')).toBeNull() // "0"
    expect(vinYearCandidates('1HGCM8263UA004352')).toBeNull() // "U"
  })
})

describe('vinYearMismatch', () => {
  it('passes a matching or one-year-off make year', () => {
    expect(vinYearMismatch('5YJSA1E26HF000337', 2017)).toBe(false)
    expect(vinYearMismatch('5YJSA1E26HF000337', 2016)).toBe(false)
    expect(vinYearMismatch('5YJSA1E26HF000337', 2018)).toBe(false)
  })

  it('flags a year more than one off both cycle candidates', () => {
    expect(vinYearMismatch('5YJSA1E26HF000337', 2012)).toBe(true)
    expect(vinYearMismatch('1HGCM82633A004352', 2015)).toBe(true)
  })

  it('cannot tell without a make year, outside North American WMIs, or for a bad VIN', () => {
    expect(vinYearMismatch('5YJSA1E26HF000337', null)).toBe(false)
    expect(vinYearMismatch('WVWZZZ1JZ3W386752', 2015)).toBe(false)
    expect(vinYearMismatch('5YJSA1E26', 2015)).toBe(false)
    expect(vinYearMismatch('13020600430337377', 1987)).toBe(false)
  })
})

describe('WMI maker', () => {
  it('maps a WMI to a catalog make, case-insensitively', () => {
    expect(wmiCatalogMake('wbaxx')).toBe('bmw')
    expect(wmiCatalogMake('WDD123')).toBe('mercedes-benz')
    expect(wmiCatalogMake('SALLA')).toBe('land-rover')
  })

  it('leaves rebadged or unlisted WMIs unmapped', () => {
    expect(wmiCatalogMake('VF1ABC')).toBeNull()
    expect(wmiCatalogMake('Y6DABC')).toBeNull()
    expect(wmiCatalogMake('')).toBeNull()
  })

  it('flags only a known maker that differs from the registered make', () => {
    expect(wmiMakeMismatch('WBA12345', 'audi')).toBe(true)
    expect(wmiMakeMismatch('WBA12345', 'bmw')).toBe(false)
    // sister brands built under one WMI are not a mismatch
    expect(wmiMakeMismatch('JTD12345', 'lexus')).toBe(false)
    expect(wmiMakeMismatch('5XY12345', 'hyundai')).toBe(false)
    expect(wmiMakeMismatch('WBA12345', 'mini')).toBe(false)
    expect(wmiMakeMismatch('VF1ABC', 'bmw')).toBe(false)
    expect(wmiMakeMismatch('WBA12345', null)).toBe(false)
  })

  it('uses only slugs the brand logo map knows', () => {
    for (const [wmi, make] of WMI_CATALOG_MAKE_ENTRIES) {
      expect(brandSlug(make.replace(/-/g, ' ').toUpperCase()), `${wmi} -> ${make}`).toBe(make)
    }
  })
})
