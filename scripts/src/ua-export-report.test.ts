import { describe, expect, it } from 'vitest'

import { codePattern, foldCode, productCode, registryBrands, reportRow } from './ua-export-report.js'

const matches = (code: string, text: string): boolean => codePattern(code)?.test(foldCode(text)) ?? false

describe('productCode', () => {
  it('drops the note and the brand word, and folds look-alike letters', () => {
    expect(productCode('А079.13 (пригород)', ['баз'])).toBe('A079.13')
    expect(productCode('МАЗ 206068', registryBrands('Маз'))).toBe('206068')
    expect(productCode('МАЗ-103', registryBrands('Маз'))).toBe('103')
    expect(productCode('Богдан А 092', ['богдан'])).toBe('A 092')
  })
})

describe('codePattern', () => {
  it('ignores separators and variant suffixes but not another number', () => {
    expect(matches('A079.14', 'а-079.14')).toBe(true)
    expect(matches('A079.14', 'A07914Ш эталон')).toBe(true)
    expect(matches('A079.14', 'а079.141')).toBe(false)
    expect(matches('079.45', 'А079.45')).toBe(true)
  })
})

describe('reportRow', () => {
  it('sums the registry pairs of the family brands with their wiki status', () => {
    const product = { url: 'u', title: 'А079.14', categories: ['Автобусы', 'Эталон'], specs: [] }
    const pairs = [
      { brand: 'баз', model: 'а079.14', n: 10 },
      { brand: 'баз а079.14', model: '', n: 3 },
      { brand: 'богдан', model: 'а079.14', n: 100 }
    ]
    const row = reportRow(product, pairs, new Map([['баз\u0000а079.14', 'not_found']]))
    expect(row).toMatchObject({ code: 'A079.14', cars: 13, carsWithPhoto: 0, pairs: 2, topStatus: 'not_found' })
    expect(row.statuses).toBe('not_found:10 none:3')
  })
})
