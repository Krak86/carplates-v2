import { FUN_CARD_DOCS, FUN_CARD_LIMIT, userSettingsSchema } from '@carplates/shared'
import { describe, expect, it } from 'vitest'

import { defaultFields } from './helpers'
import { cardsSignature, fromSyncCards, toSyncCards, type CardsByDoc } from './sync'
import { DEFAULT_STYLE, DOC_KINDS } from './types'

const cards = (): CardsByDoc => ({
  licence: defaultFields('licence'),
  registration: defaultFields('registration'),
  policy: defaultFields('policy')
})

describe('fun cards account sync', () => {
  it('uses the same document kinds as the shared schema', () => {
    expect([...FUN_CARD_DOCS]).toEqual([...DOC_KINDS])
  })

  it('one card per kind fits the shared schema and the limit', () => {
    const list = toSyncCards(DEFAULT_STYLE, cards())
    expect(list).toHaveLength(DOC_KINDS.length)
    expect(list.length).toBeLessThanOrEqual(FUN_CARD_LIMIT)
    const settings = {
      defaultMode: 'images',
      streams: { earth: 'a', traffic: 'b', city: 'c' },
      presets: [],
      activePresetId: null,
      useDefaultBackground: false,
      funCards: list
    }
    expect(userSettingsSchema.safeParse(settings).success).toBe(true)
  })

  it('round-trips text and look', () => {
    const source = cards()
    source.licence = { ...source.licence, surname: 'Іваненко', surnameLat: 'Ivanenko' }
    const style = { ...DEFAULT_STYLE, theme: 'green' as const, gloss: 77 }
    const back = fromSyncCards(toSyncCards(style, source))
    expect(back.fields).toEqual(source)
    expect(back.style).toEqual(style)
  })

  it('reads a bad stored look value as the default for that value only', () => {
    const [first] = toSyncCards(DEFAULT_STYLE, cards())
    const back = fromSyncCards([{ ...first!, style: { ...first!.style, theme: 'neon', gloss: 10 } }])
    expect(back.style?.theme).toBe(DEFAULT_STYLE.theme)
    expect(back.style?.gloss).toBe(10)
  })

  it('leaves a missing kind out, so the caller keeps its own text', () => {
    const [first] = toSyncCards(DEFAULT_STYLE, cards())
    expect(Object.keys(fromSyncCards([first!]).fields)).toEqual(['licence'])
    expect(fromSyncCards([])).toEqual({ style: null, fields: {} })
  })

  it('compares equal regardless of key order, and differs on a change', () => {
    const a = toSyncCards(DEFAULT_STYLE, cards())
    const reordered = a.map(c => ({ fields: c.fields, style: c.style, doc: c.doc }))
    expect(cardsSignature(reordered)).toBe(cardsSignature(a))
    const changed = toSyncCards(DEFAULT_STYLE, { ...cards(), policy: { ...cards().policy, x: 'y' } })
    expect(cardsSignature(changed)).not.toBe(cardsSignature(a))
    expect(cardsSignature(null)).toBe('')
  })

  it('never carries a photo', () => {
    expect(JSON.stringify(toSyncCards(DEFAULT_STYLE, cards()))).not.toMatch(/photo|data:image/i)
  })
})
