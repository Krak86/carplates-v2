import { recallTextHash } from '@carplates/db'
import type { FuelRealYearRow } from '@carplates/shared'
import { describe, expect, it } from 'vitest'
import { chunkHash, docToChunks } from './ai-corpus.js'
import {
  aliasSpellings,
  bestTexts,
  caBodies,
  catalogDocs,
  cyrillicMakeNames,
  motBandBody,
  motBandCaption,
  motDocs,
  motPercent,
  motTrimFamily,
  type MotBandInput,
  type MotNames,
  rdwBodies,
  realWorldFacts,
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

describe('UK MOT docs', () => {
  const TYRE = 'tyres/tread-depth/tread-depth-below-requirements-of-1-6mm' // translated in MotReasons
  const RARE = 'body/some/untranslated-reason' // not translated
  const names: MotNames = {
    groups: {
      ua: { tyres: 'Шини', brakes: 'Гальма', lamps: 'Освітлення', suspension: 'Підвіска' },
      ru: { tyres: 'Шины', brakes: 'Тормоза', lamps: 'Освещение', suspension: 'Подвеска' },
      en: { tyres: 'Tyres', brakes: 'Brakes', lamps: 'Lamps and electrics', suspension: 'Suspension' }
    },
    failText: new Map([[RARE, 'Some rare defect found.']])
  }
  const band = (over: Partial<MotBandInput> = {}): MotBandInput => ({
    band: 4,
    tests: 1000,
    fails: 300,
    issueTests: 1000,
    dangerous: 40,
    groups: { tyres: [200, 10], brakes: [150, 5], lamps: [100, 1], suspension: [90, 1], other: [900, 0] },
    reasons: { [RARE]: [500, 0], [TYRE]: [120, 3] },
    ...over
  })
  const baseline = [{ band: 4, tests: 10_000, fails: 2_900 }]
  const model = { makeSlug: 'kia', modelSlug: 'ceed', makeName: 'Kia', modelName: 'Ceed' }

  it('formats shares like the web app and captions bands in thousand km', () => {
    expect(motPercent(0.234, 'en')).toBe('23%')
    expect(motPercent(0.045, 'ua')).toBe('4,5%')
    expect(motBandCaption([0, 25_000, 100_000], 1)).toBe('25-100')
    expect(motBandCaption([0, 25_000, 100_000], 2)).toBe('100+')
  })

  it('renders the measured chunk text: failed vs UK average, dangerous, top 3 groups, reasons', () => {
    const en = motBandBody(band(), baseline[0], names, 'en')
    expect(en).toBe(
      'Common faults in UK inspections of this model. Mileage 100-150 thousand km: failed 30% (UK average 29%). Dangerous 4.0%. ' +
        'Most often: Tyres 20%, Brakes 15%, Lamps and electrics 10%. ' +
        'Top reasons: Some rare defect found 50%; Tyre tread below the legal minimum (1.6 mm) 12%.'
    )
  })

  it('leaves an untranslated reason out of ua / ru (never English there) and keeps it in en', () => {
    const ua = motBandBody(band(), baseline[0], names, 'ua')
    expect(ua).toContain('Протектор шин нижче дозволеного мінімуму (1,6 мм) 12%')
    expect(ua).not.toMatch(/rare defect/)
    expect(ua).toContain('середнє по Великій Британії 29%')
    expect(motBandBody(band(), baseline[0], names, 'ru')).not.toMatch(/rare defect/)
  })

  it('omits parts with no data: no baseline, no dangerous tests, no groups', () => {
    const body = motBandBody(band({ dangerous: 0, groups: { other: [5, 0] }, reasons: {} }), undefined, names, 'en')
    expect(body).toBe('Common faults in UK inspections of this model. Mileage 100-150 thousand km: failed 30%.')
  })

  it('emits one doc per band and language with the band deep link and the single model key', () => {
    const docs = motDocs({ ...model, bands: [band({ band: 4 }), band({ band: 2 })] }, baseline, names)
    expect(docs).toHaveLength(6)
    const first = docs.find(d => d.docId === 'mot/kia/ceed/b4' && d.lang === 'ua')!
    expect(first).toMatchObject({
      source: 'mot',
      title: 'Kia Ceed',
      url: '/cars/kia/ceed?section=faults&tab=b4',
      models: ['kia/ceed']
    })
    expect(docs.map(d => d.docId.slice(-2))).toEqual(['b2', 'b2', 'b2', 'b4', 'b4', 'b4'])
  })

  it('skips a band with fewer than 200 tests', () => {
    expect(motDocs({ ...model, bands: [band({ tests: 199 })] }, baseline, names)).toEqual([])
    expect(motDocs({ ...model, bands: [band({ issueTests: 150 })] }, baseline, names)).toEqual([])
  })

  it('is stable (same text twice) and one chunk per doc, hashed per language', () => {
    const run = () => motDocs({ ...model, bands: [band()] }, baseline, names).flatMap(docToChunks)
    expect(run().map(c => c.contentHash)).toEqual(run().map(c => c.contentHash))
    expect(run()).toHaveLength(3)
    expect(new Set(run().map(c => c.contentHash)).size).toBe(3)
    expect(run()[0]!.models).toEqual(['kia/ceed'])
  })
})

describe('motTrimFamily', () => {
  const key = (makeKey: string, modelKey: string, tests = 100) => ({
    kind: 'car',
    makeKey,
    modelKey,
    model: modelKey,
    tests
  })
  const keys = [
    key('kia', 'ev6gtline'),
    key('kia', 'ev6air', 50),
    key('kia', 'niro'),
    key('bmw', 'ix3msport'),
    key('bmw', 'ix35')
  ]

  it('pools every trim key that starts with the model name', () => {
    expect(motTrimFamily(keys, 'kia', 'EV6').toSorted()).toEqual(['ev6air', 'ev6gtline'])
  })

  it('does not let a digit-ending name take a longer number', () => {
    expect(motTrimFamily(keys, 'bmw', 'iX3')).toEqual(['ix3msport'])
  })

  it('is empty when nothing starts with the name', () => {
    expect(motTrimFamily(keys, 'kia', 'Stinger')).toEqual([])
  })
})

describe('real-world and Finnish facts', () => {
  const year = (over: Partial<FuelRealYearRow>): FuelRealYearRow => ({
    year: 2022,
    fuelCategory: 'petrol',
    powertrain: 'ice',
    n: 100,
    small: false,
    rwL100P50: 7.84,
    rwKwh100P50: null,
    officialL100P50: 6.6,
    gapPctP50: 18.4,
    edsPctP50: null,
    ...over
  })

  it('writes rounded real l/100 km with the gap, per language', () => {
    expect(realWorldFacts([year({})], undefined, 'en')).toEqual([
      'Real-world fuel use in Europe (OBFCM): petrol 7.8 l/100 km (18% above the official figure).'
    ])
    expect(realWorldFacts([year({})], undefined, 'ua')[0]).toContain('бензин 7,8 l/100 km (18% вище від заявленої)')
  })

  it('weights by cars, skips small samples and gives a PHEV only its electric share', () => {
    const rows = [
      year({ n: 300, rwL100P50: 8, gapPctP50: 10 }),
      year({ n: 100, rwL100P50: 6, gapPctP50: 30 }),
      year({ n: 5, small: true, rwL100P50: 20, gapPctP50: 200 }),
      year({ powertrain: 'phev', rwL100P50: 3, gapPctP50: null, edsPctP50: 29.4, n: 50 })
    ]
    const [line] = realWorldFacts(rows, undefined, 'en')
    expect(line).toContain('petrol 7.5 l/100 km (15% above')
    expect(line).toContain('plug-in hybrid: drives on electricity about 29%')
    expect(line).not.toContain('200')
  })

  it('adds the Finnish old-age share and is empty with nothing known', () => {
    expect(realWorldFacts([], { mature: 1000, old: 250, share: 0.25 }, 'en')).toEqual([
      "Finland: 25% of this model's cars first used 5-24 years ago are still on the road at 15 or more years old (longevity)."
    ])
    expect(realWorldFacts([], undefined, 'ru')).toEqual([])
  })

  it('puts the lines into the model and make docs, and nothing when there are no facts', () => {
    const models = [{ makeSlug: 'skoda', modelSlug: 'octavia', makeName: 'Skoda', modelName: 'Octavia', rank: 1 }]
    const makes = [{ makeSlug: 'skoda', makeName: 'Skoda' }]
    const facts = {
      fuel: new Map([['skoda/octavia', [year({})]]]),
      finland: new Map(),
      brandGap: new Map([['skoda', -4.2]])
    }
    const docs = catalogDocs(makes, models, [], [], facts)
    const body = (id: string): string => docs.find(d => d.docId === id && d.lang === 'en')!.body
    expect(body('catalog/skoda/octavia')).toContain('petrol 7.8 l/100 km')
    expect(body('catalog/skoda')).toContain('on average 4% below the official figure (EU data)')
    const plain = catalogDocs(makes, models, [])
    expect(plain.find(d => d.docId === 'catalog/skoda/octavia' && d.lang === 'en')!.body).not.toContain('OBFCM')
  })
})
