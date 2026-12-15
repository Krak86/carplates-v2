import { describe, expect, it } from 'vitest'

import {
  MH_MAP,
  ObfcmAggregator,
  REQUIRED_COLUMNS,
  cleanModelName,
  fuelCategoryOf,
  modelFor,
  headerIndex,
  parseVehicle,
  powertrainOf,
  resolveMake
} from './obfcm-parse.js'
import type { ObfcmVehicle } from './obfcm-parse.js'

const idx = headerIndex([...REQUIRED_COLUMNS])

type Col = (typeof REQUIRED_COLUMNS)[number]
/** A raw row with the columns the ingest reads; `over` replaces single cells. */
function rowOf(over: Partial<Record<Col, string>> = {}): string[] {
  const base: Record<Col, string> = {
    EEA_year: '2022',
    EEA_Fm: 'M',
    EEA_Ft: 'PETROL',
    EEA_Mh: 'FORD WERKE GMBH',
    EEA_Cn: 'PUMA',
    EEA_Ewltp: '130',
    EEA_Fc: '5.8',
    EEA_Ec: '999',
    EEA_Ep: '92',
    RW_CO2: '156',
    RW_FC: '6.8',
    RW_EC: '',
    RW_eds: '',
    gap_percentage: '20'
  }
  const merged = { ...base, ...over }
  const out: string[] = []
  for (const c of REQUIRED_COLUMNS) out[idx[c]] = merged[c]
  return out
}

const vehicleOf = (over: Partial<Record<Col, string>> = {}): ObfcmVehicle => {
  const r = parseVehicle(rowOf(over), idx)
  if (!('vehicle' in r)) throw new Error(`skipped: ${r.skip}`)
  return r.vehicle
}
const skipOf = (over: Partial<Record<Col, string>> = {}): string => {
  const r = parseVehicle(rowOf(over), idx)
  return 'skip' in r ? r.skip : 'kept'
}

describe('headerIndex', () => {
  it('maps the names in any order', () => {
    const i = headerIndex([...REQUIRED_COLUMNS].reverse())
    expect(i.EEA_year).toBe(REQUIRED_COLUMNS.length - 1)
  })
  it('throws when a needed column is missing', () => {
    expect(() => headerIndex(['EEA_year'])).toThrow(/lacks column/)
  })
})

describe('resolveMake (manufacturer -> brand)', () => {
  it('maps a single-brand manufacturer to its brand', () => {
    expect(resolveMake('FORD WERKE GMBH', 'PUMA')).toBe('Ford')
    expect(resolveMake('AUDI AG', 'A4 AVANT')).toBe('Audi')
    expect(resolveMake('KIA SLOVAKIA', 'CEED/SILBER/UVO/1.0 TGDI')).toBe('Kia')
  })
  it('is case- and space-insensitive on the manufacturer', () => {
    expect(resolveMake(' ford werke gmbh ', 'KUGA')).toBe('Ford')
  })
  it('returns null for a manufacturer that is not mapped', () => {
    expect(resolveMake('RENAULT TRUCKS', 'MASTER')).toBeNull()
    expect(resolveMake('', 'GOLF')).toBeNull()
  })
  it('splits the shared manufacturers by commercial name', () => {
    expect(resolveMake('RENAULT', 'CLIO')).toBe('Renault')
    expect(resolveMake('RENAULT', 'DUSTER')).toBe('Dacia')
    expect(resolveMake('RENAULT', 'ASX')).toBe('Mitsubishi')
    expect(resolveMake('BMW AG', '320D')).toBe('BMW')
    expect(resolveMake('BMW AG', 'COOPER')).toBe('Mini')
    expect(resolveMake('BMW AG', 'COUNTRYMAN COOPER SE ALL4')).toBe('Mini')
    expect(resolveMake('MERCEDES-BENZ AG', 'GLC 300 DE 4MATIC')).toBe('Mercedes-Benz')
    expect(resolveMake('MERCEDES-BENZ AG', 'SMART #1')).toBe('Smart')
    expect(resolveMake('TOYOTA', 'TOYOTA YARIS')).toBe('Toyota')
    expect(resolveMake('TOYOTA', 'LEXUS UX250H')).toBe('Lexus')
    expect(resolveMake('JAGUAR LAND ROVER LIMITED', 'RANGE ROVER EVOQUE')).toBe('Land Rover')
    expect(resolveMake('JAGUAR LAND ROVER LIMITED', 'JAGUAR E-PACE')).toBe('Jaguar')
    expect(resolveMake('JAGUAR LAND ROVER LIMITED', 'F-PACE D200 S AWD AUT.')).toBe('Jaguar')
    expect(resolveMake('SEAT', 'ARONA')).toBe('Seat')
    expect(resolveMake('SEAT', 'FORMENTOR VZ E-HYBRID')).toBe('Cupra')
    expect(resolveMake('SEAT', 'CUPRA LEON SP')).toBe('Cupra')
    expect(resolveMake('VOLVO', 'POLESTAR 1')).toBe('Polestar')
  })
  it('splits Stellantis into Peugeot, Citroen, Opel, DS, Fiat, Jeep and Lancia', () => {
    expect(resolveMake('STELLANTIS AUTO', '308')).toBe('Peugeot')
    expect(resolveMake('STELLANTIS AUTO', '2008 ALLURE PACK PURETECH 130 S&S EAT8')).toBe('Peugeot')
    expect(resolveMake('STELLANTIS AUTO', 'C5 AIRCROSS')).toBe('Citroen')
    expect(resolveMake('STELLANTIS AUTO', 'NUEVO C4 BLUEHDI 110 S&S 6V FEEL PACK')).toBe('Citroen')
    expect(resolveMake('PSA', 'BERLINGO')).toBe('Citroen')
    expect(resolveMake('PSA', 'CORSA')).toBe('Opel')
    expect(resolveMake('PSA', 'DS 7 CROSSBACK')).toBe('DS')
    expect(resolveMake('PSA', 'RIFTER')).toBe('Peugeot')
    expect(resolveMake('AUTOMOBILES PEUGEOT', 'VIVARO ZAFIRA LIFE')).toBe('Opel')
    expect(resolveMake('OPEL AUTOMOBILE', 'CROSSLAND GS-LINE 1.2 GAS MT6 S/S 110CV')).toBe('Opel')
    expect(resolveMake('FIAT GROUP', 'PANDA')).toBe('Fiat')
    expect(resolveMake('FIAT GROUP', 'COMPASS')).toBe('Jeep')
    expect(resolveMake('STELLANTIS EUROPE', 'YPSILON')).toBe('Lancia')
    expect(resolveMake('STELLANTIS EUROPE', 'ABARTH 500')).toBe('Abarth')
    expect(resolveMake('CHRYSLER', 'RENEGADE')).toBe('Jeep')
  })
  it('keeps the map at about 60 manufacturer spellings', () => {
    expect(Object.keys(MH_MAP).length).toBeGreaterThanOrEqual(55)
    expect(Object.keys(MH_MAP).length).toBeLessThanOrEqual(75)
  })
})

describe('cleanModelName', () => {
  it('cuts engine and trim segments', () => {
    expect(cleanModelName('T-CROSS / 1.0 / TSI AUT.')).toBe('T-CROSS')
    expect(cleanModelName('CEED/SILBER/UVO/1.0 TGDI/MT6/1')).toBe('CEED')
    expect(cleanModelName('TUCSON.IX35')).toBe('TUCSON')
    expect(cleanModelName('SX4, SUZUKI SX4')).toBe('SX4')
  })
  it('strips a repeated brand but not a model that merely starts like one', () => {
    expect(cleanModelName('TOYOTA COROLLA')).toBe('COROLLA')
    expect(cleanModelName('MAZDA CX-60')).toBe('CX-60')
    expect(cleanModelName('MG MG RX6 PLUG-IN HYBRID')).toBe('RX6')
    expect(cleanModelName('MAZDA2')).toBe('MAZDA2')
    expect(cleanModelName('NISSAN QASHQAI')).toBe('QASHQAI')
  })
  it('drops the powertrain and marketing tails (the powertrain is its own column)', () => {
    expect(cleanModelName('CAPTUR E-TECH PLUG-IN HYBRID')).toBe('CAPTUR')
    expect(cleanModelName('FORMENTOR VZ E-HYBRID')).toBe('FORMENTOR VZ')
    expect(cleanModelName('COMPASS PHEV')).toBe('COMPASS')
    expect(cleanModelName('3008 ALLURE PACK HYBRID 225 E-EAT8')).toBe('3008')
  })
  it('drops the Spanish "nuevo" noise', () => {
    expect(cleanModelName('NUEVO / C4 / BLUEHDI 110')).toBe('C4')
    expect(cleanModelName('N 3008')).toBe('3008')
    expect(cleanModelName('N208')).toBe('208')
    expect(cleanModelName('GRAND / C4 SPACETOURER')).toBe('GRAND C4 SPACETOURER')
  })
  it('keeps a displacement dot and a "DS 3"-style nameplate', () => {
    expect(cleanModelName('CR-V E:HEV 4WD 2.0 E')).toBe('CR-V E')
    expect(cleanModelName('DS 7 CROSSBACK')).toBe('DS 7 CROSSBACK')
    expect(cleanModelName('')).toBe('')
  })
})

describe('modelFor', () => {
  it('drops the DS prefix only for the DS brand', () => {
    expect(modelFor('DS', 'DS 7 CROSSBACK')).toBe('7 CROSSBACK')
    expect(modelFor('DS', 'DS4')).toBe('4')
    expect(modelFor('Peugeot', '308')).toBe('308')
  })
})

describe('powertrainOf / fuelCategoryOf', () => {
  it('maps EEA_Fm', () => {
    expect(powertrainOf('M')).toBe('ice')
    expect(powertrainOf('H')).toBe('hev')
    expect(powertrainOf('p')).toBe('phev')
    expect(powertrainOf('E')).toBeNull()
    expect(powertrainOf('')).toBeNull()
  })
  it('maps EEA_Ft to the combustion fuel', () => {
    expect(fuelCategoryOf('PETROL')).toBe('petrol')
    expect(fuelCategoryOf('PETROL/ELECTRIC')).toBe('petrol')
    expect(fuelCategoryOf('DIESEL/ELECTRIC')).toBe('diesel')
    expect(fuelCategoryOf('LPG')).toBe('other')
    expect(fuelCategoryOf('ELECTRIC')).toBeNull()
    expect(fuelCategoryOf(undefined)).toBeNull()
  })
})

describe('parseVehicle bounds', () => {
  it('keeps a normal row', () => {
    const v = vehicleOf()
    expect(v).toMatchObject({
      make: 'Ford',
      model: 'PUMA',
      makeKey: 'ford',
      modelKey: 'puma',
      year: 2022,
      fuelCategory: 'petrol',
      powertrain: 'ice',
      rwL100: 6.8,
      rwCo2: 156,
      officialL100: 5.8,
      officialCo2: 130,
      gapPct: 20,
      cc: 999,
      kw: 92
    })
  })
  it('skips an unmapped manufacturer, a missing model, a battery-only car and a bad year', () => {
    expect(skipOf({ EEA_Mh: 'IVECO' })).toBe('unmapped')
    expect(skipOf({ EEA_Cn: '' })).toBe('noModel')
    expect(skipOf({ EEA_Fm: 'E' })).toBe('noFuel')
    expect(skipOf({ EEA_Ft: 'ELECTRIC' })).toBe('noFuel')
    expect(skipOf({ EEA_year: '1999' })).toBe('noYear')
    expect(skipOf({ EEA_year: 'x' })).toBe('noYear')
  })
  it('nulls a gap outside -30..+150 % but keeps the vehicle and its fuel figures', () => {
    for (const gap of ['630', '-31']) {
      const v = vehicleOf({ gap_percentage: gap })
      expect(v.gapPct).toBeNull()
      expect(v.gapOutlier).toBe(true)
      expect(v.rwL100).toBe(6.8)
    }
    expect(vehicleOf({ gap_percentage: '150' })).toMatchObject({ gapPct: 150, gapOutlier: false })
    expect(vehicleOf({ gap_percentage: '-30' })).toMatchObject({ gapPct: -30, gapOutlier: false })
  })
  it('never stores a gap for a plug-in hybrid', () => {
    const v = vehicleOf({ EEA_Fm: 'P', EEA_Ft: 'PETROL/ELECTRIC', gap_percentage: '240' })
    expect(v.gapPct).toBeNull()
    expect(v.gapOutlier).toBe(false)
  })
  it('keeps a vehicle without a gap value, with the gap null', () => {
    expect(vehicleOf({ gap_percentage: '' }).gapPct).toBeNull()
  })
  it('needs a real-world fuel or CO2 reading', () => {
    expect(skipOf({ RW_FC: '', RW_CO2: '' })).toBe('noRealWorld')
    expect(skipOf({ RW_FC: '0', RW_CO2: '0' })).toBe('noRealWorld')
    expect(skipOf({ RW_FC: '99', RW_CO2: '' })).toBe('noRealWorld')
    expect(vehicleOf({ RW_FC: '', RW_CO2: '150' }).rwL100).toBeNull()
  })
  it('nulls a measure that is out of bounds without dropping the vehicle', () => {
    const v = vehicleOf({ EEA_Ec: '90000', EEA_Ep: '0', EEA_Fc: '900', EEA_Ewltp: '5000', RW_EC: '900', RW_eds: '140' })
    expect(v.cc).toBeNull()
    expect(v.kw).toBeNull()
    expect(v.officialL100).toBeNull()
    expect(v.officialCo2).toBeNull()
    expect(v.rwKwh100).toBeNull()
    expect(v.edsPct).toBeNull()
  })
  it('keeps the electric figures for a plug-in hybrid only', () => {
    const v = vehicleOf({ EEA_Fm: 'H', RW_EC: '12', RW_eds: '0' })
    expect(v.rwKwh100).toBeNull()
    expect(v.edsPct).toBeNull()
  })
  it('reads a PHEV with its electric figures', () => {
    const v = vehicleOf({
      EEA_Fm: 'P',
      EEA_Ft: 'PETROL/ELECTRIC',
      RW_EC: '17.5',
      RW_eds: '41',
      EEA_Fc: '1.4',
      EEA_Ewltp: '32'
    })
    expect(v).toMatchObject({ powertrain: 'phev', fuelCategory: 'petrol', rwKwh100: 17.5, edsPct: 41 })
  })
})

describe('ObfcmAggregator', () => {
  const car = (over: Partial<ObfcmVehicle> = {}): ObfcmVehicle => ({
    make: 'Ford',
    model: 'PUMA',
    makeKey: 'ford',
    modelKey: 'puma',
    year: 2022,
    fuelCategory: 'petrol',
    powertrain: 'ice',
    rwL100: 6,
    rwKwh100: null,
    rwCo2: 150,
    officialL100: 5,
    officialCo2: 120,
    gapPct: 20,
    gapOutlier: false,
    edsPct: null,
    cc: 999,
    kw: 92,
    ...over
  })

  it('counts the vehicles whose gap was out of the window', () => {
    const agg = new ObfcmAggregator()
    agg.add(car({ gapPct: null, gapOutlier: true }))
    agg.add(car())
    expect(agg.gapOutliers).toBe(1)
  })

  it('drops groups below 10 vehicles', () => {
    const agg = new ObfcmAggregator()
    for (let i = 0; i < 9; i++) agg.add(car())
    expect(agg.rows()).toHaveLength(0)
    agg.add(car())
    expect(agg.rows()).toHaveLength(1)
  })

  it('computes percentiles and medians', () => {
    const agg = new ObfcmAggregator()
    for (let i = 1; i <= 11; i++) agg.add(car({ rwL100: 4 + i, gapPct: i * 10, kw: 90 + i }))
    const [row] = agg.rows()
    expect(row).toMatchObject({
      n: 11,
      rwL100P25: 7.5,
      rwL100P50: 10,
      rwL100P75: 12.5,
      gapPctP25: 35,
      gapPctP50: 60,
      gapPctP75: 85,
      officialL100P50: 5,
      officialCo2P50: 120,
      rwCo2P50: 150,
      ccMedian: 999,
      kwMedian: 96,
      rwKwh100P50: null,
      edsPctP50: null
    })
  })

  it('groups per year, fuel and powertrain', () => {
    const agg = new ObfcmAggregator()
    for (let i = 0; i < 10; i++) {
      agg.add(car())
      agg.add(car({ year: 2023 }))
      agg.add(car({ fuelCategory: 'diesel' }))
      agg.add(car({ powertrain: 'hev' }))
    }
    expect(agg.rows()).toHaveLength(4)
    expect(agg.vehicles).toBe(40)
  })

  it('leaves a percentile null when fewer than 10 vehicles have that reading', () => {
    const agg = new ObfcmAggregator()
    for (let i = 0; i < 12; i++) agg.add(car({ gapPct: i < 5 ? 10 : null, edsPct: null }))
    const [row] = agg.rows()
    expect(row!.n).toBe(12)
    expect(row!.gapPctP50).toBeNull()
    expect(row!.rwL100P50).toBe(6)
  })

  it('displays the most common spelling and sorts the rows', () => {
    const agg = new ObfcmAggregator()
    for (let i = 0; i < 8; i++) agg.add(car({ model: 'PUMA' }))
    for (let i = 0; i < 4; i++) agg.add(car({ model: 'Puma' }))
    for (let i = 0; i < 10; i++) agg.add(car({ makeKey: 'audi', make: 'Audi', modelKey: 'q3', model: 'Q3' }))
    const rows = agg.rows()
    expect(rows.map(r => r.makeKey)).toEqual(['audi', 'ford'])
    expect(rows[1]!.model).toBe('PUMA')
  })
})
