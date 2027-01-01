import { describe, expect, it } from 'vitest'
import type { CaRecall, NhtsaRecall, RdwRecall, Registration } from '@carplates/shared'

import { groupRecalls, mergeMarkers, timelineRecalls } from '@/components/RegistrationTimeline.helpers'
import type { TimelineRecall } from '@/components/RegistrationTimeline.helpers'

const rdwResponse = (recalls: Partial<RdwRecall>[]) => ({
  brand: 'VOLKSWAGEN',
  model: 'GOLF',
  match: {
    makeName: 'Volkswagen',
    modelName: 'Golf',
    how: 'exact' as const,
    crossMake: false,
    total: recalls.length,
    recalls: recalls as RdwRecall[]
  }
})

const nhtsaResponse = (recalls: Partial<NhtsaRecall>[]) => ({
  make: 'VOLKSWAGEN',
  model: 'GOLF',
  year: 2018,
  matchedModel: 'Golf',
  total: recalls.length,
  recalls: recalls as NhtsaRecall[]
})

const caResponse = (recalls: Partial<CaRecall>[]) => ({
  brand: 'VOLKSWAGEN',
  model: 'GOLF',
  year: 2018,
  match: { ...rdwResponse([]).match, total: recalls.length, recalls: recalls as CaRecall[] }
})

const NONE = { rdw: undefined, nhtsa: undefined, ca: undefined }

describe('timelineRecalls', () => {
  it('merges the three markets newest first and leaves undated campaigns out', () => {
    const recalls = timelineRecalls(
      {
        rdw: rdwResponse([
          { code: 'R1', publishedAt: '2019-03-01', category: null, defect: 'Remmen' },
          { code: 'R2', publishedAt: null, category: null, defect: 'Undated' }
        ]),
        nhtsa: nhtsaResponse([{ code: 'N1', publishedAt: '2020-06-10', component: 'AIR BAGS:FRONTAL' }]),
        ca: caResponse([
          { code: 'C1', publishedAt: '2018-01-15', system: 'Brakes' },
          { code: 'C2', publishedAt: '', system: 'Engine' }
        ])
      },
      2018,
      'en'
    )

    expect(recalls.map(r => r.id)).toEqual(['US-N1', 'NL-R1', 'CA-C1'])
    expect(recalls[0]?.labelKey).toBe('nhtsa.comp.airBags')
  })

  it('drops RDW campaigns published before the car existed, but only when the year is known', () => {
    const rdw = rdwResponse([
      { code: 'NEW', publishedAt: '2017-05-01', category: null, defect: null },
      { code: 'OLD', publishedAt: '2016-12-31', category: null, defect: null }
    ])

    expect(timelineRecalls({ ...NONE, rdw }, 2018, 'en').map(r => r.id)).toEqual(['NL-NEW'])
    expect(timelineRecalls({ ...NONE, rdw }, null, 'en')).toHaveLength(2)
  })

  it('prefers the translated RDW defect for the text', () => {
    const rdw = rdwResponse([
      {
        code: 'R1',
        publishedAt: '2019-03-01',
        category: 'Motorrijtuigen en aanhangwagens - reminrichting',
        defect: 'Remmen',
        translations: { en: { defect: 'Brakes', consequences: null, remedy: null, engine: 'x' } }
      }
    ])

    expect(timelineRecalls({ ...NONE, rdw }, null, 'en')[0]).toMatchObject({ labelKey: null, text: 'Brakes' })
    expect(timelineRecalls({ ...NONE, rdw }, null, 'uk')[0]?.labelKey).toBe('recalls.cat.brakes')
  })
})

const recall = (id: string, date: string): TimelineRecall => ({ id, date, market: 'US', labelKey: null, text: null })

describe('groupRecalls', () => {
  it('keeps a few campaigns apart', () => {
    const groups = groupRecalls([recall('a', '2020-05-01'), recall('b', '2020-02-01'), recall('c', '2019-01-01')])

    expect(groups.map(g => g.recalls.length)).toEqual([1, 1, 1])
  })

  it('groups many campaigns by year, dated by the newest one', () => {
    const groups = groupRecalls([
      recall('a', '2020-05-01'),
      recall('b', '2020-02-01'),
      recall('c', '2019-07-01'),
      recall('d', '2019-01-01')
    ])

    expect(groups.map(g => [g.id, g.date, g.recalls.length])).toEqual([
      ['2020', '2020-05-01', 2],
      ['2019', '2019-07-01', 2]
    ])
  })
})

describe('mergeMarkers', () => {
  const actions = ['2021-04-02', '2018-05-11'].map(dReg => ({ dReg }) as Registration)
  const items = [
    { key: 'new', content: null },
    { key: 'old', content: null }
  ]
  const marker = (key: string, day: string | null) => ({ day, item: { key, content: null } })

  it('places markers by date, newest first, with undated ones at the end', () => {
    const merged = mergeMarkers(actions, items, [
      marker('before', '2017-01-01'),
      marker('undated', null),
      marker('top', '2022-01-01'),
      marker('middle-old', '2019-01-01'),
      marker('middle-month', '2020-03')
    ])

    expect(merged.map(i => i.key)).toEqual(['top', 'new', 'middle-month', 'middle-old', 'old', 'before', 'undated'])
  })

  it('leaves the actions alone without markers', () => {
    expect(mergeMarkers(actions, items, [])).toEqual(items)
  })
})
