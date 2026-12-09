import { describe, expect, it } from 'vitest'

import { buildMotLexicon, motNameKey, motSkeleton, parseMileageKm, resolveMotQuery, stripMileage } from './motQuery.js'

const lexicon = buildMotLexicon([
  { key: 'volkswagen/golf', makeNames: ['Volkswagen', 'Фольксваген'], modelNames: ['Golf', 'Гольф'] },
  { key: 'volkswagen/up', makeNames: ['Volkswagen', 'Фольксваген'], modelNames: ['Up'] },
  { key: 'bmw/3series', makeNames: ['BMW', 'БМВ'], modelNames: ['3 Series', '3 серії', '3series'] },
  { key: 'toyota/landcruiser', makeNames: ['Toyota', 'Тойота'], modelNames: ['Land Cruiser'] },
  { key: 'toyota/corolla', makeNames: ['Toyota', 'Тойота'], modelNames: ['Corolla'] },
  { key: 'fiat/idea', makeNames: ['Fiat', 'Фіат'], modelNames: ['Idea'] },
  { key: 'audi/a6', makeNames: ['Audi', 'Ауді'], modelNames: ['A6'] },
  { key: 'chevrolet/lacetti', makeNames: ['Chevrolet', 'Шевроле'], modelNames: ['Lacetti'] },
  { key: 'nissan/juke', makeNames: ['Nissan', 'Ніссан', 'Ниссан'], modelNames: ['Juke'] },
  { key: 'toyota/camry', makeNames: ['Toyota', 'Тойота'], modelNames: ['Camry'] },
  { key: 'skoda/octavia', makeNames: ['Skoda', 'Шкода'], modelNames: ['Octavia', 'Октавія'] }
])

describe('parseMileageKm', () => {
  it.each([
    ['200 тис', 200_000],
    ['200 тыс. км', 200_000],
    ['200к', 200_000],
    ['150k km', 150_000],
    ['150 000 км', 150_000],
    ['120000 miles', 193_121],
    ['120k mi', 193_121],
    ['залишок 85000 км', 85_000],
    // A digit of the model name must not glue onto the mileage.
    ['Kia EV6 100k brakes', 100_000],
    ['Tesla Model 3 120k tyres', 120_000],
    ['Tesla Model 3 120 тис шини', 120_000],
    ['Kia EV6 100 000 км', 100_000]
  ])('%s -> %i km', (text, km) => {
    expect(parseMileageKm(text)?.km).toBe(km)
  })

  it.each(['golf 2015', 'golf 2.0 tdi', '190 км', 'brakes 12', 'пробіг'])('%s is no mileage', text => {
    expect(parseMileageKm(text)).toBeNull()
  })
})

describe('resolveMotQuery', () => {
  it('splits model, mileage and symptoms (en)', () => {
    expect(resolveMotQuery('Volkswagen Golf 150k km brake discs worn', lexicon)).toEqual({
      models: ['volkswagen/golf'],
      km: 150_000,
      band: 5,
      symptoms: 'brake discs worn'
    })
  })

  it('reads a Cyrillic make and model (ua)', () => {
    const p = resolveMotQuery('Фольксваген Гольф 200 тис гальма зношені', lexicon)
    expect(p.models).toEqual(['volkswagen/golf'])
    expect([p.km, p.band]).toEqual([200_000, 6])
    expect(p.symptoms).toBe('гальма зношені')
  })

  it('reads a Cyrillic make with a Latin model name (the lexicon holds no Cyrillic model names for most models)', () => {
    const p = resolveMotQuery('Тойота Corolla 100 тис скрипить підвіска', lexicon)
    expect(p).toMatchObject({ models: ['toyota/corolla'], band: 4, symptoms: 'скрипить підвіска' })
  })

  it('takes the longest model name and folds ё / accents', () => {
    expect(resolveMotQuery('toyota land cruiser rust', lexicon).models).toEqual(['toyota/landcruiser'])
    expect(resolveMotQuery('Тойота Королла', lexicon).models).toEqual(['toyota/corolla'])
    expect(motNameKey('Фольксва́ген')).toBe(motNameKey('Фольксваген'))
  })

  it('needs the make for a very short model name', () => {
    expect(resolveMotQuery('what to look up when buying', lexicon).models).toEqual([])
    expect(resolveMotQuery('volkswagen up suspension', lexicon).models).toEqual(['volkswagen/up'])
  })

  it('keeps a numeric model name and does not take its digits as mileage', () => {
    const p = resolveMotQuery('BMW 3 series 250000 km oil leak', lexicon)
    expect(p.models).toEqual(['bmw/3series'])
    expect(p.km).toBe(250_000)
    expect(p.symptoms).toBe('oil leak')
  })

  it('is a miss without a known model (a make alone, or no model at all)', () => {
    expect(resolveMotQuery('BMW brakes', lexicon).models).toEqual([])
    expect(resolveMotQuery('how do I check a VIN', lexicon)).toMatchObject({ models: [], km: null, band: null })
  })

  it('leaves empty symptoms when only model and mileage were typed', () => {
    expect(resolveMotQuery('Octavia 100 тис км', lexicon)).toMatchObject({
      models: ['skoda/octavia'],
      band: 4,
      symptoms: ''
    })
  })

  it('reads a Cyrillic model name by sound (A5c2)', () => {
    expect(resolveMotQuery('Королла 200 тис гальма', lexicon)).toMatchObject({
      models: ['toyota/corolla'],
      band: 6,
      symptoms: 'гальма'
    })
    expect(resolveMotQuery('Тойота Ленд Крузер шум підвіски', lexicon)).toMatchObject({
      models: ['toyota/landcruiser'],
      symptoms: 'шум підвіски'
    })
  })

  it('never reads a make as a sound-alike model', () => {
    expect(resolveMotQuery('Ауді А6 гальма', lexicon).models).toEqual(['audi/a6'])
  })

  it('does not read an ordinary Cyrillic word as a model', () => {
    expect(resolveMotQuery('гальма скрипять', lexicon).models).toEqual([])
    expect(resolveMotQuery('вібрація керма', lexicon).models).toEqual([])
  })
})

describe('ru / ua names that sound different from the catalog spelling (A5i)', () => {
  it.each([
    ['Лачетті 100 тис гальма', 'chevrolet/lacetti'],
    ['Шевроле Лачетти 100 тыс тормоза', 'chevrolet/lacetti'],
    ['Нісан Джук 80 тис гальма', 'nissan/juke'],
    ['Тойота Камри 90 тыс тормоза', 'toyota/camry']
  ])('%s', (text, key) => {
    expect(resolveMotQuery(text, lexicon).models).toEqual([key])
  })

  it('no ordinary ua / ru symptom word resolves a model', () => {
    const words = [
      'гальма',
      'тормоза',
      'скрип',
      'скрипит',
      'стук',
      'шум',
      'вібрація',
      'вибрация',
      'витік',
      'течь',
      'масло',
      'свічки',
      'свечи',
      'шини',
      'шины',
      'амортизатори',
      'підвіска',
      'подвеска',
      'рулевое',
      'кермо',
      'джерк',
      'чек',
      'лампа',
      'ключ',
      'лук',
      'юк',
      'камера',
      'коробка',
      'ланцюг',
      'цепь',
      'шланг',
      'стартер',
      'зчеплення',
      'сцепление',
      'вихлоп',
      'выхлоп',
      'дим',
      'дым',
      'акб',
      'генератор'
    ]
    for (const w of words) expect(resolveMotQuery(w + ' 100 тис', lexicon).models, w).toEqual([])
  })
})

describe('make names by sound and stripMileage', () => {
  it('reads "Нісан" as Nissan and cuts the make word from the symptoms', () => {
    expect(resolveMotQuery('Нісан Джук 85 тис гальма', lexicon)).toMatchObject({
      models: ['nissan/juke'],
      symptoms: 'гальма'
    })
  })

  it.each([
    ['Golf 100 тис гальма', 'Golf гальма'],
    ['Kia EV6 100k brakes', 'Kia EV6 brakes'],
    ['Audi 100 brakes', 'Audi 100 brakes'],
    ['part 12345', 'part 12345'],
    ['150 000 км', '150 000 км']
  ])('stripMileage %s -> %s', (text, out) => {
    expect(stripMileage(text)).toBe(out)
  })
})

describe('motSkeleton', () => {
  it('is the same for a Latin name and its Cyrillic respelling', () => {
    const pairs: [string, string][] = [
      ['golf', 'гольф'],
      ['corolla', 'королла'],
      ['landcruiser', 'лендкрузер'],
      ['qashqai', 'кашкай'],
      ['passat', 'пассат'],
      ['tiguan', 'тігуан'],
      ['x5', 'х5'],
      ['camry', 'камри'],
      ['juke', 'джук']
    ]
    for (const [latin, cyr] of pairs) expect(motSkeleton(cyr), latin).toBe(motSkeleton(latin))
  })

  it('reads a soft Latin c as ch too (Lacetti / Лачетті)', () => {
    expect(motSkeleton('лачетті')).toBe(motSkeleton('lacetti', 'C'))
  })
})
