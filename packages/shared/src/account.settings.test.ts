import { describe, expect, it } from 'vitest'

import { FUN_CARD_DOCS, FUN_CARD_LIMIT, userSettingsSchema } from './account.js'

const base = {
  defaultMode: 'images',
  streams: { earth: 'a', traffic: 'b', city: 'c' },
  presets: [],
  activePresetId: null,
  useDefaultBackground: false
}
const card = {
  doc: 'licence',
  style: { finish: 'plastic', gloss: 40, signature: true },
  fields: { surname: 'Іваненко' }
}

describe('user settings: funCards', () => {
  it('parses a document saved before funCards existed', () => {
    const parsed = userSettingsSchema.parse(base)
    expect(parsed.funCards).toBeUndefined()
  })

  it('accepts null and round-trips cards unchanged', () => {
    expect(userSettingsSchema.parse({ ...base, funCards: null }).funCards).toBeNull()
    const parsed = userSettingsSchema.parse({ ...base, funCards: [card] })
    expect(parsed.funCards).toEqual([card])
    expect(userSettingsSchema.parse(JSON.parse(JSON.stringify(parsed)))).toEqual(parsed)
  })

  it('caps the cards at the limit', () => {
    const many = (n: number): unknown[] => Array.from({ length: n }, () => card)
    expect(userSettingsSchema.safeParse({ ...base, funCards: many(FUN_CARD_LIMIT) }).success).toBe(true)
    expect(userSettingsSchema.safeParse({ ...base, funCards: many(FUN_CARD_LIMIT + 1) }).success).toBe(false)
  })

  it('rejects an unknown document kind and non-string fields', () => {
    expect(userSettingsSchema.safeParse({ ...base, funCards: [{ ...card, doc: 'passport' }] }).success).toBe(false)
    expect(userSettingsSchema.safeParse({ ...base, funCards: [{ ...card, fields: { a: 1 } }] }).success).toBe(false)
  })

  it('lists the three document kinds', () => {
    expect(FUN_CARD_DOCS).toEqual(['licence', 'registration', 'policy'])
  })
})
