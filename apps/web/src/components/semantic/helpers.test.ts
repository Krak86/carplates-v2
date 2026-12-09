import { describe, expect, it } from 'vitest'

import { hitKind, isFreeTextQuery, safeHitUrl, toSemanticLang } from './helpers'

describe('isFreeTextQuery', () => {
  it.each(['brake recall Golf', 'Golf 7', 'Фольксваген Гольф', 'відкликання гальм', 'Golf', 'how to read a plate'])(
    'sends "%s" to the semantic search',
    q => expect(isFreeTextQuery(q)).toBe(true)
  )

  it.each(['AA1234BB', 'аа 1234 вв', '1HGCM82633A004352', '24320ВА', 'AX22925', 'AA 12', 'KRAK86', 'a', ''])(
    'keeps "%s" on the plate / VIN path',
    q => expect(isFreeTextQuery(q)).toBe(false)
  )
})

describe('hit helpers', () => {
  it('maps the source to a card type', () => {
    expect(hitKind({ source: 'catalog' })).toBe('model')
    expect(hitKind({ source: 'recall' })).toBe('recall')
    expect(hitKind({ source: 'mot' })).toBe('faults')
    expect(hitKind({ source: 'help' })).toBe('help')
    expect(hitKind({ source: 'law' })).toBe('help')
  })

  it('links only in-app paths', () => {
    expect(safeHitUrl('/cars/volkswagen/golf')).toBe('/cars/volkswagen/golf')
    expect(safeHitUrl('//evil.example')).toBeNull()
    expect(safeHitUrl('https://evil.example')).toBeNull()
    expect(safeHitUrl(null)).toBeNull()
  })

  it('falls back to ua for an unknown language', () => {
    expect(toSemanticLang('en')).toBe('en')
    expect(toSemanticLang('de')).toBe('ua')
  })
})
