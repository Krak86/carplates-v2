import { describe, expect, it } from 'vitest'
import type { EuroNcapRatingsResponse, Registration, StatsTopResponse } from '@carplates/shared'

import { buildExportReport, buildLocalRecordsReport } from '@/lib/export-report'
import type { ExportInput, ExportTableSection, Translate } from '@/lib/export-report'

// A stand-in `t` that mirrors the string back with any interpolation values inlined, so
// assertions can check for actual content without loading the real i18n resources.
const t: Translate = (key, options) => {
  if (!options) return key
  return `${key}:${Object.values(options).join(',')}`
}

function registration(overrides: Partial<Registration> = {}): Registration {
  return {
    plate: 'АА1234АА',
    person: 'P',
    regAddrKoatuu: null,
    operCode: null,
    operName: 'Перша реєстрація',
    dReg: '2020-01-01',
    depCode: null,
    dep: 'ТСЦ 1234',
    brand: 'TOYOTA',
    model: 'CAMRY',
    vin: 'JT123456789012345',
    makeYear: 2020,
    color: 'ЧОРНИЙ',
    kind: 'ЛЕГКОВИЙ',
    body: 'СЕДАН',
    purpose: 'ЗАГАЛЬНИЙ',
    fuel: 'БЕНЗИН',
    capacity: 2500,
    powerKwt: null,
    ownWeight: 1500,
    totalWeight: 2000,
    plateInferred: false,
    ...overrides
  }
}

function baseInput(overrides: Partial<ExportInput> = {}): ExportInput {
  return {
    vehicle: { brand: 'TOYOTA', model: 'CAMRY', year: 2020, body: 'СЕДАН' },
    plate: 'АА1234АА',
    region: 'Київська область',
    current: registration(),
    vin: 'JT123456789012345',
    vinDecodeResults: null,
    plateHistoryActions: null,
    vinHistoryActions: null,
    wiki: null,
    fuel: null,
    euroncap: null,
    nhtsa: null,
    jncap: null,
    cncap: null,
    kncap: null,
    iihs: null,
    stats: null,
    rdw: null,
    vdb: null,
    reviews: null,
    fx: null,
    rdwRecalls: null,
    nhtsaRecalls: null,
    nhtsaComplaints: null,
    caRecalls: null,
    mot: null,
    lang: 'en',
    ...overrides
  }
}

describe('buildExportReport', () => {
  it('titles the report from brand/model/year and subtitles it with plate + vin', () => {
    const report = buildExportReport(baseInput(), t)
    expect(report.title).toBe('TOYOTA CAMRY (2020)')
    expect(report.subtitle).toBe('АА1234АА · JT123456789012345')
  })

  it('builds a Vehicle section with the current registration fields, skipping blanks', () => {
    const report = buildExportReport(baseInput(), t)
    const vehicle = report.sections.find(s => s.id === 'vehicle')
    expect(vehicle?.type).toBe('kv')
    if (vehicle?.type !== 'kv') throw new Error('expected kv section')
    const labels = vehicle.rows.map(r => r.label)
    expect(labels).toContain('field.capacity')
    expect(labels).not.toContain('field.power') // powerKwt is null alongside a present capacity
    expect(vehicle.rows.find(r => r.label === 'field.vin')?.value).toBe('JT123456789012345')
  })

  it('omits the Vehicle section entirely when there is no current registration and no vehicle info', () => {
    const report = buildExportReport(
      baseInput({
        current: null,
        plate: null,
        region: null,
        vin: null,
        vehicle: { brand: null, model: null, year: null, body: null }
      }),
      t
    )
    expect(report.sections.find(s => s.id === 'vehicle')).toBeUndefined()
  })

  it('adds a Rankings section mirroring the ResultCard badges when stats data is available', () => {
    const stats: StatsTopResponse = {
      byRegion: [{ totalRows: 1, distinctPlates: 1, distinctVins: 1, region: 'Київська область' }],
      byColor: [{ totalRows: 1, distinctPlates: 1, distinctVins: 1, value: 'ЧОРНИЙ' }],
      byBrand: [{ totalRows: 1, distinctPlates: 1, distinctVins: 1, value: 'TOYOTA' }],
      topModels: [{ totalRows: 1, distinctPlates: 1, distinctVins: 1, brand: 'TOYOTA', model: 'CAMRY' }],
      cleanestModels: [],
      dirtiestModels: [],
      safestModels: [{ brand: 'TOYOTA', model: 'CAMRY', n: 5000, avgScore: 90, sources: 2 }],
      leastSafeModels: [],
      weightBoards: {},
      specBoards: {}
    }
    const report = buildExportReport(baseInput({ stats }), t)
    const rankings = report.sections.find(s => s.id === 'rankings')
    expect(rankings?.type).toBe('text')
    if (rankings?.type !== 'text') throw new Error('expected text section')
    expect(rankings.paragraphs).toEqual([
      '🏭 result.topBrand:1',
      '🚗 result.topModel:1',
      '🎨 result.topColor:1',
      '🗺️ result.topRegion:1',
      '🛡️ result.topSafest:1'
    ])
  })

  it('omits the Rankings section when the vehicle does not place in any leaderboard', () => {
    const stats: StatsTopResponse = {
      byRegion: [],
      byColor: [],
      byBrand: [],
      topModels: [],
      cleanestModels: [],
      dirtiestModels: [],
      safestModels: [],
      leastSafeModels: [],
      weightBoards: {},
      specBoards: {}
    }
    const report = buildExportReport(baseInput({ stats }), t)
    expect(report.sections.find(s => s.id === 'rankings')).toBeUndefined()
  })

  it('renders plate and VIN registration history as separate table sections', () => {
    const report = buildExportReport(
      baseInput({
        plateHistoryActions: [registration({ dReg: '2019-01-01' }), registration({ dReg: '2020-01-01' })],
        vinHistoryActions: [registration({ dReg: '2018-06-01', plate: 'ВВ5678ВВ' })]
      }),
      t
    )
    const plateHistory = report.sections.find(s => s.id === 'historyPlate') as ExportTableSection | undefined
    const vinHistory = report.sections.find(s => s.id === 'historyVin') as ExportTableSection | undefined
    expect(plateHistory?.rows).toHaveLength(2)
    expect(vinHistory?.rows).toHaveLength(1)
    expect(vinHistory?.rows[0]).toContain('ВВ5678ВВ')
  })

  it('marks the applicable Euro NCAP rating and includes its report/pdf/video URLs', () => {
    const euroncap: EuroNcapRatingsResponse = {
      make: 'TOYOTA',
      model: 'CAMRY',
      year: 2020,
      applicableAssessmentId: 'a1',
      ratings: [
        {
          assessmentId: 'a1',
          url: 'https://euroncap.com/a1',
          testedVariant: 'Camry 2.5',
          bodyType: 'Sedan',
          ratingYear: 2019,
          stars: 5,
          adultOccupantPct: 90,
          childOccupantPct: 85,
          vulnerableRoadUsersPct: 70,
          safetyAssistPct: 80,
          safetyPack: false,
          youtubeIds: ['abcdefghijk'],
          reportPdfUrl: 'https://euroncap.com/a1.pdf'
        }
      ]
    }
    const report = buildExportReport(baseInput({ euroncap }), t)
    const table = report.sections.find(s => s.id === 'euroncap') as ExportTableSection | undefined
    expect(table).toBeDefined()
    expect(table?.rows[0]?.[0]).toBe('export.yes')
    expect(table?.rows[0]).toContain('https://euroncap.com/a1')
    expect(table?.rows[0]).toContain('https://youtu.be/abcdefghijk')

    const images = report.sections.find(s => s.id === 'images')
    const videos = report.sections.find(s => s.id === 'videos')
    expect(videos?.type).toBe('links')
    // Euro NCAP's photos are not cleared for reuse (DATASETS_PLAN "Euro NCAP terms") — never exported.
    const imageUrls = images?.type === 'links' ? images.links.map(l => l.url) : []
    // Compare the parsed host, not a substring (CodeQL js/incomplete-url-substring-sanitization, CWE-20).
    const onEuroNcap = (u: string): boolean => {
      const host = new URL(u).hostname
      return host === 'euroncap.com' || host.endsWith('.euroncap.com')
    }
    expect(imageUrls.some(onEuroNcap)).toBe(false)
    if (videos?.type === 'links') expect(videos.links.map(l => l.url)).toContain('https://youtu.be/abcdefghijk')
  })

  it('omits every ratings/coverage section when no source has any data', () => {
    const report = buildExportReport(baseInput(), t)
    expect(report.sections.some(s => s.id === 'safetyCoverage')).toBe(false)
    expect(report.sections.some(s => ['euroncap', 'nhtsa', 'jncap', 'cncap', 'kncap', 'iihs'].includes(s.id))).toBe(
      false
    )
  })

  it('adds VehiclesDB, RDW specs and review sections when those sources were gathered', () => {
    const report = buildExportReport(
      baseInput({
        vdb: {
          brand: 'TOYOTA',
          model: 'CAMRY',
          match: {
            makeName: 'Toyota',
            modelName: 'Camry',
            how: 'exact',
            bodyTypes: [],
            countries: ['ua', 'de'],
            globalDecile: 2,
            uaOnly: false,
            crossMake: false,
            aliases: []
          }
        },
        rdw: {
          brand: 'TOYOTA',
          model: 'CAMRY',
          year: 2020,
          match: {
            makeName: 'Toyota',
            modelName: 'Camry',
            how: 'exact',
            crossMake: false,
            exactYear: true,
            specs: {
              year: 2020,
              n: 120,
              powerKw: { min: 100, median: 130, max: 160 },
              displacementCc: null,
              massKg: null,
              co2GKm: null
            }
          }
        },
        reviews: {
          testDrive: null,
          reviews: null,
          videos: [],
          ownerPosts: [],
          press: [],
          topgear: [
            {
              url: 'https://topgear.com/x',
              title: 'Camry review',
              rating: 8,
              bestRating: 10,
              publishedAt: null,
              blurb: null
            }
          ]
        }
      }),
      t
    )
    expect(report.sections.find(s => s.id === 'vdb')?.type).toBe('kv')
    expect(report.sections.find(s => s.id === 'rdw')?.type).toBe('kv')
    const reviews = report.sections.find(s => s.id === 'reviews') as ExportTableSection
    expect(reviews.rows).toEqual([['TopGear', 'Camry review', '8/10', 'https://topgear.com/x']])
  })

  it('adds the price sections (breakdown, both charts, per-fuel table, explanation) when RDW has a value estimate', () => {
    const report = buildExportReport(
      baseInput({
        rdw: {
          brand: 'TOYOTA',
          model: 'CAMRY',
          year: 2020,
          match: {
            makeName: 'Toyota',
            modelName: 'Camry',
            how: 'exact',
            crossMake: false,
            exactYear: true,
            specs: { year: 2020, n: 120, powerKw: null, displacementCc: null, massKg: null, co2GKm: null },
            priceByYear: [
              { year: 2018, priceEur: 30000 },
              { year: 2020, priceEur: 34000 }
            ],
            priceByFuel: [
              { fuel: 'petrol', priceEur: 33000, n: 80 },
              { fuel: 'hev', priceEur: 36000, n: 40 }
            ],
            valueEstimate: {
              ageYears: 6,
              retained: 0.5,
              midEur: 17000,
              lowEur: 14500,
              highEur: 19500,
              newPriceEur: 34000
            }
          }
        }
      }),
      t
    )
    const ids = report.sections.map(s => s.id)
    expect(ids).toEqual(expect.arrayContaining(['value', 'valueNewPrice', 'valueByAge', 'valueFuel', 'valueInfo']))
    const chart = report.sections.find(s => s.id === 'valueByAge')
    expect(chart?.type).toBe('chart')
    if (chart?.type === 'chart') {
      expect(chart.points.length).toBeGreaterThan(2)
      expect(chart.mark?.x).toBe(6)
    }
  })
})

describe('buildLocalRecordsReport', () => {
  it('builds a single table section of value/label/date', () => {
    const report = buildLocalRecordsReport(
      'History',
      [
        { value: 'АА1234АА', label: 'My car', date: 1700000000000 },
        { value: 'JT123456789012345', label: null, date: 1700000001000 }
      ],
      t
    )
    expect(report.sections).toHaveLength(1)
    const section = report.sections[0]
    if (!section || section.type !== 'table') throw new Error('expected table section')
    expect(section.rows).toEqual([
      ['АА1234АА', 'My car', new Date(1700000000000).toLocaleString()],
      ['JT123456789012345', '-', new Date(1700000001000).toLocaleString()]
    ])
  })
})

describe('recalls and common faults', () => {
  it('adds a table per recall source and the complaint summary', () => {
    const report = buildExportReport(
      baseInput({
        nhtsaRecalls: {
          make: 'TOYOTA',
          model: 'CAMRY',
          year: 2020,
          matchedModel: 'CAMRY',
          total: 1,
          recalls: [
            {
              code: '20V123',
              publishedAt: '2020-03-01',
              producer: 'Toyota',
              component: 'AIR BAGS:FRONTAL',
              summary: 'Inflator may rupture',
              consequence: 'Injury',
              remedy: 'Replace inflator',
              parkIt: false,
              parkOutside: false,
              overTheAirUpdate: false
            }
          ]
        },
        nhtsaComplaints: {
          make: 'TOYOTA',
          model: 'CAMRY',
          year: 2020,
          matchedModel: null,
          total: 7,
          crashes: 1,
          fires: 0,
          injuries: 0,
          deaths: 0,
          components: [{ name: 'ENGINE', count: 3 }],
          latestFiled: '2021-01-05'
        }
      }),
      t
    )
    const nhtsa = report.sections.find(s => s.id === 'recallsNhtsa')
    if (!nhtsa || nhtsa.type !== 'table') throw new Error('expected NHTSA table')
    expect(nhtsa.rows[0]?.[6]).toBe('https://www.nhtsa.gov/recalls?nhtsaId=20V123')
    expect(report.sections.some(s => s.id === 'complaints')).toBe(true)
    expect(report.sections.some(s => s.id === 'recallsRdw' || s.id === 'recallsCa')).toBe(false)
  })

  it('adds Common faults sections when the MOT match exists', () => {
    const report = buildExportReport(
      baseInput({
        mot: {
          brand: 'TOYOTA',
          model: 'CAMRY',
          year: 2020,
          match: {
            makeName: 'TOYOTA',
            modelName: 'CAMRY',
            kind: 'car',
            how: 'exact',
            crossMake: false,
            testYears: [2021, 2023],
            edgesKm: [0, 25000],
            tests: 5000,
            window: { from: 2019, to: 2021, widened: false },
            bands: [
              { tests: 3000, failRate: 0.1, watchRate: 0.3, baselineFailRate: 0.2 },
              { tests: 2000, failRate: 0.2, watchRate: 0.4, baselineFailRate: 0.3 }
            ],
            groups: [{ code: 'brakes', fail: [0.05, 0.1], watch: [0.1, 0.2], failTests: 10, watchTests: 20 }],
            reasons: []
          }
        }
      }),
      t
    )
    const ids = report.sections.map(s => s.id)
    expect(ids).toEqual(expect.arrayContaining(['mot', 'motBands', 'motGroups']))
    expect(ids).not.toContain('motReasons')
  })
})

describe('buildExportReport news and sources', () => {
  const news = {
    items: [
      {
        url: 'https://carscoops.com/a',
        source: 'carscoops-news',
        title: 'Make only',
        summary: null,
        imageUrl: null,
        publishedAt: '2026-10-01T10:00:00Z',
        lang: 'en',
        match: 'brand' as const
      },
      {
        url: 'https://infocar.ua/b',
        source: 'infocar-news',
        title: 'Model\n match',
        summary: null,
        imageUrl: null,
        publishedAt: '2026-10-02T10:00:00Z',
        lang: 'uk',
        match: 'model' as const
      }
    ]
  }

  it('adds no news, social or sources sections when nothing was fetched', () => {
    const ids = buildExportReport(baseInput({ current: null }), t).sections.map(s => s.id)
    expect(ids).not.toContain('news')
    expect(ids).not.toContain('sources')
  })

  it('lists model news first, with a readable outlet and the link', () => {
    const report = buildExportReport(baseInput({ news }), t)
    const table = report.sections.find((s): s is ExportTableSection => s.id === 'news')
    expect(table?.rows.map(r => [r[0], r[1], r[3]])).toEqual([
      ['Model match', 'infocar.ua', 'https://infocar.ua/b'],
      ['Make only', 'Carscoops', 'https://carscoops.com/a']
    ])
  })

  it('exports social threads and finance news and names only the sources that contributed', () => {
    const community = {
      searchUrl: 'https://x',
      posts: [
        {
          id: '1',
          url: 'https://l/1',
          title: 'Thread',
          source: 'c/cars',
          createdAt: '2026-10-03T00:00:00Z',
          score: 1,
          replies: 2,
          thumb: null
        }
      ]
    }
    const report = buildExportReport(
      baseInput({
        news,
        lemmy: community,
        stockNews: {
          company: { id: 'toyota', name: 'Toyota', symbol: '7203.T', url: 'https://y' },
          moreUrl: null,
          items: [{ id: '1', title: 'Shares', url: 'https://y/1', publishedAt: '2026-10-04T00:00:00Z', summary: '' }]
        }
      }),
      t
    )
    const ids = report.sections.map(s => s.id)
    expect(ids).toEqual(expect.arrayContaining(['news', 'lemmy', 'stock-news', 'sources']))
    const sources = report.sections.find(s => s.id === 'sources')
    const labels = sources?.type === 'links' ? sources.links.map(l => l.label) : []
    expect(labels).toEqual(expect.arrayContaining(['data.gov.ua', 'infocar.ua', 'Carscoops', 'Lemmy', 'Yahoo Finance']))
    expect(labels).not.toContain('Bluesky')
  })

  it('adds Origin and Wanted sections, and their sources, when that data is present', () => {
    const report = buildExportReport(
      baseInput({
        origin: {
          brand: {
            slug: 'toyota',
            periods: [{ countryCode: 'JP', fromYear: 1937, foundedYear: 1937, hqCity: 'Toyota', source: 'https://w' }],
            ownership: []
          },
          plant: { countryCode: 'US', city: 'Georgetown', source: 'nhtsa' }
        },
        wanted: {
          wanted: false,
          records: [
            {
              id: '1',
              status: 'removed',
              matchedBy: 'plate',
              plate: 'АА1234АА',
              vin: null,
              brand: 'TOYOTA',
              model: 'CAMRY',
              vehicleType: null,
              color: null,
              seizedAt: '2021-05-01',
              registeredAt: null,
              organUnit: null,
              removedAt: '2021-06-01T00:00:00Z',
              source: 'stolen.in.ua',
              removedExact: true
            }
          ],
          checkedAt: '2026-10-27T00:00:00Z',
          trackedSince: '2020-08-01T00:00:00Z',
          historySource: 'stolen.in.ua'
        }
      }),
      t
    )
    const origin = report.sections.find(s => s.id === 'origin')
    expect(origin?.type === 'kv' && origin.rows.map(r => r.label)).toEqual(
      expect.arrayContaining(['origin.step.brand', 'origin.step.assembly'])
    )
    expect(origin?.type === 'kv' && origin.layout).toBe('timeline')
    // Alternatives, hints and the source hang under a step instead of being steps themselves.
    expect(origin?.type === 'kv' && origin.rows.filter(r => r.note).map(r => r.label)).toEqual(
      expect.arrayContaining(['export.source'])
    )
    expect(origin?.type === 'kv' && origin.rows.filter(r => !r.note).map(r => r.label)).not.toContain('export.source')
    const wanted = report.sections.find(s => s.id === 'wanted')
    expect(wanted?.type === 'kv' && wanted.rows[0]).toEqual({ label: 'export.wantedStatus', value: 'wanted.chip.was' })
    expect(wanted?.type === 'kv' && wanted.tone).toBe('neutral')
    expect(report.summary?.[0]).toEqual({ text: 'wanted.chip.was', tone: 'neutral' })
    const sources = report.sections.find(s => s.id === 'sources')
    const labels = sources?.type === 'links' ? sources.links.map(l => l.label) : []
    expect(labels).toEqual(expect.arrayContaining(['stolen.in.ua', 'Wikipedia / Wikidata', 'NHTSA']))
  })

  it('tones the wanted verdict: wanted = alert, clear = ok', () => {
    const checkedAt = '2026-10-27T00:00:00Z'
    const base = { records: [], checkedAt, trackedSince: checkedAt, historySource: 'stolen.in.ua' as const }
    const toneOf = (wanted: boolean): string | undefined => {
      const report = buildExportReport(baseInput({ wanted: { ...base, wanted } }), t)
      const section = report.sections.find(s => s.id === 'wanted')
      return section?.type === 'kv' ? section.tone : undefined
    }
    expect(toneOf(true)).toBe('alert')
    expect(toneOf(false)).toBe('ok')
  })

  it('flags a plate that is only on the Garpun list and keeps the not-proof warning', () => {
    const checkedAt = '2026-10-27T00:00:00Z'
    const plates = [
      {
        id: 'g1',
        status: 'wanted' as const,
        plate: 'АА1234АА',
        seizedAt: '2026-03-10',
        insertedAt: null,
        organUnit: null,
        removedAt: null
      }
    ]
    const report = buildExportReport(
      baseInput({
        wanted: { wanted: false, records: [], plates, plateWanted: true, checkedAt, trackedSince: checkedAt }
      }),
      t
    )
    const section = report.sections.find(s => s.id === 'wanted')
    expect(section?.type === 'kv' && section.tone).toBe('alert')
    const rows = section?.type === 'kv' ? section.rows : []
    expect(rows[0]).toEqual({ label: 'export.wantedStatus', value: 'wanted.chip.plate' })
    expect(rows.map(r => r.label)).toContain('export.wantedPlate')
    expect(rows.map(r => r.value)).toContain('wanted.plates.warning')
  })

  it('builds the cover strip from the verdict, region, year and fuel', () => {
    const report = buildExportReport(baseInput({ current: registration({ fuel: 'БЕНЗИН' }) }), t)
    expect(report.summary?.map(s => s.text)).toEqual(['Київська область', '2020', 'БЕНЗИН'])
  })

  it('leaves Origin and Wanted out when there is no such data', () => {
    const ids = buildExportReport(baseInput(), t).sections.map(s => s.id)
    expect(ids).not.toContain('origin')
    expect(ids).not.toContain('wanted')
  })
})
