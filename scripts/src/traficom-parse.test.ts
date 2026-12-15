import { describe, expect, it } from 'vitest'

import {
  FiAggregator,
  REQUIRED_COLUMNS,
  firstUseYear,
  fuelOf,
  headerIndex,
  makeText,
  num,
  odometerKm,
  parseCar,
  quantile,
  sourceDateFromName,
  stripMakeToken
} from './traficom-parse.js'

const MAX_YEAR = 2027
const idx = headerIndex([...REQUIRED_COLUMNS])

/** A raw row with the columns the ingest reads; `over` replaces single cells. */
function rowOf(over: Partial<Record<(typeof REQUIRED_COLUMNS)[number], string>> = {}): string[] {
  const base: Record<(typeof REQUIRED_COLUMNS)[number], string> = {
    ajoneuvoluokka: 'M1',
    ensirekisterointipvm: '17.03.2006',
    kayttoonottopvm: '20060317',
    vari: '8',
    korityyppi: 'AC',
    istumapaikkojenLkm: '5',
    omamassa: '1270',
    ajonKokPituus: '4410',
    ajonLeveys: '1710',
    ajonKorkeus: '1500',
    kayttovoima: '01',
    iskutilavuus: '1590',
    suurinNettoteho: '81',
    sahkohybridi: '',
    sahkohybridinluokka: '',
    merkkiSelvakielinen: 'Toyota',
    vaihteisto: '1',
    kaupallinenNimi: 'COROLLA',
    NEDC_Co2: '172',
    WLTP_Co2: '',
    matkamittarilukema: '165253'
  }
  const merged = { ...base, ...over }
  return REQUIRED_COLUMNS.map(c => merged[c])
}

describe('num / odometerKm', () => {
  it('reads decimals with a comma or a point and rejects text', () => {
    expect(num('12,5')).toBe(12.5)
    expect(num(' 7 ')).toBe(7)
    expect(num('')).toBeNull()
    expect(num('abc')).toBeNull()
  })

  it('keeps 0 < km <= 1,000,000 and drops the rest', () => {
    expect(odometerKm('165253')).toBe(165_253)
    expect(odometerKm('1000000')).toBe(1_000_000)
    expect(odometerKm('1000001')).toBeNull()
    expect(odometerKm('1280000000')).toBeNull()
    expect(odometerKm('0')).toBeNull()
    expect(odometerKm('-5')).toBeNull()
    expect(odometerKm('')).toBeNull()
  })
})

describe('makeText / stripMakeToken', () => {
  it('takes the text before the first comma', () => {
    expect(makeText('Volkswagen, VW')).toBe('Volkswagen')
    expect(makeText('  Land   Rover ')).toBe('Land Rover')
  })

  it('strips a leading make token, in any case', () => {
    expect(stripMakeToken('NISSAN QASHQAI', 'Nissan')).toBe('QASHQAI')
    expect(stripMakeToken('Toyota Corolla', 'Toyota')).toBe('Corolla')
    expect(stripMakeToken('VW GOLF', 'Volkswagen, VW')).toBe('GOLF')
    expect(stripMakeToken('MERCEDES-BENZ E 200', 'Mercedes-Benz')).toBe('E 200')
  })

  it('leaves names that only start with the same letters', () => {
    expect(stripMakeToken('TOYOTAS', 'Toyota')).toBe('TOYOTAS')
    expect(stripMakeToken('COROLLA', 'Toyota')).toBe('COROLLA')
  })

  it('keeps a short make that is part of the nameplate ("DS 3")', () => {
    expect(stripMakeToken('DS 3', 'DS')).toBe('DS 3')
    expect(stripMakeToken('DS 3 CROSSBACK', 'DS')).toBe('3 CROSSBACK')
  })
})

describe('firstUseYear', () => {
  it('reads the year of kayttoonottopvm even with a zero month and day', () => {
    expect(firstUseYear('20060000', '17.03.2006', MAX_YEAR)).toBe(2006)
  })

  it('falls back to the first registration (dd.mm.yyyy)', () => {
    expect(firstUseYear('', '02.10.2003', MAX_YEAR)).toBe(2003)
  })

  it('rejects impossible years', () => {
    expect(firstUseYear('19000101', '', MAX_YEAR)).toBeNull()
    expect(firstUseYear('20990101', '', MAX_YEAR)).toBeNull()
    expect(firstUseYear('', '', MAX_YEAR)).toBeNull()
  })
})

describe('fuelOf', () => {
  it('maps the use-of-power codes', () => {
    expect(fuelOf('01', '', '')).toBe('petrol')
    expect(fuelOf('02', 'false', '')).toBe('diesel')
    expect(fuelOf('04', '', '')).toBe('electric')
    expect(fuelOf('38', '', '')).toBe('gas')
    expect(fuelOf('05', '', '')).toBe('hydrogen')
    expect(fuelOf('99', '', '')).toBe('other')
  })

  it('reads plug-in as class 01 and the other hybrids as hev', () => {
    expect(fuelOf('01', 'true', '01')).toBe('phev')
    expect(fuelOf('02', 'true', '01')).toBe('phev')
    expect(fuelOf('01', 'true', '02')).toBe('hev')
    expect(fuelOf('01', 'true', '')).toBe('hev')
  })
})

describe('parseCar', () => {
  it('cleans a passenger car row', () => {
    const car = parseCar(rowOf(), idx, MAX_YEAR)
    expect(car).toMatchObject({
      make: 'Toyota',
      model: 'COROLLA',
      makeKey: 'toyota',
      modelKey: 'corolla',
      year: 2006,
      fuel: 'petrol',
      km: 165_253,
      kw: 81,
      cc: 1590,
      massKg: 1270,
      lengthCm: 441,
      co2: 172,
      colour: '8',
      body: 'AC',
      gearbox: '1'
    })
  })

  it('prefers WLTP CO2 over NEDC', () => {
    expect(parseCar(rowOf({ WLTP_Co2: '131' }), idx, MAX_YEAR)?.co2).toBe(131)
  })

  it('skips other vehicle classes, rows without a trade name and impossible years', () => {
    expect(parseCar(rowOf({ ajoneuvoluokka: 'N1' }), idx, MAX_YEAR)).toBeNull()
    expect(parseCar(rowOf({ ajoneuvoluokka: 'O1' }), idx, MAX_YEAR)).toBeNull()
    expect(parseCar(rowOf({ kaupallinenNimi: '' }), idx, MAX_YEAR)).toBeNull()
    expect(parseCar(rowOf({ kayttoonottopvm: '', ensirekisterointipvm: '' }), idx, MAX_YEAR)).toBeNull()
    expect(parseCar(rowOf({ ajoneuvoluokka: 'M1G' }), idx, MAX_YEAR)).not.toBeNull()
  })

  it('nulls implausible measures instead of keeping them', () => {
    const car = parseCar(
      rowOf({ iskutilavuus: '9', suurinNettoteho: '0', omamassa: '12', matkamittarilukema: '1280000000' }),
      idx,
      MAX_YEAR
    )
    expect(car).toMatchObject({ cc: null, kw: null, massKg: null, km: null })
  })
})

describe('headerIndex', () => {
  it('throws when a needed column is missing', () => {
    expect(() => headerIndex(['ajoneuvoluokka'])).toThrow(/lacks column/)
  })

  it('does not depend on the column order', () => {
    const reversed = headerIndex([...REQUIRED_COLUMNS].reverse())
    expect(reversed.ajoneuvoluokka).toBe(REQUIRED_COLUMNS.length - 1)
  })
})

describe('quantile', () => {
  it('interpolates between ranks', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5)
    expect(quantile([10, 20, 30], 0.25)).toBe(15)
    expect(quantile([], 0.5)).toBeNull()
  })
})

describe('FiAggregator', () => {
  const car = (over: Partial<Parameters<FiAggregator['add']>[0]> = {}): Parameters<FiAggregator['add']>[0] => ({
    ...parseCar(rowOf(), idx, MAX_YEAR)!,
    ...over
  })

  it('drops groups under 3 cars', () => {
    const agg = new FiAggregator()
    agg.add(car())
    agg.add(car())
    expect(agg.rows('2026-09-30')).toHaveLength(0)
    agg.add(car())
    expect(agg.rows('2026-09-30')).toHaveLength(1)
  })

  it('stores odometer percentiles only from 30 readings', () => {
    const few = new FiAggregator()
    for (let i = 0; i < 29; i++) few.add(car({ km: 100_000 + i }))
    expect(few.rows('2026-09-30')[0]).toMatchObject({ n: 29, kmN: 29, kmP25: null, kmP50: null, kmP75: null })

    const enough = new FiAggregator()
    for (let i = 0; i < 100; i++) enough.add(car({ km: (i + 1) * 1000 }))
    expect(enough.rows('2026-09-30')[0]).toMatchObject({
      n: 100,
      kmN: 100,
      kmP25: 25_750,
      kmP50: 50_500,
      kmP75: 75_250
    })
  })

  it('counts a car without an odometer in n but not in km_n', () => {
    const agg = new FiAggregator()
    for (let i = 0; i < 4; i++) agg.add(car({ km: i === 0 ? null : 50_000 }))
    expect(agg.rows('2026-09-30')[0]).toMatchObject({ n: 4, kmN: 3 })
  })

  it('splits by first-use year and fuel, and shares one display spelling per model', () => {
    const agg = new FiAggregator()
    for (let i = 0; i < 3; i++) agg.add(car({ year: 2010 }))
    for (let i = 0; i < 3; i++) agg.add(car({ year: 2010, fuel: 'diesel' }))
    for (let i = 0; i < 3; i++) agg.add(car({ year: 2011, model: 'Corolla' }))
    const rows = agg.rows('2026-09-30')
    expect(rows.map(r => [r.firstUseYear, r.fuel])).toEqual([
      [2010, 'diesel'],
      [2010, 'petrol'],
      [2011, 'petrol']
    ])
    // 6 x "COROLLA" beats 3 x "Corolla" for the display name of the whole model.
    expect(new Set(rows.map(r => r.model))).toEqual(new Set(['COROLLA']))
  })

  it('writes median specs and the share tallies largest first', () => {
    const agg = new FiAggregator()
    agg.add(car({ kw: 80, colour: '8', body: 'AC', gearbox: '1' }))
    agg.add(car({ kw: 90, colour: '8', body: 'AC', gearbox: '2' }))
    agg.add(car({ kw: 100, colour: '9', body: 'AA', gearbox: null }))
    expect(agg.rows('2026-09-30')[0]).toMatchObject({
      powerKwMedian: 90,
      powerKwN: 3,
      colours: [
        ['8', 2],
        ['9', 1]
      ],
      coloursN: 3,
      bodyTypes: [
        ['AC', 2],
        ['AA', 1]
      ],
      gearboxes: [
        ['1', 1],
        ['2', 1]
      ],
      gearboxesN: 2,
      sourceDate: '2026-09-30'
    })
  })
})

describe('sourceDateFromName', () => {
  it('reads dd_mm_yyyy from the file name', () => {
    expect(sourceDateFromName('tieliikenteen_avoindata_30_09_2026.csv')).toBe('2026-09-30')
    expect(sourceDateFromName('x.csv')).toBeNull()
  })
})
