import { describe, expect, it } from 'vitest'

import {
  isShortSeriesPlate,
  classifyQuery,
  denormalizePlate,
  isVin,
  normalizePlate,
  repairOcrPlate,
  isUaPlate,
  isLegacyUaPlate,
  isSovietPlate,
  findPlateOrVin
} from './plate.js'

describe('normalizePlate', () => {
  it('maps each Latin homoglyph to its Cyrillic twin', () => {
    expect(normalizePlate('ABCEHIKMOPTX')).toBe('АВСЕНІКМОРТХ')
  })

  it('converts a Latin-typed plate to the canonical Cyrillic key', () => {
    expect(normalizePlate('BE7116AA')).toBe('ВЕ7116АА')
    expect(normalizePlate('AA1234BC')).toBe('АА1234ВС')
  })

  it('strips spaces and slashes and uppercases', () => {
    expect(normalizePlate('  be 7116 aa ')).toBe('ВЕ7116АА')
    expect(normalizePlate('be/7116/aa')).toBe('ВЕ7116АА')
  })

  it('strips invisible format characters left by copy-paste (zero-width space, direction mark, soft hyphen)', () => {
    expect(normalizePlate('BE\u200B7116\u200FAA')).toBe('ВЕ7116АА')
    expect(normalizePlate('\u00ADBE7116AA\u2060')).toBe('ВЕ7116АА')
  })

  it('leaves an already-Cyrillic plate untouched', () => {
    expect(normalizePlate('ВЕ7116АА')).toBe('ВЕ7116АА')
  })

  it('is idempotent', () => {
    const once = normalizePlate('be 7116 aa')
    expect(normalizePlate(once)).toBe(once)
  })
})

describe('denormalizePlate', () => {
  it('is the inverse for the homoglyph set', () => {
    expect(denormalizePlate('ВЕ7116АА')).toBe('BE7116AA')
    expect(denormalizePlate(normalizePlate('BE7116AA'))).toBe('BE7116AA')
  })
})

describe('isVin', () => {
  it('accepts a 17-char VIN of the ISO 3779 alphabet', () => {
    expect(isVin('3VWD17AJ9GM299880')).toBe(true)
    expect(isVin('KNAD6814BK6246077')).toBe(true)
    expect(isVin(' 3vwd17aj9gm299880 ')).toBe(true)
  })

  it('rejects non-VIN input', () => {
    expect(isVin('ВЕ7116АА')).toBe(false)
    expect(isVin('')).toBe(false)
    expect(isVin('3VWD17AJ9GM29988')).toBe(false) // 16
    expect(isVin('IOQIOQIOQIOQIOQIO')).toBe(false) // 17 but I/O/Q not allowed
  })
})

describe('classifyQuery', () => {
  it('routes 17-char alnum to vin, everything else to plate', () => {
    expect(classifyQuery('3VWD17AJ9GM299880')).toBe('vin')
    expect(classifyQuery('BE7116AA')).toBe('plate')
  })
})

describe('repairOcrPlate', () => {
  it('repairs 1→I only in the outer letter blocks', () => {
    expect(repairOcrPlate('ВН01791С')).toBe('ВН0179IС')
    expect(repairOcrPlate('B13030B1')).toBe('BI3030BI')
  })

  it('is idempotent', () => {
    expect(repairOcrPlate('ВН0179IС')).toBe('ВН0179IС')
  })

  it('leaves a non-8-char read untouched', () => {
    expect(repairOcrPlate('AB123CD')).toBe('AB123CD')
  })

  it('composes with normalizePlate into the canonical key', () => {
    expect(normalizePlate(repairOcrPlate('BH01791C'))).toBe('ВН0179ІС')
  })
})
describe('isUaPlate', () => {
  it('accepts a full standard plate in either script', () => {
    expect(isUaPlate('BE7116AA')).toBe(true)
    expect(isUaPlate('ВЕ 7116 АА')).toBe(true)
  })

  it('accepts the extra Latin letters (electric-car series) and the legacy digit-first shape', () => {
    for (const v of ['BC1554ZA', 'AA2762YA', 'DI0001JA', '50ВТ2782', '11AA1234']) expect(isUaPlate(v)).toBe(true)
  })

  it('rejects partial, foreign and non-plate text', () => {
    for (const v of ['BC15', '2SR4491', 'HOTEL', 'BE7116A', 'B8T81', '']) expect(isUaPlate(v)).toBe(false)
  })
})

describe('repairOcrPlate by slot', () => {
  it('repairs the standard shape, including Z read as 2', () => {
    expect(repairOcrPlate('BC15542A')).toBe('BC1554ZA')
    expect(repairOcrPlate('8E0O44B8')).toBe('BE0044BB')
  })

  it('detects the legacy digit-first shape and repairs its letters', () => {
    expect(repairOcrPlate('50BT2782')).toBe('50BT2782')
    expect(repairOcrPlate('5OBT27B2')).toBe('50BT2782')
    expect(repairOcrPlate('11A12345')).toBe('11AI2345')
  })
})

describe('stacked two-row plates', () => {
  it('accepts 4 letters + 4 digits', () => {
    expect(isUaPlate('KAEO3881')).toBe(true)
    expect(isUaPlate('BIAC5142')).toBe(true)
  })

  it('repairs by slot, then reorders to the registry shape (top-row letters go around the digits)', () => {
    expect(repairOcrPlate('KAE03881')).toBe('KA3881EO')
    expect(repairOcrPlate('BIAC5I42')).toBe('BI5142AC')
    expect(repairOcrPlate('AIPA8901')).toBe('AI8901PA')
  })

  it('keeps the common shape on a tie', () => {
    expect(repairOcrPlate('BC15542A')).toBe('BC1554ZA')
  })
})

describe('isLegacyUaPlate', () => {
  it('flags only the digits-first shape', () => {
    expect(isLegacyUaPlate('50ВТ2782')).toBe(true)
    expect(isLegacyUaPlate('BE7116AA')).toBe(false)
  })
})

describe('isSovietPlate', () => {
  it('matches the Soviet-era shapes in any script', () => {
    expect(isSovietPlate('24320 ВА')).toBe(true)
    expect(isSovietPlate('808-06 AB')).toBe(true)
    expect(isSovietPlate('п 8388 дп')).toBe(true)
    expect(isSovietPlate('1234КИА')).toBe(true)
  })

  it('does not match the current shapes or junk', () => {
    expect(isSovietPlate('КА1234ВС')).toBe(false)
    expect(isSovietPlate('11АА1234')).toBe(false)
    expect(isSovietPlate('1234')).toBe(false)
  })
})

describe('isShortSeriesPlate', () => {
  it('matches a short letters + digits series, in Latin or Cyrillic', () => {
    expect(isShortSeriesPlate('AX22925')).toBe(true)
    expect(isShortSeriesPlate('АХ22925')).toBe(true)
  })

  it('leaves full UA, Soviet and junk shapes to their own checks', () => {
    expect(isShortSeriesPlate('AA1234BB')).toBe(false)
    expect(isShortSeriesPlate('24320ВА')).toBe(false)
    expect(isShortSeriesPlate('hello')).toBe(false)
    expect(isShortSeriesPlate('12345')).toBe(false)
  })
})

describe('findPlateOrVin', () => {
  it.each([
    ['Що за авто ве7116аа?', 'ВЕ7116АА'],
    ['Who owns BE 7116 AA', 'ВЕ7116АА'],
    ['номер 11-АА-1234, перевірте', '11АА1234']
  ])('finds the plate in "%s"', (question, value) => {
    expect(findPlateOrVin(question)).toEqual({ kind: 'plate', value })
  })

  it('finds a VIN', () => {
    expect(findPlateOrVin('check wvwzzz1jzxw000001 please')).toEqual({ kind: 'vin', value: 'WVWZZZ1JZXW000001' })
  })

  it.each([
    'топ 10 на 2019 рік',
    'який пробіг у 2000 км?',
    'Ford Focus 2019 fuel consumption',
    'how do I keep my plate',
    'internationalising'
  ])('finds nothing in "%s"', question => {
    expect(findPlateOrVin(question)).toBeNull()
  })
})

// Gaps found by mutation testing (`pnpm test:mutation`).
describe('repairOcrPlate look-alikes', () => {
  it.each([
    ['ВНО234АА', 'ВН0234АА'],
    ['ВНІ234АА', 'ВН1234АА'],
    ['ВНВ234АА', 'ВН8234АА'],
    ['BCZ345AA', 'BC2345AA'],
    ['BCS345AA', 'BC5345AA'],
    ['5C1234AA', 'SC1234AA']
  ])('repairs %s by slot', (read, plate) => {
    expect(repairOcrPlate(read)).toBe(plate)
  })

  it('counts 9 as a digit when picking the shape', () => {
    expect(repairOcrPlate('KAE09999')).toBe('KA9999EO')
  })

  it('does not repair a 7-char read (Soviet length)', () => {
    expect(repairOcrPlate('2432OBA')).toBe('2432OBA')
  })
})

describe('plate shapes match the whole string', () => {
  it.each(['X11AA1234', '11AA12345', 'BE7116AAX', 'KAEO38811'])('%s is not a UA plate', value => {
    expect(isUaPlate(value)).toBe(false)
  })

  it.each(['24320ВАКМ', 'П8388ДПК'])('%s is not a Soviet plate', value => {
    expect(isSovietPlate(value)).toBe(false)
  })

  it.each(['1AX22925', 'AX22925ABCE'])('%s is not a short series', value => {
    expect(isShortSeriesPlate(value)).toBe(false)
  })

  it('allows letters after the digits in a short series', () => {
    expect(isShortSeriesPlate('AX229AB')).toBe(true)
  })
})

describe('findPlateOrVin false positives', () => {
  it.each([
    'ABCDEFGHJKLMNPRST', // 17 VIN letters, no digit: a word, not a VIN
    'ABCDEFGHI12345678', // I is not in the VIN alphabet
    'WVWZZZ1JZXW0000012', // 18 chars
    'BE7116AAX', // a plate shape running into more letters
    'ЖЖ1234ЖЖ' // right shape, letters that no plate carries
  ])('finds nothing in "%s"', text => {
    expect(findPlateOrVin(text)).toBeNull()
  })
})
