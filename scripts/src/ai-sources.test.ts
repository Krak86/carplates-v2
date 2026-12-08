import { recallTextHash } from '@carplates/db'
import { describe, expect, it } from 'vitest'
import { chunkHash, docToChunks } from './ai-corpus.js'
import {
  aliasSpellings,
  bestTexts,
  caBodies,
  catalogDocs,
  cyrillicMakeNames,
  rdwBodies,
  recallDocs,
  type RecallTarget
} from './ai-sources.js'

const row = (text: string, lang: string, over: Partial<{ quality: string | null; at: number }> = {}) => ({
  textHash: recallTextHash(text.split('|')[0]!),
  lang,
  text: text.split('|')[1] ?? text,
  quality: over.quality ?? 'machine',
  translatedAt: new Date(over.at ?? 1)
})

describe('catalogDocs', () => {
  const models = [
    { makeSlug: 'alfa-romeo', modelSlug: 'giulia', makeName: 'Alfa Romeo', modelName: 'Giulia', rank: 2 },
    { makeSlug: 'alfa-romeo', modelSlug: 'stelvio', makeName: 'Alfa Romeo', modelName: 'Stelvio', rank: 1 }
  ]
  const aliases = [
    { brand: 'ALFA ROMEO', model: 'GIULIA', makeSlug: 'alfa-romeo', modelSlug: 'giulia' },
    { brand: 'АЛЬФА РОМЕО', model: 'ДЖУЛІЯ', makeSlug: 'alfa-romeo', modelSlug: 'giulia' }
  ]
  const docs = catalogDocs(
    [
      { makeSlug: 'alfa-romeo', makeName: 'Alfa Romeo' },
      { makeSlug: 'empty', makeName: 'Empty' }
    ],
    models,
    aliases
  )

  it('has a doc per language for every model and every make that has a page', () => {
    expect(docs.filter(d => d.docId === 'catalog/alfa-romeo/giulia').map(d => d.lang)).toEqual(['ua', 'ru', 'en'])
    expect(docs.filter(d => d.docId === 'catalog/alfa-romeo')).toHaveLength(3)
    expect(docs.some(d => d.docId === 'catalog/empty')).toBe(false)
  })

  it('links only to catalog routes and keeps the Cyrillic spelling in the text', () => {
    const giulia = docs.find(d => d.docId === 'catalog/alfa-romeo/giulia' && d.lang === 'ua')!
    expect(giulia.url).toBe('/cars/alfa-romeo/giulia')
    expect(giulia.body).toContain('АЛЬФА РОМЕО ДЖУЛІЯ')
    expect(giulia.body).not.toContain('ALFA ROMEO GIULIA') // same as the canonical name, case-folded
  })

  it('lists a make by its most popular models first', () => {
    const make = docs.find(d => d.docId === 'catalog/alfa-romeo' && d.lang === 'en')!
    expect(make.body).toContain('Models: Stelvio, Giulia.')
  })
})

describe('Cyrillic make names', () => {
  const vw = { makeSlug: 'volkswagen', ua: 'Фо́льксваген', ru: 'Фо́льксваген' }
  const models = [{ makeSlug: 'volkswagen', modelSlug: 'golf', makeName: 'Volkswagen', modelName: 'Golf', rank: 1 }]
  const docs = catalogDocs([{ makeSlug: 'volkswagen', makeName: 'Volkswagen' }], models, [], [vw])
  const body = (docId: string, lang: string): string => docs.find(d => d.docId === docId && d.lang === lang)!.body

  it('strips the stress mark and dedupes the ua / ru spelling', () => {
    expect(cyrillicMakeNames(vw, 'ua')).toEqual(['Фольксваген'])
    expect(cyrillicMakeNames({ makeSlug: 'bmw', ua: 'Бе-Ем-Ве', ru: 'Бэ-Эм-Вэ' }, 'ru')).toEqual([
      'Бэ-Эм-Вэ',
      'Бе-Ем-Ве'
    ])
  })

  it('puts the name in ua / ru model and make docs, never in en', () => {
    expect(body('catalog/volkswagen/golf', 'ua')).toContain('Кирилицею: Фольксваген Golf.')
    expect(body('catalog/volkswagen/golf', 'ru')).toContain('Кириллицей: Фольксваген Golf.')
    expect(body('catalog/volkswagen', 'ru')).toContain('Кириллицей: Фольксваген.')
    expect(body('catalog/volkswagen/golf', 'en')).not.toMatch(/[А-Яа-я]/)
  })

  it('ignores a Latin respelling and a missing row', () => {
    expect(cyrillicMakeNames({ makeSlug: 'x', ua: 'FOLKS-vah-gen', ru: null }, 'ua')).toEqual([])
    expect(cyrillicMakeNames(undefined, 'ua')).toEqual([])
  })
})

describe('aliasSpellings', () => {
  it('dedupes case-insensitively, shortest first, capped', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      brand: 'B',
      model: `M${'x'.repeat(i)}`,
      makeSlug: 'b',
      modelSlug: 'm'
    }))
    const out = aliasSpellings('B M', [...many, ...many, { brand: 'b', model: 'm', makeSlug: 'b', modelSlug: 'm' }])
    expect(out).toHaveLength(20)
    expect(out[0]).toBe('B Mx') // 'B M' is the canonical name, so it is not an alias
    expect(out).toEqual(out.toSorted((a, b) => a.length - b.length || a.localeCompare(b)))
  })
})

describe('bestTexts', () => {
  it('prefers reviewed over machine, then newest', () => {
    const best = bestTexts([
      row('a|old', 'uk', { at: 1 }),
      row('a|new', 'uk', { at: 2 }),
      row('a|reviewed', 'uk', { quality: 'reviewed', at: 0 })
    ])
    expect(best.get(`${recallTextHash('a')}|uk`)).toBe('reviewed')
  })
})

describe('rdwBodies', () => {
  const recall = { defect: 'lek', consequences: 'brand', remedy: null }
  it('indexes a language only when every present field is translated', () => {
    const best = bestTexts([
      row('lek|витік', 'uk'),
      row('brand|пожежа', 'uk'),
      row('lek|утечка', 'ru'), // ru lacks "brand"
      row('lek|leak', 'en'),
      row('brand|fire', 'en')
    ])
    const out = rdwBodies(recall, best)
    expect(Object.keys(out)).toEqual(['ua', 'en'])
    expect(out.ua).toBe('Дефект: витік\n\nНаслідки: пожежа')
    expect(out.ru).toBeUndefined()
  })

  it('never falls back to the Dutch original', () => {
    expect(rdwBodies(recall, new Map())).toEqual({})
  })
})

describe('caBodies', () => {
  const comment = 'Issue:\nBrakes fail.\nSafety Risk:\nCrash.'
  it('keeps the English original and adds a translation only when every section has one', () => {
    const best = bestTexts([
      row('Brakes fail.|Гальма відмовляють.', 'uk'),
      row('Crash.|Аварія.', 'uk'),
      row('Brakes fail.|Тормоза отказывают.', 'ru')
    ])
    const out = caBodies(comment, best)
    expect(out.en).toContain('Brakes fail.')
    expect(out.ua).toContain('Гальма відмовляють.')
    expect(out.ua).toContain('Аварія.')
    expect(out.ru).toBeUndefined()
  })

  it('returns nothing for an empty comment', () => {
    expect(caBodies(null, new Map())).toEqual({})
  })
})

describe('recallDocs', () => {
  const target = (modelSlug: string, n: number): RecallTarget => ({
    makeSlug: 'vw',
    modelSlug,
    makeName: 'VW',
    modelName: modelSlug,
    n
  })

  it('links to the recall section of the biggest covered model and skips languages without a body', () => {
    const docs = recallDocs('rdw', 'RK1', [target('polo', 10), target('golf', 99)], {
      ua: 'Дефект: x',
      en: 'Defect: x'
    })
    expect(docs.map(d => d.lang)).toEqual(['ua', 'en'])
    expect(docs[0]!.docId).toBe('recall/rdw/RK1')
    expect(docs[0]!.url).toBe('/cars/vw/golf?section=recalls')
    expect(docs[0]!.title).toBe('Відкликання VW golf, VW polo')
    expect(docs[0]!.body).toContain('Нідерланди (RDW)')
  })

  it('lists every covered model, not only the linked one, in a stable order', () => {
    const [doc] = recallDocs('rdw', 'RK1', [target('polo', 10), target('golf', 99)], { en: 'x' })
    expect(doc!.models).toEqual(['vw/golf', 'vw/polo'])
    expect(docToChunks(doc!)[0]!.models).toEqual(['vw/golf', 'vw/polo'])
  })

  it('has no docs when no covered model has a page', () => {
    expect(recallDocs('ca', '1', [], { en: 'x' })).toEqual([])
  })

  it('gives each language its own hash for the same docId', () => {
    const chunks = recallDocs('rdw', 'RK1', [target('golf', 1)], { ua: 'a', ru: 'a', en: 'a' }).flatMap(docToChunks)
    expect(new Set(chunks.map(c => c.contentHash)).size).toBe(3)
    expect(chunks[0]!.contentHash).toBe(chunkHash('recall', 'recall/rdw/RK1', 'ua', chunks[0]!.content))
  })
})
