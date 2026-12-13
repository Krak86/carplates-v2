import { describe, expect, it } from 'vitest'

import { OwnershipAccumulator, quantile, vehicleTenures } from './ownership-fold.js'

const op = (dReg: string, operName: string, makeYear: number | null = 2010) => ({
  dReg,
  operName,
  operCode: null,
  makeYear
})

describe('vehicleTenures', () => {
  it('measures gaps between owner starts and leaves the open tenure out', () => {
    const { tenures, owners } = vehicleTenures(
      [
        op('2020-01-01', 'ПЕРВИННА РЕЄСТРАЦІЯ'),
        op('2021-01-01', 'ПЕРЕРЕЄСТРАЦІЯ ЗА ДОГОВОРОМ КУПІВЛІ-ПРОДАЖУ'),
        op('2021-06-01', 'ЗМІНА ПРІЗВИЩА ВЛАСНИКА'),
        op('2023-01-01', 'ПЕРЕРЕЄСТРАЦІЯ ЗА ДОГОВОРОМ КУПІВЛІ-ПРОДАЖУ')
      ],
      '2026-12-13'
    )
    expect(owners).toBe(3)
    expect(tenures).toEqual([
      { days: 366, ageYears: 10 },
      { days: 730, ageYears: 11 }
    ])
  })

  it('counts same-day starts once and ignores future dates', () => {
    const { tenures, owners } = vehicleTenures(
      [
        op('2020-01-01', 'ПЕРВИННА РЕЄСТРАЦІЯ'),
        op('2020-01-01', 'РЕЄСТРАЦІЯ'),
        op('2030-01-01', 'РЕЄСТРАЦІЯ'),
        op('2020-03-01', 'РЕЄСТРАЦІЯ', null)
      ],
      '2026-12-13'
    )
    expect(owners).toBe(2)
    expect(tenures).toEqual([{ days: 60, ageYears: 10 }])
  })

  it('has no tenure for one owner', () => {
    expect(vehicleTenures([op('2020-01-01', 'РЕЄСТРАЦІЯ')], '2026-12-13')).toEqual({ tenures: [], owners: 1 })
  })
})

describe('quantile', () => {
  it('interpolates', () => {
    expect(quantile([10, 20, 30, 40], 0.5)).toBe(25)
    expect(quantile([5], 0.75)).toBe(5)
    expect(quantile([], 0.5)).toBe(0)
  })
})

describe('OwnershipAccumulator', () => {
  it('rolls tenures into model x band cells and the all-models row', () => {
    const acc = new OwnershipAccumulator()
    acc.add(
      'toyota',
      'camry',
      [
        { days: 100, ageYears: 2 },
        { days: 400, ageYears: 5 }
      ],
      3
    )
    acc.add('toyota', 'camry', [{ days: 200, ageYears: 1 }], 2)
    const rows = acc.rows(1)
    const cell = (mk: string, md: string, band: string) =>
      rows.find(r => r.makeSlug === mk && r.modelSlug === md && r.ageBand === band)
    expect(cell('toyota', 'camry', 'all')).toMatchObject({ tenures: 3, medianDays: 200, flip1y: 2, avgOwners: 2.5 })
    expect(cell('toyota', 'camry', '0-3')).toMatchObject({ tenures: 2, medianDays: 150 })
    expect(cell('toyota', 'camry', '4-7')).toMatchObject({ tenures: 1, medianDays: 400, flip1y: 0 })
    expect(cell('', '', 'all')?.tenures).toBe(3)
  })

  it('drops cells under the size floor and keeps unknown ages in "all" only', () => {
    const acc = new OwnershipAccumulator()
    acc.add('a', 'b', [{ days: 50, ageYears: null }], 2)
    expect(acc.rows(1).map(r => r.ageBand)).toEqual(['all', 'all'])
    expect(acc.rows(2)).toEqual([])
  })
})
