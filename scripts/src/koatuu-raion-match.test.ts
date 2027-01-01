import { describe, expect, it } from 'vitest'

import { buildCrosswalk, nameKey, raionNames } from './koatuu-raion-match.js'
import type { CodeRow } from './koatuu-raion-match.js'

const row = (code: string, name: string, level: string, category = ''): CodeRow => ({ code, name, level, category })

const katottg: CodeRow[] = [
  row('UA46020000000000000', 'Стрийський район', '2'),
  row('UA46040000000000000', 'Золочівський район (1921—2023)', '2'),
  row('UA46020010010000000', 'Унікальне', '4', 'С'),
  row('UA46020010020000000', 'Іванівка', '4', 'С'),
  row('UA46040010010000000', 'Іванівка', '4', 'С'),
  row('UA46040010020000000', 'Друге', '4', 'С'),
  row('UA46040010030000000', 'Старе Місто', '4', 'С'),
  row('UA46020010030000000', 'Стрий', '4', 'М')
]

const resolve = (rows: CodeRow[]) => buildCrosswalk(rows, katottg)

describe('buildCrosswalk', () => {
  it('matches a name that is unique in the oblast', () => {
    const out = resolve([row('4620180001', 'Унікальне', '4', 'С')])
    expect(out.get('4620180001')).toEqual({ oblast: 'Львівська', raion: 'Стрийський', method: 'name' })
  })

  it('places a repeated name with the other settlements of its old raion', () => {
    const out = resolve([row('4620180001', 'Унікальне', '4', 'С'), row('4620180002', 'Іванівка', '4', 'С')])
    expect(out.get('4620180002')).toEqual({ oblast: 'Львівська', raion: 'Стрийський', method: 'old-raion' })
  })

  it('leaves a repeated name unresolved on a tie or without any neighbour', () => {
    const tie = resolve([
      row('4620180001', 'Унікальне', '4', 'С'),
      row('4620180003', 'Друге', '4', 'С'),
      row('4620180002', 'Іванівка', '4', 'С')
    ])
    expect(tie.get('4620180002')).toEqual({ method: null, reason: 'ambiguous' })
    const alone = resolve([row('4620180002', 'Іванівка', '4', 'С')])
    expect(alone.get('4620180002')).toEqual({ method: null, reason: 'ambiguous' })
  })

  it('sends a city district to its parent city', () => {
    const out = resolve([row('4611200000', 'Стрий', '2'), row('4611236300', 'Центральний', '3', 'Р')])
    expect(out.get('4611236300')).toEqual({ oblast: 'Львівська', raion: 'Стрийський', method: 'city-district' })
  })

  it('never matches a renamed city to a namesake village', () => {
    const out = resolve([row('4611800000', 'Старе Місто', '2', 'М')])
    expect(out.get('4611800000')).toEqual({ method: null, reason: 'no-name' })
  })

  it('prefers the entry marked as a city over a namesake of unknown category', () => {
    const out = buildCrosswalk(
      [row('4610600000', 'Стрий', '2')],
      [...katottg, row('UA46040010040000000', 'Стрий', '4')]
    )
    expect(out.get('4610600000')).toEqual({ oblast: 'Львівська', raion: 'Стрийський', method: 'name' })
  })

  it('leaves unknown names and non-settlements unresolved', () => {
    const out = resolve([row('4620180009', 'Немає', '4', 'С'), row('4620100000', 'Унікальне', '2')])
    expect(out.get('4620180009')).toEqual({ method: null, reason: 'no-name' })
    expect(out.get('4620100000')).toEqual({ method: null, reason: 'not-settlement' })
  })

  it('takes every Kyiv code to the city', () => {
    const out = resolve([row('8036300000', 'Дарницький', '2', 'Р')])
    expect(out.get('8036300000')).toEqual({ oblast: 'Київ', raion: 'Київ', method: 'city' })
  })
})

describe('names', () => {
  it('ignores apostrophe and hyphen variants', () => {
    expect(nameKey('Кам’янець - Подільський')).toBe(nameKey("кам'янець-подільський"))
  })

  it('strips the raion suffix and years, and fills the rows missing from the source', () => {
    const names = raionNames(katottg)
    expect(names.get('UA4604')).toBe('Золочівський')
    expect(names.get('UA6308')).toBe("Куп'янський")
  })
})
