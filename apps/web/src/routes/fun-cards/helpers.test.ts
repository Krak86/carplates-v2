import { isUaPlate } from '@carplates/shared'
import { describe, expect, it } from 'vitest'

import {
  categoryForVehicle,
  catKey,
  clampStyle,
  FIELD_DEFS,
  formatDate,
  parseDate,
  parseFunCardsParams,
  prefillFromLookup,
  randomFields,
  randomPlate,
  randomVin,
  selectedCategories,
  setBilingual,
  toggleCategory,
  translitLatToUa,
  translitUa
} from './helpers'
import { DEFAULT_STYLE, DOC_KINDS } from './types'

// A small deterministic generator, so the random data tests do not flake.
function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}
const NOW = new Date(Date.UTC(2026, 11, 11))

describe('translitUa (КМУ №55)', () => {
  it('uses the initial and inner forms', () => {
    expect(translitUa('Єнакієве')).toBe('Yenakiieve')
    expect(translitUa('Їжак')).toBe('Yizhak')
    expect(translitUa('Юрій')).toBe('Yurii')
    expect(translitUa('Яровий')).toBe('Yarovyi')
    expect(translitUa('Андрій')).toBe('Andrii')
    expect(translitUa('Олексій')).toBe('Oleksii')
  })

  it('writes Зг as Zgh and drops soft signs and apostrophes', () => {
    expect(translitUa('Зглобин')).toBe('Zghlobyn')
    expect(translitUa('Згорани')).toBe('Zghorany')
    expect(translitUa('Ольга')).toBe('Olha')
    expect(translitUa("Кузьма Мар'яна")).toBe('Kuzma Mariana')
  })

  it('keeps the case of the source', () => {
    expect(translitUa('ЩЕРБАК')).toBe('SHCHERBAK')
    expect(translitUa('Щербак')).toBe('Shcherbak')
    expect(translitUa('Жук')).toBe('Zhuk')
    expect(translitUa('ЖУК 12')).toBe('ZHUK 12')
  })
})

describe('translitLatToUa', () => {
  it('reverses the common cases', () => {
    expect(translitLatToUa('Shevchenko')).toBe('Шевченко')
    expect(translitLatToUa('Zhuk')).toBe('Жук')
    expect(translitLatToUa('Kharkiv')).toBe('Харків')
    expect(translitLatToUa('Shcherbak')).toBe('Щербак')
  })

  it('round-trips plain names through translitUa', () => {
    for (const name of ['Бондаренко', 'Ткаченко', 'Лисенко', 'Гриценко', 'Захарченко']) {
      expect(translitLatToUa(translitUa(name))).toBe(name)
    }
  })

  it('fills the other side of a pair', () => {
    expect(setBilingual({}, 'surname', 'cyr', 'Жук')).toEqual({ surname: 'Жук', surnameLat: 'Zhuk' })
    expect(setBilingual({}, 'surname', 'lat', 'Zhuk')).toEqual({ surname: 'Жук', surnameLat: 'Zhuk' })
  })
})

describe('dates', () => {
  it('formats and parses DD.MM.YYYY', () => {
    expect(formatDate(NOW)).toBe('11.12.2026')
    expect(parseDate('11.12.2026')?.getTime()).toBe(NOW.getTime())
    expect(parseDate('31.02.2026')).toBeNull()
    expect(parseDate('2026-12-11')).toBeNull()
  })
})

describe('random data', () => {
  it('makes a UA-shaped plate and a clearly made-up VIN', () => {
    const rng = seeded(1)
    for (let i = 0; i < 50; i++) expect(isUaPlate(randomPlate(rng))).toBe(true)
    expect(randomVin(rng)).toMatch(/^FUN[A-HJ-NPR-Z0-9]{14}$/)
  })

  it('fills every field of every document with a valid shape', () => {
    for (const doc of DOC_KINDS) {
      const fields = randomFields(doc, seeded(7), NOW)
      for (const def of FIELD_DEFS[doc]) {
        expect(fields[def.key], `${doc}.${def.key}`).toBeTruthy()
        if (def.type === 'bi') expect(fields[`${def.key}Lat`], `${doc}.${def.key}Lat`).toMatch(/^[\x20-\x7e]+$/)
        if (def.type === 'date') expect(parseDate(fields[def.key] ?? ''), `${doc}.${def.key}`).not.toBeNull()
      }
    }
  })

  it('orders licence dates and ticks B', () => {
    const fields = randomFields('licence', seeded(3), NOW)
    expect(parseDate(fields.expires ?? '')!.getTime()).toBeGreaterThan(parseDate(fields.issued ?? '')!.getTime())
    expect(selectedCategories(fields)).toEqual(['B'])
  })

  it('toggles categories with the issue date', () => {
    const fields = toggleCategory({ issued: '01.02.2020', [catKey('B')]: '01.02.2020' }, 'C', NOW)
    expect(selectedCategories(fields)).toEqual(['B', 'C'])
    expect(fields[catKey('C')]).toBe('01.02.2020')
    expect(selectedCategories(toggleCategory(fields, 'B', NOW))).toEqual(['C'])
  })

  it('keeps the watermark opacity inside its range', () => {
    expect(clampStyle({ ...DEFAULT_STYLE, watermarkOpacity: 0 }).watermarkOpacity).toBe(35)
    expect(clampStyle({ ...DEFAULT_STYLE, watermarkOpacity: 100 }).watermarkOpacity).toBe(70)
  })
})

describe('categoryForVehicle', () => {
  it('maps the registry kind to a category', () => {
    expect(categoryForVehicle('ЛЕГКОВИЙ')).toBe('B')
    expect(categoryForVehicle('МОТОЦИКЛ')).toBe('A')
    expect(categoryForVehicle('МОПЕД')).toBe('A1')
    expect(categoryForVehicle('ВАНТАЖНИЙ', 3000)).toBe('B')
    expect(categoryForVehicle('ВАНТАЖНИЙ', 7000)).toBe('C1')
    expect(categoryForVehicle('ВАНТАЖНИЙ', 18000)).toBe('C')
    expect(categoryForVehicle('АВТОБУС', 6000)).toBe('D1')
    expect(categoryForVehicle('АВТОБУС', 12000)).toBe('D')
    expect(categoryForVehicle('ПРИЧІП', 750)).toBe('BE')
    expect(categoryForVehicle('НАПІВПРИЧІП', 20000)).toBe('CE')
    expect(categoryForVehicle(null)).toBe('B')
  })
})

describe('prefillFromLookup', () => {
  const car = {
    plate: 'AX1151IB',
    brand: 'TOYOTA',
    model: 'COROLLA',
    makeYear: 2015,
    color: 'БІЛИЙ',
    kind: 'ЛЕГКОВИЙ',
    body: 'СЕДАН',
    fuel: 'БЕНЗИН',
    capacity: 1598,
    ownWeight: 1200,
    totalWeight: 1700,
    vin: 'jt2ae09v5r0123456',
    dReg: '2019-05-17'
  }

  it('fills the техпаспорт from the car and leaves the owner alone', () => {
    const fields = prefillFromLookup('registration', car, NOW)
    expect(fields).toMatchObject({
      plate: 'АХ1151ІВ',
      brand: 'Toyota',
      model: 'COROLLA',
      year: '2015',
      color: 'Білий',
      colorLat: 'Bilyi',
      engine: '1598',
      mass: '1200',
      vin: 'JT2AE09V5R0123456',
      regDate: '17.05.2019'
    })
    expect(fields.owner).toBeUndefined()
  })

  it('fills the policy with the plate and make only, and the licence with a category', () => {
    expect(prefillFromLookup('policy', car, NOW)).toEqual({ plate: 'АХ1151ІВ', brand: 'Toyota', model: 'COROLLA' })
    expect(prefillFromLookup('licence', { ...car, kind: 'АВТОБУС', totalWeight: 12000 }, NOW)).toEqual({
      [catKey('D')]: '11.12.2026'
    })
  })
})

describe('URL params', () => {
  it('parses good values and drops junk one by one', () => {
    expect(parseFunCardsParams(new URLSearchParams('doc=policy&cat=C1&plate=ax1151ib'))).toEqual({
      doc: 'policy',
      cat: 'C1',
      plate: 'АХ1151ІВ'
    })
    expect(parseFunCardsParams(new URLSearchParams('doc=passport&cat=Z&plate=junk&vin=short'))).toEqual({})
    expect(parseFunCardsParams(new URLSearchParams('vin=jt2ae09v5r0123456')).vin).toBe('JT2AE09V5R0123456')
  })
})
