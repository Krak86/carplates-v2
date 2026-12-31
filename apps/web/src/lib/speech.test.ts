import { describe, expect, it } from 'vitest'

import { findVoice, replySpeech, splitSentences } from '@/lib/speech'

describe('speech helpers', () => {
  it('splits at sentence ends and lines, keeping decimals and domains', () => {
    expect(splitSentences('Об’єм 2.0 л. Див. carsua.app!\n\n- пункт')).toEqual([
      'Об’єм 2.0 л.',
      'Див.',
      'carsua.app!',
      '- пункт'
    ])
  })

  it('cuts a very long sentence at spaces', () => {
    const pieces = splitSentences('слово '.repeat(100))
    expect(pieces.length).toBeGreaterThan(2)
    expect(pieces.every(p => p.length <= 200)).toBe(true)
    expect(pieces.join(' ')).toBe('слово '.repeat(100).trim())
  })

  it('reads in the language of the text, else of the UI, never Cyrillic in English', () => {
    expect(replySpeech('Это ответ', 'ua').lang).toBe('ru-RU')
    expect(replySpeech('2018', 'ru').lang).toBe('ru-RU')
    expect(replySpeech('Нова батарея', 'en').lang).toBe('uk-UA')
  })

  it('finds a voice by exact tag, then by language', () => {
    const voices = [{ lang: 'en-GB' }, { lang: 'en_US' }]
    expect(findVoice(voices, 'en-US')).toBe(voices[1])
    expect(findVoice(voices, 'en-AU')).toBe(voices[0])
    expect(findVoice(voices, 'uk-UA')).toBeUndefined()
  })
})
