import { isUaPlate } from '@carplates/shared'
import { describe, expect, it } from 'vitest'

import {
  applyBackground,
  adjustPixels,
  applyPhotoAdjust,
  autoLevels,
  categoryForVehicle,
  centreCrop,
  faceCrop,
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
  suggestAdjust,
  setBilingual,
  toggleCategory,
  translitLatToUa,
  translitUa
} from './helpers'
import { DEFAULT_PHOTO_ADJUST, DEFAULT_STYLE, DOC_KINDS } from './types'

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

describe('photo pipeline', () => {
  const pixels = (...rgb: number[][]): { data: Uint8ClampedArray } => ({
    data: new Uint8ClampedArray(rgb.flatMap(([r, g, b]) => [r ?? 0, g ?? 0, b ?? 0, 255]))
  })

  it('stretches a dull image to the full range, per channel', () => {
    const image = pixels([60, 100, 10], [120, 150, 20], [180, 200, 30], [100, 100, 100])
    autoLevels(image, 0)
    const [r, g, b] = [0, 1, 2].map(c => [0, 4, 8, 12].map(i => image.data[i + c]))
    expect(r?.[0]).toBe(0)
    expect(r?.[2]).toBe(255)
    expect(g?.[0]).toBe(0)
    expect(g?.[2]).toBe(255)
    // Blue spans 10-100, so its bright end is the 100 sample.
    expect(b?.[0]).toBe(0)
    expect(b?.[3]).toBe(255)
    expect(image.data[3]).toBe(255)
  })

  it('leaves a flat image alone', () => {
    const image = pixels([90, 90, 90], [92, 92, 92])
    autoLevels(image, 0)
    expect(Array.from(image.data)).toEqual([90, 90, 90, 255, 92, 92, 92, 255])
  })

  it('brightens, raises contrast and converts to gray', () => {
    const bright = pixels([100, 100, 100])
    adjustPixels(bright, 50, 0, false)
    expect(bright.data[0]).toBe(228)
    const contrasty = pixels([100, 100, 100], [160, 160, 160])
    adjustPixels(contrasty, 0, 50, false)
    expect(contrasty.data[0]).toBeLessThan(100)
    expect(contrasty.data[4]).toBeGreaterThan(160)
    const gray = pixels([255, 0, 0])
    adjustPixels(gray, 0, 0, true)
    expect(gray.data[0]).toBe(gray.data[1])
    expect(gray.data[1]).toBe(gray.data[2])
    expect(gray.data[0]).toBe(76)
    expect(gray.data[3]).toBe(255)
  })

  it('applyPhotoAdjust skips every pass at the defaults', () => {
    const image = pixels([10, 20, 30], [200, 210, 220])
    applyPhotoAdjust(image, { ...DEFAULT_PHOTO_ADJUST, autoLevels: false }, false)
    expect(Array.from(image.data)).toEqual([10, 20, 30, 255, 200, 210, 220, 255])
  })

  it('centre crop is the biggest 3:4 rectangle', () => {
    expect(centreCrop(1000, 1000)).toEqual({ x: 125, y: 0, width: 750, height: 1000 })
    expect(centreCrop(300, 800)).toEqual({ x: 0, y: 200, width: 300, height: 400 })
  })

  it('face crop is 3:4, around the face and inside the image', () => {
    const crop = faceCrop({ x: 400, y: 300, width: 200, height: 220 }, 1000, 1000)
    expect(crop.width / crop.height).toBeCloseTo(0.75, 1)
    expect(crop.x).toBeLessThanOrEqual(400)
    expect(crop.x + crop.width).toBeGreaterThanOrEqual(600)
    const corner = faceCrop({ x: 0, y: 0, width: 500, height: 500 }, 600, 600)
    expect(corner.x).toBeGreaterThanOrEqual(0)
    expect(corner.y).toBeGreaterThanOrEqual(0)
    expect(corner.x + corner.width).toBeLessThanOrEqual(600)
    expect(corner.y + corner.height).toBeLessThanOrEqual(600)
  })
})

/** A 40x40 frame of one colour, with an optional block of another in the middle (where a face is judged). */
function frame(back: number[], middle = back): { data: Uint8ClampedArray; width: number; height: number } {
  const data = new Uint8ClampedArray(40 * 40 * 4)
  for (let p = 0; p < 40 * 40; p++) {
    const inside = p % 40 >= 10 && p % 40 < 30 && Math.floor(p / 40) >= 8 && Math.floor(p / 40) < 28
    data.set([...(inside ? middle : back), 255], p * 4)
  }
  return { data, width: 40, height: 40 }
}

describe('suggestAdjust', () => {
  it('brightens a face only when the whole frame is dark', () => {
    expect(suggestAdjust(frame([40, 40, 40], [30, 30, 30]), null).brightness).toBeGreaterThan(0)
    // The same dark face tone in a frame with full highlights is a skin tone, not underexposure.
    expect(suggestAdjust(frame([240, 240, 240], [70, 45, 35]), null).brightness).toBe(0)
  })

  it('does not warm the face to fight a blue background, but removes a cast from greys', () => {
    expect(suggestAdjust(frame([20, 60, 140], [190, 150, 130]), null).warmth).toBe(0)
    expect(suggestAdjust(frame([110, 120, 135]), null).warmth).toBeGreaterThan(0)
  })

  it('leaves a flat grey frame and black-and-white colour alone', () => {
    expect(suggestAdjust(frame([128, 128, 128]), null)).toEqual({
      autoLevels: false,
      brightness: 0,
      contrast: 0,
      warmth: 0,
      saturation: 0
    })
  })

  it('warmth shifts red against blue and saturation -100 is grey', () => {
    const warm = { data: new Uint8ClampedArray([100, 100, 100, 255]) }
    adjustPixels(warm, 0, 0, false, 100, 0)
    expect(Array.from(warm.data)).toEqual([120, 100, 80, 255])
    const grey = { data: new Uint8ClampedArray([200, 50, 50, 255]) }
    adjustPixels(grey, 0, 0, false, 0, -100)
    expect(new Set(grey.data.slice(0, 3)).size).toBe(1)
  })
})

describe('applyBackground', () => {
  const pixels = () => ({ data: new Uint8ClampedArray([10, 20, 30, 255, 10, 20, 30, 255, 10, 20, 30, 255]) })

  it('replaces, blends and keeps by alpha', () => {
    const image = pixels()
    applyBackground(image, [0, 128, 255], [200, 220, 240], false)
    expect([...image.data]).toEqual([200, 220, 240, 255, 105, 120, 135, 255, 10, 20, 30, 255])
  })

  it('turns the colour grey on a grayscale card', () => {
    const image = pixels()
    applyBackground(image, [0], [172, 204, 240], true)
    expect(image.data[0]).toBe(image.data[1])
    expect(image.data[1]).toBe(image.data[2])
  })
})
