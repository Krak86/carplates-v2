import { describe, it, expect } from 'vitest'

import {
  UPFITTERS,
  UPFITTER_EVIDENCES,
  UPFITTER_IDS,
  UPFITTER_MODELS,
  specIdentity,
  upfitterBase
} from './upfitters.js'

describe('upfitterBase', () => {
  it('maps the KA8072HH code to the Hyundai i30', () => {
    const hit = upfitterBase('СКС', 'HI30-ПС')
    expect(hit?.base).toEqual({ brand: 'HYUNDAI', model: 'I30' })
    expect(hit?.code).toBe('HI30')
    expect(hit?.upfitter.id).toBe('sks')
    expect(upfitterBase('СКС', 'HI30-86ХП')?.base.model).toBe('I30')
  })

  it('reads the head before a dash, underscore or glued suffix', () => {
    for (const model of ['RDS-02РП', 'RDS_ПС', 'RDS-ПС', 'rds-пс']) {
      expect(upfitterBase('СКС', model)?.base).toEqual({ brand: 'RENAULT', model: 'DUSTER' })
    }
    expect(upfitterBase('СКС', 'ML200ПС')?.base.model).toBe('L200')
    expect(upfitterBase('СКС', 'TAC-26ТП')?.base.model).toBe('COROLLA')
  })

  it('maps the cc-checked Toyota, Peugeot and Dacia-family codes', () => {
    expect(upfitterBase('СКС', 'TR4-ПС')?.base).toEqual({ brand: 'TOYOTA', model: 'RAV4' })
    expect(upfitterBase('СКС', 'TPR-ПС')?.base).toEqual({ brand: 'TOYOTA', model: 'LAND CRUISER PRADO' })
    expect(upfitterBase('СКС', 'TLC78-ЛБ')?.base).toEqual({ brand: 'TOYOTA', model: 'LAND CRUISER' })
    expect(upfitterBase('СКС', 'PG301-ПС')?.base).toEqual({ brand: 'PEUGEOT', model: '301' })
    expect(upfitterBase('СКС', 'RLN-ПС')?.base).toEqual({ brand: 'RENAULT', model: 'LOGAN' })
    expect(upfitterBase('СКС', 'RSD-ПС')?.base).toEqual({ brand: 'RENAULT', model: 'SANDERO' })
  })

  it('folds Cyrillic look-alikes in the code', () => {
    expect(upfitterBase('СКС', 'ТАС-ПС')?.base.model).toBe('COROLLA')
    expect(upfitterBase('СКС', 'ТАС-ПС')?.code).toBe('TAC')
    expect(upfitterBase('СКС', 'М4371-02УК')).toBeNull()
  })

  it('reads the code from the brand when it sits there', () => {
    expect(upfitterBase('СКС  MOU-04MП', 'MOU-04MП')?.base.model).toBe('OUTLANDER')
    expect(upfitterBase('СКС  MOU-04MП', '')?.base.model).toBe('OUTLANDER')
  })

  it('covers a family by prefix, longest first, and keeps exact keys exact', () => {
    expect(upfitterBase('СКС', 'MNTGL10.190-02УК')?.base).toEqual({ brand: 'MAN', model: 'TGL' })
    expect(upfitterBase('СКС', 'MNTGM13.320-01БП')?.base.model).toBe('TGM')
    expect(upfitterBase('СКС', 'INPR75-17АБ')?.base.model).toBe('NPR75')
    expect(upfitterBase('СКС', 'RML3H1-01БП')?.base.model).toBe('MASTER')
    expect(upfitterBase('СКС', 'FT-М2')?.base.model).toBe('TRANSIT')
    expect(upfitterBase('СКС', 'FT5')?.base.model).toBe('TRANSIT')
    // FTP is the Fiat Tipo, FTFED is not mapped: neither falls into FT.
    expect(upfitterBase('СКС', 'FTP-ПС')?.base).toEqual({ brand: 'FIAT', model: 'TIPO' })
    expect(upfitterBase('СКС', 'FTFED-01БП')).toBeNull()
  })

  it('maps АП codes under their own upfitter', () => {
    const hit = upfitterBase('АП', 'РДСАП')
    expect(hit?.upfitter.id).toBe('ap')
    expect(hit?.base.model).toBe('DUSTER')
    expect(upfitterBase('АП', 'САП-Е1')).toBeNull()
    expect(upfitterBase('СКС', 'РДСАП')).toBeNull()
  })

  it('returns null for another brand, an unknown code or empty input', () => {
    expect(upfitterBase('HYUNDAI', 'I30')).toBeNull()
    expect(upfitterBase('СКС', 'ZZZ-ПС')).toBeNull()
    expect(upfitterBase('СКС', '')).toBeNull()
    expect(upfitterBase(null, 'HI30-ПС')).toBeNull()
    expect(upfitterBase('СКСТЕСТ', 'HI30-ПС')).toBeNull()
  })

  it('has one row per upfitter code', () => {
    const keys = UPFITTER_MODELS.map(m => `${m.upfitter}|${m.code}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('UPFITTER_MODELS table integrity', () => {
  const brandOf = (id: string) => UPFITTERS.find(u => u.id === id)!.brandTokens[0]!

  it('resolves every row from its own code, under its own upfitter', () => {
    for (const m of UPFITTER_MODELS) {
      const hit = upfitterBase(brandOf(m.upfitter), `${m.code}-ПС`)
      expect(hit?.base, m.code).toEqual(m.base)
      expect(hit?.upfitter.id, m.code).toBe(m.upfitter)
      expect(hit?.evidence, m.code).toBe(m.evidence)
    }
  })

  it('reads the code from the brand text for every row', () => {
    for (const m of UPFITTER_MODELS) {
      expect(upfitterBase(`${brandOf(m.upfitter)}  ${m.code}-04МП`, '')?.base, m.code).toEqual(m.base)
    }
  })

  it('never lets a prefix row swallow a longer exact code', () => {
    for (const m of UPFITTER_MODELS) {
      const hit = upfitterBase(brandOf(m.upfitter), m.code)
      expect(hit?.base, m.code).toEqual(m.base)
    }
  })

  it('keeps registry spelling: base brand and model are upper case, trimmed and non-empty', () => {
    for (const m of UPFITTER_MODELS) {
      for (const text of [m.base.brand, m.base.model]) {
        expect(text, m.code).toBe(text.trim().toUpperCase())
        expect(text.length, m.code).toBeGreaterThan(0)
      }
    }
  })

  it('uses only known evidence kinds and upfitter ids', () => {
    for (const m of UPFITTER_MODELS) {
      expect(UPFITTER_EVIDENCES).toContain(m.evidence)
      expect(UPFITTER_IDS).toContain(m.upfitter)
    }
  })

  it('gives each upfitter a unique brand token and VIN WMI', () => {
    const tokens = UPFITTERS.flatMap(u => u.brandTokens)
    expect(new Set(tokens).size).toBe(tokens.length)
    expect(new Set(UPFITTERS.map(u => u.vinWmi)).size).toBe(UPFITTERS.length)
    for (const u of UPFITTERS) expect(u.vinWmi).toMatch(/^Y69[A-Z0-9]{3}$/)
  })
})

describe('upfitterBase edge input', () => {
  it('ignores case, extra spaces and a missing model', () => {
    expect(upfitterBase('  скс ', ' hi30-пс ')?.base.model).toBe('I30')
    expect(upfitterBase('СКС', null)).toBeNull()
    expect(upfitterBase('СКС', undefined)).toBeNull()
    expect(upfitterBase('', 'HI30-ПС')).toBeNull()
  })

  it('does not match a code that merely contains a mapped one', () => {
    expect(upfitterBase('СКС', 'XHI30-ПС')).toBeNull()
    expect(upfitterBase('СКС', '-HI30')).toBeNull()
  })
})

describe('specIdentity', () => {
  it('gives the base car for a mapped code and the raw pair otherwise', () => {
    expect(specIdentity('СКС', 'HI30-ПС')).toEqual({ brand: 'HYUNDAI', model: 'I30' })
    expect(specIdentity('TOYOTA', 'CAMRY')).toEqual({ brand: 'TOYOTA', model: 'CAMRY' })
    expect(specIdentity('СКС', 'ZZZ-ПС')).toEqual({ brand: 'СКС', model: 'ZZZ-ПС' })
  })
})
