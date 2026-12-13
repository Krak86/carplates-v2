import { describe, expect, it } from 'vitest'

import { photoYears } from './CatalogPhotoStrip.helpers'

describe('photoYears', () => {
  it('spreads newest to oldest, both ends included', () => {
    expect(photoYears(2007, 2025)).toEqual([2025, 2019, 2013, 2007])
  })

  it('uses every year of a short span', () => {
    expect(photoYears(2020, 2021)).toEqual([2021, 2020])
    expect(photoYears(2020, 2020)).toEqual([2020])
  })

  it('is empty without a range', () => {
    expect(photoYears(null, 2020)).toEqual([])
    expect(photoYears(2021, 2020)).toEqual([])
  })
})
