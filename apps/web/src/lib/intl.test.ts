import { describe, expect, it } from 'vitest'

import { guessTextLang, htmlLang } from '@/lib/intl'

describe('htmlLang', () => {
  it('maps the app codes to BCP 47', () => {
    expect(htmlLang('ua')).toBe('uk')
    expect(htmlLang('ru')).toBe('ru')
    expect(htmlLang(null)).toBeUndefined()
  })
})

describe('guessTextLang', () => {
  it('spots Ukrainian by its own letters', () => {
    expect(guessTextLang('Заміна гальмівних колодок на Leaf')).toBe('uk')
  })
  it('spots Russian by its own letters', () => {
    expect(guessTextLang('Замена тормозных колодок, это просто')).toBe('ru')
  })
  it('spots Latin-only text as English', () => {
    expect(guessTextLang('Nissan Leaf battery swap')).toBe('en')
  })
  it('leaves ambiguous Cyrillic and numbers undefined', () => {
    expect(guessTextLang('Нова батарея')).toBeUndefined()
    expect(guessTextLang('2018')).toBeUndefined()
  })
})
