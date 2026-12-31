import { describe, expect, it } from 'vitest'

import {
  addComplaintLine,
  addRecallLine,
  COMPLAINT_COLUMNS,
  newComplaintFold,
  newRecallFold,
  parseFlatDate,
  RECALL_COLUMNS,
  toComplaintStats
} from './nhtsa-odi-parse.js'

const line = <C extends readonly string[]>(columns: C, values: Partial<Record<C[number], string>>): string =>
  columns.map(name => values[name as C[number]] ?? '').join('\t')

const recall = (values: Partial<Record<(typeof RECALL_COLUMNS)[number], string>> = {}): string =>
  line(RECALL_COLUMNS, {
    CAMPNO: '15V144000',
    MAKETXT: 'MERCEDES BENZ',
    MODELTXT: 'E-CLASS',
    YEARTXT: '2015',
    COMPNAME: 'STEERING',
    RCLTYPECD: 'V',
    RCDATE: '20150313',
    CORRECTIVE_ACTION: 'An over-the-air   update.',
    DO_NOT_DRIVE: 'No',
    PARK_OUTSIDE: 'Yes',
    ...values
  })

const complaint = (values: Partial<Record<(typeof COMPLAINT_COLUMNS)[number], string>> = {}): string =>
  line(COMPLAINT_COLUMNS, {
    ODINO: '1',
    MAKETXT: 'TOYOTA',
    MODELTXT: 'CAMRY',
    YEARTXT: '2018',
    PROD_TYPE: 'V',
    LDATE: '20260101',
    ...values
  })

describe('parseFlatDate', () => {
  it('reads YYYYMMDD and rejects anything else', () => {
    expect(parseFlatDate('20150313')).toBe('2015-03-13')
    expect(parseFlatDate('20150231')).toBeNull()
    expect(parseFlatDate('')).toBeNull()
  })
})

describe('addRecallLine', () => {
  it('keys a campaign once per vehicle under the shared make / model keys', () => {
    const fold = newRecallFold()
    addRecallLine(fold, recall())
    addRecallLine(fold, recall({ COMPNAME: 'SEATS' }))
    addRecallLine(fold, recall({ YEARTXT: '2016' }))

    expect(fold.campaigns.size).toBe(1)
    expect(fold.campaigns.get('15V144000')).toMatchObject({
      reportedAt: '2015-03-13',
      remedy: 'An over-the-air update.',
      parkIt: false,
      parkOutside: true,
      ota: true
    })
    expect([...fold.links.values()]).toMatchObject([
      { makeKey: 'mercedesbenz', modelKey: 'eclass', modelYear: 2015, component: 'STEERING' },
      { modelYear: 2016 }
    ])
  })

  it('skips equipment campaigns and unknown years, and counts lines of another width', () => {
    const fold = newRecallFold()
    addRecallLine(fold, recall({ RCLTYPECD: 'E' }))
    addRecallLine(fold, recall({ YEARTXT: '9999' }))
    addRecallLine(fold, 'broken')

    expect(fold.links.size).toBe(0)
    expect(fold).toMatchObject({ lines: 3, malformed: 1 })
  })
})

describe('complaint folding', () => {
  it('counts one complaint once however many component lines it has', () => {
    const fold = newComplaintFold()
    addComplaintLine(fold, complaint({ CRASH: 'Y', INJURED: '2', COMPDESC: 'AIR BAGS:FRONTAL' }))
    addComplaintLine(fold, complaint({ INJURED: '2', COMPDESC: 'FUEL SYSTEM, GASOLINE:DELIVERY' }))
    addComplaintLine(fold, complaint({ INJURED: '2', COMPDESC: 'AIR BAGS:SIDE' }))
    addComplaintLine(fold, complaint({ ODINO: '2', FIRE: 'Y', LDATE: '20260904', COMPDESC: 'AIR BAGS' }))
    addComplaintLine(fold, complaint({ ODINO: '3', PROD_TYPE: 'T' }))

    expect(toComplaintStats(fold, 5)).toEqual([
      {
        makeKey: 'toyota',
        modelKey: 'camry',
        modelYear: 2018,
        total: 2,
        crashes: 1,
        fires: 1,
        injuries: 2,
        deaths: 0,
        latestFiled: '2026-09-04',
        components: [
          { name: 'AIR BAGS', count: 2 },
          { name: 'FUEL SYSTEM, GASOLINE', count: 1 }
        ]
      }
    ])
  })

  it('takes only the model years of the requested pass', () => {
    const fold = newComplaintFold()
    for (const year of ['2018', '2019']) addComplaintLine(fold, complaint({ YEARTXT: year }), { index: 1, of: 2 })

    expect([...fold.vehicles.keys()]).toEqual(['toyota|camry|2019'])
  })
})
