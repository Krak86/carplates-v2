import { describe, expect, it } from 'vitest'

import { alternatesFor, DEFAULT_LOCALE, localeFromParam, localePath, paramFromLocale } from './locales.ts'

describe('locale routing', () => {
  it('serves the default locale at the root and the others under a prefix', () => {
    expect(DEFAULT_LOCALE).toBe('uk')
    expect(localePath('uk')).toBe('/')
    expect(localePath('ru')).toBe('/ru/')
    expect(localePath('en', 'stories/x')).toBe('/en/stories/x/')
    expect(localePath('uk', '/brands/')).toBe('/brands/')
  })

  it('maps the [...lang] param both ways', () => {
    expect(localeFromParam(undefined)).toBe('uk')
    expect(localeFromParam('ru')).toBe('ru')
    expect(() => localeFromParam('uk')).toThrow()
    expect(() => localeFromParam('de')).toThrow()
    expect(paramFromLocale('uk')).toBeUndefined()
    expect(paramFromLocale('en')).toBe('en')
  })
})

describe('alternatesFor', () => {
  it('lists the locales a page exists in plus x-default', () => {
    const list = alternatesFor('https://data.carsua.app/', { uk: '/stories/a/', en: '/en/stories/b/' })
    expect(list.map(a => [a.hreflang, a.href])).toEqual([
      ['uk-UA', 'https://data.carsua.app/stories/a/'],
      ['en', 'https://data.carsua.app/en/stories/b/'],
      ['x-default', 'https://data.carsua.app/stories/a/']
    ])
  })

  it('has no x-default when the default locale is missing', () => {
    const list = alternatesFor('https://data.carsua.app', { ru: '/ru/x/' })
    expect(list.map(a => a.hreflang)).toEqual(['ru-UA'])
  })
})
