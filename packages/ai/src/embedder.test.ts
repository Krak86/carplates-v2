import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { dot, EMBEDDING_DIMENSIONS, embed, E5_PREFIX } from './embedder.js'

const cacheDir = join(import.meta.dirname, '..', '..', '..', 'scripts', '.cache', 'models')
const opts = { cacheDir }

describe('E5 prefixes', () => {
  it('are the ones the model was trained with', () => {
    expect(E5_PREFIX).toEqual({ query: 'query: ', passage: 'passage: ' })
  })
})

describe('embed (local multilingual-e5-small)', () => {
  it('returns [] for no input without loading the model', async () => {
    expect(await embed([], 'query')).toEqual([])
  })

  it('gives 384-dim L2-normalized vectors', async () => {
    const [v] = await embed(['Як перевірити авто за номером?'], 'query', opts)
    expect(v).toHaveLength(EMBEDDING_DIMENSIONS)
    expect(Math.sqrt(dot(v!, v!))).toBeCloseTo(1, 4)
  })

  it('ranks the right passage first within one language (ua and en)', async () => {
    const [ua, en] = await embed(['відкликання автомобіля через гальма', 'brake recall'], 'query', opts)
    const [brakeEn, plateEn, taxEn, brakeUa, regUa] = await embed(
      [
        'Manufacturer recall: the brake system may fail and increase the stopping distance.',
        'A Ukrainian licence plate consists of two region letters, four digits and two series letters.',
        'Import duty and excise tax are calculated from the engine size and the age of the car.',
        'Відкликання автомобіля через несправність гальмівної системи.',
        'Порядок реєстрації транспортного засобу після купівлі: документи та сервісний центр МВС.'
      ],
      'passage',
      opts
    )
    expect(dot(en!, brakeEn!)).toBeGreaterThan(Math.max(dot(en!, plateEn!), dot(en!, taxEn!)))
    expect(dot(ua!, brakeUa!)).toBeGreaterThan(dot(ua!, regUa!))
    // Measured 2026-12-04: ua query -> en passage is NOT reliably above unrelated en passages (0.775 vs 0.775),
    // so cross-language recall search needs translated passages (A2c), not the raw Dutch / English text.
  })

  it('a typo still lands closest to the right passage', async () => {
    const [typo] = await embed(['як зареєстрвати машину після купівлі'], 'query', opts)
    const [reg, recall] = await embed(
      [
        'Порядок реєстрації транспортного засобу після купівлі: документи та сервісний центр МВС.',
        'Відкликання автомобіля через несправність гальмівної системи.'
      ],
      'passage',
      opts
    )
    expect(dot(typo!, reg!)).toBeGreaterThan(dot(typo!, recall!))
  })

  it('related ua and en sentences are closer than unrelated ones', async () => {
    const [ua, en, other] = await embed(
      ['Скільки коштує розмитнення авто?', 'How much is car customs clearance?', 'Best pizza recipe with mushrooms'],
      'query',
      opts
    )
    expect(dot(ua!, en!)).toBeGreaterThan(dot(ua!, other!) + 0.03)
  })
})
